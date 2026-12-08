using CoTyPhu.Engine.Events;
using CoTyPhu.Engine.Models;
using CoTyPhu.Server.Dtos;
using CoTyPhu.Server.Services;
using Microsoft.AspNetCore.SignalR;

namespace CoTyPhu.Server.Hubs;

public sealed class GameHub : Hub
{
    private readonly RoomManager _rooms;

    public GameHub(RoomManager rooms)
    {
        _rooms = rooms;
    }

    public async Task<JoinRoomResponse> CreateRoom(string playerName, string avatar = "avatar1")
    {
        var (room, player, sessionId) = await _rooms.CreateRoomAsync(Context.ConnectionId, playerName, avatar);
        await Groups.AddToGroupAsync(Context.ConnectionId, room.State.RoomCode);

        var dto = GameStateDto.FromState(room.State);
        await Clients.Group(room.State.RoomCode).SendAsync("GameStateUpdated", dto);

        return new JoinRoomResponse(true, null, room.State.RoomCode, player.Id, sessionId, dto);
    }

    public async Task<JoinRoomResponse> JoinRoom(string roomCode, string playerName, string avatar = "avatar2", string? sessionId = null)
    {
        var (ok, error, room, player, finalSessionId, isReconnect) =
            await _rooms.JoinRoomAsync(Context.ConnectionId, roomCode, playerName, avatar, sessionId);

        if (!ok || room is null || player is null)
            return new JoinRoomResponse(false, error, null, null, null, null);

        await Groups.AddToGroupAsync(Context.ConnectionId, room.State.RoomCode);

        var dto = GameStateDto.FromState(room.State);
        await Clients.Group(room.State.RoomCode).SendAsync("GameStateUpdated", dto);

        if (isReconnect)
        {
            await Clients.Group(room.State.RoomCode).SendAsync("PlayerPresenceChanged",
                new { playerId = player.Id, name = player.Name, isConnected = true });
        }

        return new JoinRoomResponse(true, null, room.State.RoomCode, player.Id, finalSessionId, dto);
    }

    public Task UpdateLobby(string token, string color, bool isReady) =>
        ExecuteInRoomAsync((state, playerId) =>
        {
            if (state.Phase != TurnPhase.Lobby)
                return GameActionResult.Fail("Phòng đã bắt đầu.");

            var p = state.Players.First(x => x.Id == playerId);
            if (!string.IsNullOrWhiteSpace(token)) p.Token = token;
            if (!string.IsNullOrWhiteSpace(color)) p.Color = color;
            p.IsReady = isReady;
            state.Version++;
            return GameActionResult.Ok();
        });

