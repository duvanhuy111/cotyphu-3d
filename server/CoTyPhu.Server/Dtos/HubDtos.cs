using CoTyPhu.Engine.Engine;
using CoTyPhu.Engine.Models;

namespace CoTyPhu.Server.Dtos;

public sealed record PlayerDto(
    string Id,
    string Name,
    string Avatar,
    string Token,
    string Color,
    bool IsReady,
    bool IsConnected,
    int MoneyMillion,
    int Position,
    bool InJail,
    int JailTurnsLeft,
    int JailFreeCards,
    int FeeShields,
    bool SkipNextTurn,
    bool IsBankrupt
);

public sealed record OwnershipDto(
    int TileId,
    string OwnerId,
    int Floors,
    bool Mortgaged
);

public sealed record GameStateDto(
    string RoomCode,
    string HostPlayerId,
    int Version,
    string Phase,
    HouseRules Rules,
    List<PlayerDto> Players,
    List<OwnershipDto> Ownerships,
    int CurrentPlayerIndex,
    string? CurrentPlayerId,
    int DoublesCount,
    bool CanRollAgain,
    int[]? LastDice,
    PendingDebt? PendingDebt,
    PendingCardPick? PendingCardPick,
    TradeOffer? PendingTrade,
    string? WinnerPlayerId,
    DateTime? TurnDeadlineUtc,
    Dictionary<string, int[]> OrderDice,
    bool AwaitingManualEnd
)
{
    public static GameStateDto FromState(GameRoomState s) => new(
        s.RoomCode,
        s.HostPlayerId,
        s.Version,
        s.Phase.ToString(),
        s.Rules,
        s.Players.Select(p => new PlayerDto(
            p.Id, p.Name, p.Avatar, p.Token, p.Color,
            p.IsReady, p.IsConnected, p.MoneyMillion, p.Position,
            p.InJail, p.JailTurnsLeft, p.JailFreeCards, p.FeeShields,
            p.SkipNextTurn, p.IsBankrupt)).ToList(),
        s.Ownerships.Values.Select(o => new OwnershipDto(o.TileId, o.OwnerId, o.Floors, o.Mortgaged)).ToList(),
        s.CurrentPlayerIndex,
        s.Players.Count > 0 && s.CurrentPlayerIndex < s.Players.Count ? s.CurrentPlayer.Id : null,
        s.DoublesCount,
        s.CanRollAgain,
        s.LastDice is { } d ? [d.D1, d.D2] : null,
        s.PendingDebt,
        s.PendingCardPick,
        s.PendingTrade,
        s.WinnerPlayerId,
        s.TurnDeadlineUtc,
        new Dictionary<string, int[]>(s.OrderDice),
        GameEngine.HasPendingDecision(s)
    );
}

public sealed record JoinRoomResponse(
    bool Success,
    string? Error,
    string? RoomCode,
    string? PlayerId,
    string? SessionId,
    GameStateDto? State
);

public sealed record ProposeTradeRequest(
    string ToPlayerId,
    List<int> OfferTileIds,
    int OfferMoneyMillion,
    int OfferJailCards,
    List<int> RequestTileIds,
    int RequestMoneyMillion,
    int RequestJailCards
);
