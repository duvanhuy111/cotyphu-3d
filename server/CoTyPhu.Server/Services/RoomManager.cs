using System.Collections.Concurrent;
using CoTyPhu.Engine.Engine;
using CoTyPhu.Engine.Models;

namespace CoTyPhu.Server.Services;

public sealed class RoomSession
{
    public required GameRoomState State { get; init; }
    public SemaphoreSlim Lock { get; } = new(1, 1);
    public Dictionary<string, string> SessionToPlayer { get; } = new(); // sessionId -> playerId
    public Dictionary<string, string> PlayerToConnection { get; } = new(); // playerId -> connectionId
    public HashSet<string> VoicePlayerIds { get; } = new(); // danh sách player đang bật voice trong phòng
    public Dictionary<string, DateTime> DisconnectedAtUtc { get; } = new(); // playerId -> thời điểm mất kết nối
    public DateTime LastAutoActionUtc { get; set; } = DateTime.MinValue; // nhịp máy tự chơi thay người offline
    public DateTime LastActivityUtc { get; set; } = DateTime.UtcNow;
    /// <summary>Lời đề nghị đổi nhân vật đang chờ: "fromId|toId" -> mã nhân vật được xin.</summary>
    public Dictionary<string, string> PendingCharacterSwaps { get; } = new();
}

public sealed record ConnectionMapping(string RoomCode, string PlayerId);

public sealed class RoomManager
{
    private static readonly string[] DefaultColors = ["#E74C3C", "#3498DB", "#2ECC71", "#F1C40F"];
    private static readonly string[] DefaultTokens = ["vespa", "xichlo", "trau", "nonla"];

    /// <summary>4 nhân vật chọn được (khớp CHARACTER_PRESETS phía client).</summary>
    public static readonly string[] CharacterIds = ["char_1", "char_2", "char_3", "char_4"];

    public static bool IsCharacterId(string? id) => id is not null && CharacterIds.Contains(id);

    /// <summary>Nhân vật mong muốn nếu còn trống, không thì nhân vật trống đầu tiên.</summary>
    public static string PickFreeCharacter(GameRoomState state, string? preferred)
    {
        var used = state.Players.Select(p => p.Avatar).ToHashSet();
        if (IsCharacterId(preferred) && !used.Contains(preferred!)) return preferred!;
        return CharacterIds.FirstOrDefault(c => !used.Contains(c)) ?? CharacterIds[state.Players.Count % CharacterIds.Length];
    }

    private readonly ConcurrentDictionary<string, RoomSession> _rooms = new();
    private readonly ConcurrentDictionary<string, ConnectionMapping> _connections = new();
    private readonly GameEngine _engine = new();

    public GameEngine Engine => _engine;

    public IEnumerable<RoomSession> GetAllRooms() => _rooms.Values;

    public RoomSession? GetRoom(string roomCode) =>
        _rooms.TryGetValue(roomCode.Trim(), out var session) ? session : null;

    public ConnectionMapping? GetConnection(string connectionId) =>
        _connections.TryGetValue(connectionId, out var map) ? map : null;

    public async Task<(RoomSession Room, PlayerState Player, string SessionId)> CreateRoomAsync(
        string connectionId, string playerName, string avatar)
    {
        var code = GenerateRoomCode();
        var playerId = $"p_{Guid.NewGuid():N}"[..10];
        var sessionId = Guid.NewGuid().ToString("N");

        var player = new PlayerState
        {
            Id = playerId,
            Name = string.IsNullOrWhiteSpace(playerName) ? "Chủ phòng" : playerName.Trim(),
            Avatar = IsCharacterId(avatar) ? avatar : CharacterIds[0],
            Token = DefaultTokens[0],
            Color = DefaultColors[0],
            IsReady = true,
            IsConnected = true
        };

        var state = new GameRoomState
        {
            RoomCode = code,
            HostPlayerId = playerId
        };
        state.Players.Add(player);
        state.Version = 1;

        var session = new RoomSession { State = state };
        session.SessionToPlayer[sessionId] = playerId;
        session.PlayerToConnection[playerId] = connectionId;

        _rooms[code] = session;
        _connections[connectionId] = new ConnectionMapping(code, playerId);

        await Task.CompletedTask;
        return (session, player, sessionId);
    }