    /// <summary>
    /// Chọn nhân vật ở phòng chờ. Nhân vật còn trống -> lấy luôn.
    /// Đang thuộc người khác -> gửi lời đề nghị đổi cho người đó xác nhận.
    /// </summary>
    public async Task SelectCharacter(string characterId)
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null) return;
        var room = _rooms.GetRoom(map.RoomCode);
        if (room is null) return;

        string? error = null;
        string? targetConn = null;
        object? request = null;
        GameStateDto? dto = null;

        await room.Lock.WaitAsync();
        try
        {
            var state = room.State;
            var me = state.Players.FirstOrDefault(p => p.Id == map.PlayerId);
            if (state.Phase != TurnPhase.Lobby) error = "Chỉ đổi nhân vật được ở phòng chờ.";
            else if (me is null) error = "Bạn không còn trong phòng.";
            else if (!RoomManager.IsCharacterId(characterId)) error = "Nhân vật không hợp lệ.";
            else if (me.Avatar == characterId) { /* đang dùng rồi */ }
            else
            {
                var owner = state.Players.FirstOrDefault(p => p.Id != me.Id && p.Avatar == characterId);
                if (owner is null)
                {
                    me.Avatar = characterId;
                    state.Version++;
                    dto = GameStateDto.FromState(state);
                }
                else
                {
                    room.PlayerToConnection.TryGetValue(owner.Id, out targetConn);
                    if (targetConn is null || !owner.IsConnected)
                        error = $"{owner.Name} đang mất kết nối, chưa đổi được.";
                    else
                        room.PendingCharacterSwaps[$"{me.Id}|{owner.Id}"] = characterId;
                    request = new
                    {
                        fromPlayerId = me.Id,
                        fromName = me.Name,
                        fromCharacter = me.Avatar,
                        toCharacter = characterId
                    };
                }
            }
        }
        finally
        {
            room.Lock.Release();
        }

        if (error is not null)
        {
            await Clients.Caller.SendAsync("GameError", error);
            return;
        }
        if (dto is not null)
            await Clients.Group(map.RoomCode).SendAsync("GameStateUpdated", dto);
        if (targetConn is not null && request is not null)
            await Clients.Client(targetConn).SendAsync("CharacterSwapRequested", request);
    }

    /// <summary>Người được xin trả lời lời đề nghị đổi nhân vật.</summary>
    public async Task RespondCharacterSwap(string fromPlayerId, bool accept)
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null) return;
        var room = _rooms.GetRoom(map.RoomCode);
        if (room is null) return;

        string? error = null;
        string? requesterConn = null;
        string myName = "";
        GameStateDto? dto = null;
        var accepted = false;

        await room.Lock.WaitAsync();
        try
        {
            var state = room.State;
            var key = $"{fromPlayerId}|{map.PlayerId}";
            if (!room.PendingCharacterSwaps.Remove(key, out var wantedChar))
                error = "Lời đề nghị đổi nhân vật không còn hiệu lực.";
            else
            {
                var me = state.Players.FirstOrDefault(p => p.Id == map.PlayerId);
                var requester = state.Players.FirstOrDefault(p => p.Id == fromPlayerId);
                myName = me?.Name ?? "";
                room.PlayerToConnection.TryGetValue(fromPlayerId, out requesterConn);

                if (state.Phase != TurnPhase.Lobby || me is null || requester is null)
                    error = "Không đổi được nữa (phòng đã bắt đầu hoặc người chơi đã rời).";
                else if (me.Avatar != wantedChar)
                    error = "Bạn đã đổi sang nhân vật khác rồi.";
                else if (accept)
                {
                    (me.Avatar, requester.Avatar) = (requester.Avatar, me.Avatar);
                    state.Version++;
                    dto = GameStateDto.FromState(state);
                    accepted = true;
                }
            }
        }
        finally
        {
            room.Lock.Release();
        }

        if (error is not null)
        {
            await Clients.Caller.SendAsync("GameError", error);
            return;
        }
        if (dto is not null)
            await Clients.Group(map.RoomCode).SendAsync("GameStateUpdated", dto);
        if (requesterConn is not null)
            await Clients.Client(requesterConn).SendAsync("CharacterSwapResult", new { accepted, byName = myName });
    }

    public Task UpdateSettings(HouseRules rules) =>
        ExecuteInRoomAsync((state, playerId) =>
        {
            if (state.Phase != TurnPhase.Lobby)
                return GameActionResult.Fail("Chỉ chỉnh luật khi đang ở phòng chờ.");
            if (state.HostPlayerId != playerId)
                return GameActionResult.Fail("Chỉ chủ phòng mới được chỉnh luật.");

            state.Rules = rules;
            state.Version++;
            return GameActionResult.Ok(new GameEvent("SettingsUpdated", "Chủ phòng đã cập nhật luật chơi."));
        });

    public Task StartGame() =>
        ExecuteInRoomAsync((state, playerId) =>
        {
            if (state.HostPlayerId != playerId)
                return GameActionResult.Fail("Chỉ chủ phòng mới có thể bắt đầu ván.");
            var notReady = state.Players.Where(p => p.Id != state.HostPlayerId && !p.IsReady).Select(p => p.Name).ToList();
            if (notReady.Count > 0)
                return GameActionResult.Fail($"Chờ {string.Join(", ", notReady)} bấm SẴN SÀNG.");
            return _rooms.Engine.StartGame(state, rollForOrder: true);
        });

    public Task PlayAgain() =>
        ExecuteInRoomAsync((state, playerId) =>
        {
            if (state.HostPlayerId != playerId)
                return GameActionResult.Fail("Chỉ chủ phòng mới có thể tạo ván mới.");
            state.Phase = TurnPhase.Lobby;
            // Ván mới: mọi người (trừ chủ phòng) phải bấm SẴN SÀNG lại
            foreach (var p in state.Players) p.IsReady = p.Id == state.HostPlayerId;
            state.PendingDebt = null;
            state.PendingCardPick = null;
            state.PendingTrade = null;
            state.WinnerPlayerId = null;
            state.Version++;
            return GameActionResult.Ok(new GameEvent("ReturnedToLobby", "Chủ phòng đã đưa cả nhóm về Phòng chờ để chơi ván mới!"));
        });

    public async Task KickPlayer(string targetPlayerId)
    {
        var (ok, error, room, kickedConn) = await _rooms.KickPlayerAsync(Context.ConnectionId, targetPlayerId);
        if (!ok || room is null)
        {
            await Clients.Caller.SendAsync("GameError", error ?? "Không mời ra được.");
            return;
        }

        var roomCode = room.State.RoomCode;
        if (kickedConn is not null)
        {
            await Clients.Client(kickedConn).SendAsync("Kicked", "Bạn đã bị chủ phòng mời ra khỏi phòng.");
            await Groups.RemoveFromGroupAsync(kickedConn, roomCode);
        }
        await Clients.Group(roomCode).SendAsync("VoicePeerLeft", targetPlayerId);
        await Clients.Group(roomCode).SendAsync("GameStateUpdated", GameStateDto.FromState(room.State));
    }

    public async Task LeaveRoom()
    {
        var (roomCode, playerId, room) = await _rooms.LeaveRoomAsync(Context.ConnectionId);
        if (roomCode is null) return;

        await Groups.RemoveFromGroupAsync(Context.ConnectionId, roomCode);

        if (playerId is not null)
        {
            await Clients.Group(roomCode).SendAsync("VoicePeerLeft", playerId);
        }

        if (room is not null)
        {
            await Clients.Group(roomCode).SendAsync("GameStateUpdated", GameStateDto.FromState(room.State));
        }
    }

    public Task RollForOrder() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.RollForOrder(state, playerId));

    public Task RollDice() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.RollDice(state, playerId));

    public Task ResolveJail(string method) =>
        ExecuteInRoomAsync((state, playerId) =>
        {
            var parsed = method.ToLowerInvariant() switch
            {
                "pay" => JailMethod.Pay,
                "card" => JailMethod.Card,
                _ => JailMethod.Roll
            };
            return _rooms.Engine.ResolveJail(state, playerId, parsed);
        });

    public Task BuyProperty() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.BuyProperty(state, playerId));

    public Task SkipBuy() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.SkipBuy(state, playerId));

    public Task UpgradeFloor(int tileId) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.UpgradeFloor(state, playerId, tileId));

    public Task SkipUpgrade() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.SkipUpgrade(state, playerId));

    public Task BusTravel(int targetTileId) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.BusTravel(state, playerId, targetTileId));

    public Task PickCard(int chosenIndex) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.PickCard(state, playerId, chosenIndex));

    public Task SellFloor(int tileId) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.SellFloor(state, playerId, tileId));

    public Task Mortgage(int tileId) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.Mortgage(state, playerId, tileId));

    public Task Unmortgage(int tileId) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.Unmortgage(state, playerId, tileId));

    public Task PayPendingDebt() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.PayPendingDebt(state, playerId));

    public Task DeclareBankruptcy() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.DeclareBankruptcy(state, playerId));

    public Task ProposeTrade(ProposeTradeRequest req) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.ProposeTrade(state, new TradeOffer
        {
            Id = Guid.NewGuid().ToString("N")[..8],
            FromPlayerId = playerId,
            ToPlayerId = req.ToPlayerId,
            OfferTileIds = req.OfferTileIds,
            OfferMoneyMillion = req.OfferMoneyMillion,
            OfferJailCards = req.OfferJailCards,
            RequestTileIds = req.RequestTileIds,
            RequestMoneyMillion = req.RequestMoneyMillion,
            RequestJailCards = req.RequestJailCards
        }));

    public Task RespondTrade(string tradeId, bool accept) =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.RespondTrade(state, playerId, tradeId, accept));

    public Task EndTurn() =>
        ExecuteInRoomAsync((state, playerId) => _rooms.Engine.EndTurn(state, playerId));

    public async Task SendEmoji(string emoji)
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null || string.IsNullOrWhiteSpace(emoji)) return;

        await Clients.Group(map.RoomCode).SendAsync("EmojiReceived", new
        {
            playerId = map.PlayerId,
            emoji = emoji[..Math.Min(emoji.Length, 8)]
        });
    }

    // ----------------- Voice Chat WebRTC Signaling (tối đa 4 người) -----------------

    public async Task<string[]> JoinVoice()
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null) return [];
        var room = _rooms.GetRoom(map.RoomCode);
        if (room is null) return [];

        string[] existingPeers;
        await room.Lock.WaitAsync();
        try
        {
            existingPeers = room.VoicePlayerIds.Where(id => id != map.PlayerId).ToArray();
            room.VoicePlayerIds.Add(map.PlayerId);
        }
        finally
        {
            room.Lock.Release();
        }

        await Clients.GroupExcept(map.RoomCode, Context.ConnectionId)
            .SendAsync("VoicePeerJoined", map.PlayerId);

        return existingPeers;
    }

    public async Task LeaveVoice()
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null) return;
        var room = _rooms.GetRoom(map.RoomCode);
        if (room is null) return;

        await room.Lock.WaitAsync();
        try
        {
            room.VoicePlayerIds.Remove(map.PlayerId);
        }
        finally
        {
            room.Lock.Release();
        }

        await Clients.GroupExcept(map.RoomCode, Context.ConnectionId)
            .SendAsync("VoicePeerLeft", map.PlayerId);
    }

    public async Task SendVoiceSignal(string targetPlayerId, string signalType, string payloadJson)
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null) return;
        var room = _rooms.GetRoom(map.RoomCode);
        if (room is null) return;

        string? targetConnId;
        await room.Lock.WaitAsync();
        try
        {
            room.PlayerToConnection.TryGetValue(targetPlayerId, out targetConnId);
        }
        finally
        {
            room.Lock.Release();
        }

        if (!string.IsNullOrWhiteSpace(targetConnId))
        {
            await Clients.Client(targetConnId).SendAsync("VoiceSignalReceived", new
            {
                fromPlayerId = map.PlayerId,
                signalType,
                payloadJson
            });
        }
    }

    public async Task SetVoiceMuted(bool isMuted)
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null) return;

        await Clients.Group(map.RoomCode).SendAsync("VoiceMuteUpdated", new
        {
            playerId = map.PlayerId,
            isMuted
        });
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var (roomCode, playerId) = await _rooms.HandleDisconnectAsync(Context.ConnectionId);
        if (roomCode is not null && playerId is not null)
        {
            var room = _rooms.GetRoom(roomCode);
            if (room is not null)
            {
                await Clients.Group(roomCode).SendAsync("VoicePeerLeft", playerId);
                await Clients.Group(roomCode).SendAsync("PlayerPresenceChanged",
                    new { playerId, isConnected = false });
                await Clients.Group(roomCode).SendAsync("GameStateUpdated", GameStateDto.FromState(room.State));
            }
        }
        await base.OnDisconnectedAsync(exception);
    }

    private async Task ExecuteInRoomAsync(Func<GameRoomState, string, GameActionResult> action)
    {
        var map = _rooms.GetConnection(Context.ConnectionId);
        if (map is null)
        {
            await Clients.Caller.SendAsync("GameError", "Bạn chưa vào phòng nào.");
            return;
        }

        var room = _rooms.GetRoom(map.RoomCode);
        if (room is null)
        {
            await Clients.Caller.SendAsync("GameError", "Phòng không tồn tại.");
            return;
        }

        GameActionResult result;
        GameStateDto? updatedDto = null;

        await room.Lock.WaitAsync();
        try
        {
            room.LastActivityUtc = DateTime.UtcNow;
            result = action(room.State, map.PlayerId);
            if (result.Success)
            {
                // Bước tung chọn người đi trước có đồng hồ riêng (không gia hạn mỗi lần 1 người tung)
                if (room.State.Phase is not (TurnPhase.Lobby or TurnPhase.GameOver or TurnPhase.OrderRoll))
                    room.State.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(room.State.Rules.TurnTimeoutSeconds);

                updatedDto = GameStateDto.FromState(room.State);
            }
        }
        finally
        {
            room.Lock.Release();
        }

        if (!result.Success)
        {
            await Clients.Caller.SendAsync("GameError", result.Error ?? "Thao tác không hợp lệ.");
            return;
        }

        if (result.Events.Count > 0)
            await Clients.Group(map.RoomCode).SendAsync("GameEventOccurred", result.Events);

        if (updatedDto is not null)
            await Clients.Group(map.RoomCode).SendAsync("GameStateUpdated", updatedDto);
    }
}
