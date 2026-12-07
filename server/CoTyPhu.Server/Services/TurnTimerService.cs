using CoTyPhu.Engine.Events;
using CoTyPhu.Engine.Models;
using CoTyPhu.Server.Dtos;
using CoTyPhu.Server.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace CoTyPhu.Server.Services;

/// <summary>
/// Tự động kiểm tra hết giờ lượt (45 giây) và hết giờ ván chơi.
/// </summary>
public sealed class TurnTimerService : BackgroundService
{
    private readonly RoomManager _rooms;
    private readonly IHubContext<GameHub> _hub;

    public TurnTimerService(RoomManager rooms, IHubContext<GameHub> hub)
    {
        _rooms = rooms;
        _hub = hub;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));

        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            var now = DateTime.UtcNow;

            foreach (var room in _rooms.GetAllRooms())
            {
                if (room.State.Phase is TurnPhase.Lobby or TurnPhase.GameOver)
                    continue;

                if (!await room.Lock.WaitAsync(0, stoppingToken))
                    continue;

                List<GameEvent>? eventsToBroadcast = null;
                GameStateDto? stateToBroadcast = null;

                try
                {
                    var s = room.State;

                    // 1. Kiểm tra giới hạn thời gian toàn ván
                    if (s.Rules.TimeLimitMinutes > 0 && s.GameStartedAtUtc.HasValue &&
                        now >= s.GameStartedAtUtc.Value.AddMinutes(s.Rules.TimeLimitMinutes))
                    {
                        var res = _rooms.Engine.FinishByTimeLimit(s);
                        if (res.Success)
                        {
                            eventsToBroadcast = [.. res.Events];
                            stateToBroadcast = GameStateDto.FromState(s);
                        }
                    }
                    // 2. Kiểm tra hết giờ lượt
                    else if (s.TurnDeadlineUtc.HasValue && now >= s.TurnDeadlineUtc.Value)
                    {
                        var currentId = s.CurrentPlayer.Id;
                        GameActionResult? res = s.Phase switch
                        {
                            TurnPhase.WaitRoll when s.CurrentPlayer.InJail => _rooms.Engine.ResolveJail(s, currentId, JailMethod.Roll),
                            TurnPhase.WaitRoll => _rooms.Engine.RollDice(s, currentId),
                            TurnPhase.WaitBuy => _rooms.Engine.SkipBuy(s, currentId),
                            TurnPhase.WaitUpgrade => _rooms.Engine.SkipUpgrade(s, currentId),
                            TurnPhase.WaitBus => _rooms.Engine.BusTravel(s, currentId, 1),
                            TurnPhase.WaitCardPick => _rooms.Engine.PickCard(s, currentId, Random.Shared.Next(0, s.PendingCardPick?.CardCount ?? 16)),
                            TurnPhase.PostAction => _rooms.Engine.EndTurn(s, currentId),
                            _ => null
                        };

                        if (res is { Success: true })
                        {
                            s.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(s.Rules.TurnTimeoutSeconds);
                            eventsToBroadcast = [.. res.Events];
                            stateToBroadcast = GameStateDto.FromState(s);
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
                        await _hub.Clients.Group(room.State.RoomCode).SendAsync("GameEventOccurred", eventsToBroadcast, stoppingToken);

                    await _hub.Clients.Group(room.State.RoomCode).SendAsync("GameStateUpdated", stateToBroadcast, stoppingToken);
                }
            }
        }
    }
}