    public async Task<(bool Ok, string? Error, RoomSession? Room, PlayerState? Player, string? SessionId, bool IsReconnect)> JoinRoomAsync(
        string connectionId, string roomCode, string playerName, string avatar, string? existingSessionId)
    {
        var room = GetRoom(roomCode);
        if (room is null)
            return (false, $"Không tìm thấy phòng mã {roomCode}.", null, null, null, false);

        await room.Lock.WaitAsync();
        try
        {
            room.LastActivityUtc = DateTime.UtcNow;

            // 1. Thử reconnect theo sessionId
            if (!string.IsNullOrWhiteSpace(existingSessionId) &&
                room.SessionToPlayer.TryGetValue(existingSessionId, out var existingPlayerId))
            {
                var existingPlayer = room.State.Players.FirstOrDefault(p => p.Id == existingPlayerId);
                if (existingPlayer is not null)
                {
                    existingPlayer.IsConnected = true;
                    room.DisconnectedAtUtc.Remove(existingPlayer.Id);
                    room.PlayerToConnection[existingPlayer.Id] = connectionId;
                    _connections[connectionId] = new ConnectionMapping(room.State.RoomCode, existingPlayer.Id);
                    room.State.Version++;
                    return (true, null, room, existingPlayer, existingSessionId, true);
                }
            }

            // Có sessionId cũ nhưng không còn trong phòng (đã bị kick / tự out) -> không tự tạo người mới
            if (!string.IsNullOrWhiteSpace(existingSessionId))
                return (false, "Bạn không còn ở trong phòng này.", null, null, null, false);

            // 2. Tham gia mới
            if (room.State.Phase != TurnPhase.Lobby)
                return (false, "Phòng đã bắt đầu chơi rồi.", null, null, null, false);

            if (room.State.Players.Count >= 4)
                return (false, "Phòng đã đủ tối đa 4 người chơi.", null, null, null, false);

            var slot = room.State.Players.Count;
            var playerId = $"p_{Guid.NewGuid():N}"[..10];
            var sessionId = Guid.NewGuid().ToString("N");

            var player = new PlayerState
            {
                Id = playerId,
                Name = string.IsNullOrWhiteSpace(playerName) ? $"Bạn {slot + 1}" : playerName.Trim(),
                Avatar = PickFreeCharacter(room.State, avatar),
                Token = DefaultTokens[slot % DefaultTokens.Length],
                Color = DefaultColors[slot % DefaultColors.Length],
                IsReady = false,
                IsConnected = true
            };

            room.State.Players.Add(player);
            room.SessionToPlayer[sessionId] = playerId;
            room.PlayerToConnection[playerId] = connectionId;
            _connections[connectionId] = new ConnectionMapping(room.State.RoomCode, playerId);
            room.State.Version++;

            return (true, null, room, player, sessionId, false);
        }
        finally
        {
            room.Lock.Release();
        }
    }

    public async Task<(string? RoomCode, string? PlayerId)> HandleDisconnectAsync(string connectionId)
    {
        if (!_connections.TryRemove(connectionId, out var map))
            return (null, null);

        var room = GetRoom(map.RoomCode);
        if (room is null)
            return (null, null);

        await room.Lock.WaitAsync();
        try
        {
            // Chỉ đánh dấu mất kết nối nếu connectionId này vẫn là connection hiện tại của player
            if (room.PlayerToConnection.TryGetValue(map.PlayerId, out var activeConn) && activeConn == connectionId)
            {
                var player = room.State.Players.FirstOrDefault(p => p.Id == map.PlayerId);
                if (player is not null)
                {
                    player.IsConnected = false;
                    room.DisconnectedAtUtc[player.Id] = DateTime.UtcNow;
                    room.State.Version++;
                }
                room.VoicePlayerIds.Remove(map.PlayerId);
            }
            return (map.RoomCode, map.PlayerId);
        }
        finally
        {
            room.Lock.Release();
        }
    }

    public async Task<(string? RoomCode, string? PlayerId, RoomSession? Room)> LeaveRoomAsync(string connectionId)
    {
        if (!_connections.TryRemove(connectionId, out var map))
            return (null, null, null);

        var room = GetRoom(map.RoomCode);
        if (room is null)
            return (null, null, null);

        await room.Lock.WaitAsync();
        try
        {
            room.VoicePlayerIds.Remove(map.PlayerId);
            room.PlayerToConnection.Remove(map.PlayerId);

            var sessKeys = room.SessionToPlayer
                .Where(kv => kv.Value == map.PlayerId)
                .Select(kv => kv.Key)
                .ToList();
            foreach (var k in sessKeys) room.SessionToPlayer.Remove(k);

            if (room.State.Phase == TurnPhase.Lobby)
            {
                room.State.Players.RemoveAll(p => p.Id == map.PlayerId);
                if (room.State.Players.Count == 0)
                {
                    _rooms.TryRemove(map.RoomCode, out _);
                    return (map.RoomCode, map.PlayerId, null);
                }
                if (room.State.HostPlayerId == map.PlayerId)
                    room.State.HostPlayerId = room.State.Players[0].Id;

                room.State.Version++;
            }
            else if (room.State.Phase != TurnPhase.GameOver)
            {
                var player = room.State.Players.FirstOrDefault(p => p.Id == map.PlayerId);
                if (player is not null && !player.IsBankrupt)
                {
                    player.IsConnected = false;
                    // Nếu đang giữa ván thì xử lý phá sản để trả đất về ngân hàng và nhường lượt không bị treo phòng
                    _engine.DeclareBankruptcy(room.State, map.PlayerId);
                }
                if (room.State.HostPlayerId == map.PlayerId)
                {
                    var nextHost = room.State.Players.FirstOrDefault(p => !p.IsBankrupt && p.Id != map.PlayerId)
                                   ?? room.State.Players.FirstOrDefault(p => p.Id != map.PlayerId);
                    if (nextHost is not null) room.State.HostPlayerId = nextHost.Id;
                }
            }

            return (map.RoomCode, map.PlayerId, room);
        }
        finally
        {
            room.Lock.Release();
        }
    }

