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
)
{
    /// <summary>
    /// Thẻ này là "hên" hay "xui" với người rút? (dùng để chọn nhạc / giọng đọc).
    /// Xui: phải trả tiền, vào tù, hoặc bị lùi ô. Còn lại là hên.
    /// </summary>
    public bool IsLucky => Effect switch
    {
        CardEffectType.PayMoney or CardEffectType.PayPerFloor or CardEffectType.PayPerCity
            or CardEffectType.PayEachPlayer or CardEffectType.GoToJail => false,
        CardEffectType.MoveRelative => RelativeSteps >= 0,
        _ => true
    };
}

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
