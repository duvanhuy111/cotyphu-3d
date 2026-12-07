using CoTyPhu.Engine.Board;
using CoTyPhu.Engine.Engine;
using CoTyPhu.Engine.Events;
using CoTyPhu.Engine.Models;
using CoTyPhu.Server.Dtos;
using CoTyPhu.Server.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace CoTyPhu.Server.Services;

/// <summary>
/// Chạy mỗi 0,1 giây (để tự qua lượt kịp ~0,5s):
///  - Phòng chờ: ai mất kết nối quá <see cref="LobbyDisconnectGrace"/> thì tự out.
///  - Đang chơi: người tới lượt mà MẤT KẾT NỐI -> máy tự chơi thay (mỗi bước cách nhau ~1.5s).
///  - Hết giờ lượt (45s) -> tự thực hiện bước mặc định.
///  - Hết giờ toàn ván.
/// </summary>
public sealed class TurnTimerService : BackgroundService
{
    private static readonly TimeSpan LobbyDisconnectGrace = TimeSpan.FromSeconds(10);
    private static readonly TimeSpan AutoPlayStep = TimeSpan.FromSeconds(1.5);
    /// <summary>Xong hành động trong lượt thì chờ ngần này (cho quân cờ đi xong, xem kết quả) rồi tự qua lượt.</summary>
    private static readonly TimeSpan AutoEndTurnDelay = TimeSpan.FromSeconds(0.5);
    /// <summary>Máy chơi thay luôn giữ lại ít nhất ngần này tiền mặt (triệu) khi mua / xây.</summary>
    private const int AutoPlayCashReserve = 2000;

    private readonly RoomManager _rooms;
    private readonly IHubContext<GameHub> _hub;

    public TurnTimerService(RoomManager rooms, IHubContext<GameHub> hub)
    {
        _rooms = rooms;
        _hub = hub;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(100));

        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            var now = DateTime.UtcNow;

