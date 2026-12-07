namespace CoTyPhu.Engine.Models;

public sealed class TradeOffer
{
    public required string Id { get; init; }
    public required string FromPlayerId { get; init; }
    public required string ToPlayerId { get; init; }
    public List<int> OfferTileIds { get; init; } = [];
    public int OfferMoneyMillion { get; init; }
    public int OfferJailCards { get; init; }
    public List<int> RequestTileIds { get; init; } = [];
    public int RequestMoneyMillion { get; init; }
    public int RequestJailCards { get; init; }
}

public sealed record CardDefinition(
    string Id,
    CardDeckType Deck,
    string Title,
    string Description,
    CardEffectType Effect,
    int AmountMillion = 0,
    int TargetTileId = 0,
    int RelativeSteps = 0
);

public sealed record PendingDebt(
    string DebtorId,
    string? CreditorId, // null = nợ Ngân hàng / Thuế
    int AmountMillion,
    string Reason
);

public sealed record PendingCardPick(
    string PlayerId,
    CardDeckType Deck,
    int CardCount
);