    /// <summary>Gỡ hẳn 1 người khỏi phòng chờ (dùng cho kick / mất kết nối). Gọi khi ĐANG giữ room.Lock.</summary>
    private string? RemoveLobbyPlayerLocked(RoomSession room, string playerId)
    {
        room.PlayerToConnection.Remove(playerId, out var connId);
        if (connId is not null) _connections.TryRemove(connId, out _);
        room.VoicePlayerIds.Remove(playerId);
        room.DisconnectedAtUtc.Remove(playerId);
        foreach (var k in room.SessionToPlayer.Where(kv => kv.Value == playerId).Select(kv => kv.Key).ToList())
            room.SessionToPlayer.Remove(k);

        room.State.Players.RemoveAll(p => p.Id == playerId);
        if (room.State.Players.Count == 0)
        {
            _rooms.TryRemove(room.State.RoomCode, out _);
        }
        else if (room.State.HostPlayerId == playerId)
        {
            room.State.HostPlayerId = room.State.Players[0].Id;
            room.State.Players[0].IsReady = true;
        }
        room.State.Version++;
        return connId;
    }

    /// <summary>Chủ phòng mời 1 người ra khỏi phòng chờ.</summary>
    public async Task<(bool Ok, string? Error, RoomSession? Room, string? KickedConnectionId)> KickPlayerAsync(
        string hostConnectionId, string targetPlayerId)
    {
        var map = GetConnection(hostConnectionId);
        if (map is null) return (false, "Bạn chưa vào phòng nào.", null, null);
        var room = GetRoom(map.RoomCode);
        if (room is null) return (false, "Phòng không tồn tại.", null, null);

        await room.Lock.WaitAsync();
        try
        {
            if (room.State.HostPlayerId != map.PlayerId)
                return (false, "Chỉ chủ phòng mới được mời người chơi ra.", null, null);
            if (room.State.Phase != TurnPhase.Lobby)
                return (false, "Chỉ mời ra được khi đang ở phòng chờ.", null, null);
            if (targetPlayerId == map.PlayerId)
                return (false, "Không thể tự mời chính mình ra.", null, null);
            if (room.State.Players.All(p => p.Id != targetPlayerId))
                return (false, "Người chơi không còn trong phòng.", null, null);

            var connId = RemoveLobbyPlayerLocked(room, targetPlayerId);
            return (true, null, room, connId);
        }
        finally
        {
            room.Lock.Release();
        }
    }

    /// <summary>Ở phòng chờ: ai mất kết nối quá lâu thì tự out. Trả về true nếu có thay đổi.</summary>
    public bool PurgeDisconnectedLobbyPlayersLocked(RoomSession room, DateTime now, TimeSpan grace)
    {
        if (room.State.Phase != TurnPhase.Lobby) return false;
        // Người đã offline/rời từ ván trước mà chưa được đánh dấu -> bắt đầu đếm giờ từ bây giờ
        foreach (var p in room.State.Players.Where(p => !p.IsConnected && !room.DisconnectedAtUtc.ContainsKey(p.Id)))
            room.DisconnectedAtUtc[p.Id] = now;
        if (room.DisconnectedAtUtc.Count == 0) return false;
        var expired = room.DisconnectedAtUtc
            .Where(kv => now - kv.Value >= grace)
            .Select(kv => kv.Key)
            .ToList();
        foreach (var id in expired)
        {
            var p = room.State.Players.FirstOrDefault(x => x.Id == id);
            if (p is null || p.IsConnected) { room.DisconnectedAtUtc.Remove(id); continue; }
            RemoveLobbyPlayerLocked(room, id);
        }
        return expired.Count > 0;
    }

    public bool RoomExists(string roomCode) => _rooms.ContainsKey(roomCode);

    private string GenerateRoomCode()
    {
        for (var i = 0; i < 50; i++)
        {
            var code = Random.Shared.Next(1000, 9999).ToString();
            if (!_rooms.ContainsKey(code)) return code;
        }
        return Random.Shared.Next(10000, 99999).ToString();
    }
}