            foreach (var room in _rooms.GetAllRooms())
            {
                if (room.State.Phase is TurnPhase.GameOver)
                    continue;

                if (!await room.Lock.WaitAsync(0, stoppingToken))
                    continue;

                List<GameEvent>? eventsToBroadcast = null;
                GameStateDto? stateToBroadcast = null;
                var roomCode = room.State.RoomCode;

                try
                {
                    var s = room.State;

                    if (s.Phase == TurnPhase.Lobby)
                    {
                        if (_rooms.PurgeDisconnectedLobbyPlayersLocked(room, now, LobbyDisconnectGrace) &&
                            _rooms.RoomExists(roomCode))
                        {
                            stateToBroadcast = GameStateDto.FromState(s);
                        }
                    }
                    // 1. Kiểm tra giới hạn thời gian toàn ván
                    else if (s.Rules.TimeLimitMinutes > 0 && s.GameStartedAtUtc.HasValue &&
                             now >= s.GameStartedAtUtc.Value.AddMinutes(s.Rules.TimeLimitMinutes))
                    {
                        var res = _rooms.Engine.FinishByTimeLimit(s);
                        if (res.Success)
                        {
                            eventsToBroadcast = [.. res.Events];
                            stateToBroadcast = GameStateDto.FromState(s);
                        }
                    }
                    // 2. Tung xúc xắc chọn người đi trước: người offline / hết giờ thì máy tung thay
                    else if (s.Phase == TurnPhase.OrderRoll)
                    {
                        var timedOut = s.TurnDeadlineUtc.HasValue && now >= s.TurnDeadlineUtc.Value;
                        var pending = s.Players
                            .Where(p => !s.OrderDice.ContainsKey(p.Id) && (timedOut || !p.IsConnected))
                            .ToList();
                        if (pending.Count > 0 && now - room.LastAutoActionUtc >= AutoPlayStep)
                        {
                            var evs = new List<GameEvent>();
                            foreach (var p in pending)
                            {
                                var r = _rooms.Engine.RollForOrder(s, p.Id);
                                if (r.Success) evs.AddRange(r.Events);
                            }
                            if (evs.Count > 0)
                            {
                                room.LastAutoActionUtc = now;
                                eventsToBroadcast = evs;
                                stateToBroadcast = GameStateDto.FromState(s);
                            }
                        }
                    }
                    // 3. Tự qua lượt: hành động trong lượt đã xong (PostAction) thì chờ chút cho mọi người
                    //    xem kết quả rồi chuyển sang người tiếp theo (hoặc được tung tiếp nếu đổ đôi)
                    else if (s.Phase == TurnPhase.PostAction && !GameEngine.HasPendingDecision(s) &&
                             (room.PostActionVersion != s.Version || now - room.PostActionSinceUtc >= AutoEndTurnDelay))
                    {
                        if (room.PostActionVersion != s.Version)
                        {
                            room.PostActionVersion = s.Version;
                            room.PostActionSinceUtc = now;
                        }
                        else
                        {
                            var res = _rooms.Engine.EndTurn(s, s.CurrentPlayer.Id);
                            if (res.Success)
                            {
                                room.LastAutoActionUtc = now;
                                s.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(s.Rules.TurnTimeoutSeconds);
                                eventsToBroadcast = [.. res.Events];
                                stateToBroadcast = GameStateDto.FromState(s);
                            }
                        }
                    }
                    else
                    {
                        // Người đang tới lượt (hoặc đang nợ) bị mất kết nối -> máy tự chơi thay
                        var actor = s.Phase == TurnPhase.PayDebt && s.PendingDebt is not null
                            ? s.Players.FirstOrDefault(p => p.Id == s.PendingDebt.DebtorId) ?? s.CurrentPlayer
                            : s.CurrentPlayer;

                        var autoPlay = !actor.IsConnected && !actor.IsBankrupt &&
                                       now - room.LastAutoActionUtc >= AutoPlayStep;
                        var timedOut = s.TurnDeadlineUtc.HasValue && now >= s.TurnDeadlineUtc.Value;

                        if (autoPlay || timedOut)
                        {
                            var res = autoPlay ? AutoPlayStepFor(s, actor) : TimeoutStepFor(s, actor);
                            if (res is { Success: true })
                            {
                                room.LastAutoActionUtc = now;
                                s.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(s.Rules.TurnTimeoutSeconds);
                                eventsToBroadcast = [.. res.Events];
                                stateToBroadcast = GameStateDto.FromState(s);
                            }
                        }
                    }
                }
                finally
                {
                    room.Lock.Release();
                }

                if (stateToBroadcast is not null)
                {
                    if (eventsToBroadcast is { Count: > 0 })
                        await _hub.Clients.Group(roomCode).SendAsync("GameEventOccurred", eventsToBroadcast, stoppingToken);

                    await _hub.Clients.Group(roomCode).SendAsync("GameStateUpdated", stateToBroadcast, stoppingToken);
                }
            }
        }
    }

    /// <summary>Hết 45 giây mà người chơi (vẫn online) chưa bấm: bước mặc định an toàn.</summary>
    private GameActionResult? TimeoutStepFor(GameRoomState s, PlayerState actor)
    {
        var id = actor.Id;
        return s.Phase switch
        {
            TurnPhase.WaitRoll when actor.InJail => _rooms.Engine.ResolveJail(s, id, JailMethod.Roll),
            TurnPhase.WaitRoll => _rooms.Engine.RollDice(s, id),
            TurnPhase.WaitBuy => _rooms.Engine.SkipBuy(s, id),
            TurnPhase.WaitUpgrade => _rooms.Engine.SkipUpgrade(s, id),
            TurnPhase.WaitBus => _rooms.Engine.BusTravel(s, id, BoardConfig.StartTileId),
            TurnPhase.WaitCardPick => _rooms.Engine.PickCard(s, id, Random.Shared.Next(0, s.PendingCardPick?.CardCount ?? 16)),
            TurnPhase.PostAction => _rooms.Engine.EndTurn(s, id),
            TurnPhase.PayDebt => PayOrBankrupt(s, id),
            _ => null
        };
    }

    /// <summary>Máy chơi thay người mất kết nối: chơi hợp lý thay vì chỉ bỏ qua.</summary>
    private GameActionResult? AutoPlayStepFor(GameRoomState s, PlayerState actor)
    {
        var id = actor.Id;
        switch (s.Phase)
        {
            case TurnPhase.WaitBuy:
            {
                var tile = BoardConfig.GetTile(actor.Position);
                if (actor.MoneyMillion - tile.BuyPriceMillion >= AutoPlayCashReserve)
                {
                    var buy = _rooms.Engine.BuyProperty(s, id);
                    if (buy.Success) return buy;
                }
                return _rooms.Engine.SkipBuy(s, id);
            }
            case TurnPhase.WaitUpgrade:
            {
                if (actor.MoneyMillion - BoardConfig.UpgradeFloorPriceMillion >= AutoPlayCashReserve)
                {
                    var up = _rooms.Engine.UpgradeFloor(s, id, actor.Position);
                    if (up.Success) return up;
                }
                return _rooms.Engine.SkipUpgrade(s, id);
            }
            case TurnPhase.PayDebt when s.PendingDebt is not null:
            {
                // Đủ tiền thì trả; thiếu thì bán tầng / cầm cố từng ô (mỗi nhịp 1 bước), hết cách mới phá sản
                if (actor.MoneyMillion >= s.PendingDebt.AmountMillion)
                    return _rooms.Engine.PayPendingDebt(s, id);
                var mine = s.Ownerships.Values.Where(o => o.OwnerId == id && !o.Mortgaged).ToList();
                var withFloors = mine.FirstOrDefault(o => o.Floors > 1);
                if (withFloors is not null)
                {
                    var sell = _rooms.Engine.SellFloor(s, id, withFloors.TileId);
                    if (sell.Success) return sell;
                }
                foreach (var o in mine)
                {
                    var mort = _rooms.Engine.Mortgage(s, id, o.TileId);
                    if (mort.Success) return mort;
                }
                return PayOrBankrupt(s, id);
            }
            case TurnPhase.WaitBus:
            {
                // Bay về Xuất Phát để nhận thưởng qua ô Xuất Phát
                return _rooms.Engine.BusTravel(s, id, BoardConfig.StartTileId);
            }
            default:
                return TimeoutStepFor(s, actor);
        }
    }

    private GameActionResult PayOrBankrupt(GameRoomState s, string playerId)
    {
        var pay = _rooms.Engine.PayPendingDebt(s, playerId);
        return pay.Success ? pay : _rooms.Engine.DeclareBankruptcy(s, playerId);
    }
}
