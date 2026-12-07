namespace CoTyPhu.Engine.Models;

/// <summary>
/// Định nghĩa 1 ô trên bàn cờ 32 ô. Mọi mệnh giá tính bằng đơn vị TRIỆU (1 Tỷ = 1000).
/// </summary>
public sealed record TileDefinition(
    int Id,
    string Name,
    TileType Type,
    string? Group = null,
    int BuyPriceMillion = 0,
    int UpgradePriceMillion = 0,
    int MortgageValueMillion = 0,
    int[]? FeesMillion = null
);
