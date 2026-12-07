using CoTyPhu.Engine.Models;

namespace CoTyPhu.Engine.Board;

/// <summary>
/// Bàn cờ thật 32 ô: Cờ Tỷ Phú "Vì Một Việt Nam Thịnh Vượng" (BENRIKIDS / VIJAGO).
/// Mọi mệnh giá tính bằng TRIỆU (1 Tỷ = 1_000).
/// </summary>
public static class BoardConfig
{
    public const int TotalTiles = 32;
    public const int StartTileId = 1;
    public const int JailTileId = 9;
    public const int BusTileId = 17;
    public const int VisitJailTileId = 25;
    public const int TaxTileId = 32;

    public const int MaxFloors = 4;
    public const int UpgradeFloorPriceMillion = 1_000;   // 1 Tỷ / tầng
    public const int SellFloorRefundMillion = 500;       // 500 Triệu / tầng
    public const int JailBailMillion = 1_000;            // 1 Tỷ
    public const int JailMaxTurns = 2;                   // Giữ tối đa 2 lượt
    public const int TaxAmountMillion = 1_000;           // 1 Tỷ

    public static readonly IReadOnlyList<TileDefinition> Tiles =
    [
        // Cạnh dưới: Ô 01 -> Ô 09
        new(1,  "XUẤT PHÁT",      TileType.Start),
        new(2,  "Thanh Hóa",      TileType.City,   "Xanh lá",    6_000, 1_000, 3_000, [1_200, 1_500, 1_800, 2_100]),
        new(3,  "CƠ HỘI",         TileType.Chance),
        new(4,  "Đà Nẵng",        TileType.City,   "Xanh lá",    7_000, 1_000, 3_500, [1_400, 1_800, 2_100, 2_500]),
        new(5,  "Sầm Sơn",        TileType.Resort, "Nghỉ dưỡng", 2_000, 0,     1_000, [500, 1_000, 2_000]),
        new(6,  "Lạng Sơn",       TileType.City,   "Đỏ cam",     3_000, 1_000, 1_500, [600, 800, 900, 1_100]),
        new(7,  "Đà Lạt",         TileType.City,   "Đỏ cam",     5_000, 1_000, 2_500, [1_000, 1_300, 1_500, 1_800]),
        new(8,  "Thủ Đô Hà Nội",  TileType.City,   "Đỏ cam",    10_000, 1_000, 5_000, [2_000, 2_500, 3_000, 3_500]),
        new(9,  "VÀO TÙ",         TileType.Jail),

        // Cạnh trái: Ô 10 -> Ô 17
        new(10, "Nha Trang",      TileType.City,   "Vàng",       5_000, 1_000, 2_500, [1_000, 1_300, 1_500, 1_800]),
        new(11, "T.T. Huế",       TileType.City,   "Vàng",       6_000, 1_000, 3_000, [1_200, 1_500, 1_800, 2_100]),
        new(12, "Hội An",         TileType.City,   "Vàng",       5_000, 1_000, 2_500, [1_000, 1_300, 1_500, 1_800]),
        new(13, "KHÍ VẬN",        TileType.Chest),
        new(14, "Tây Ninh",       TileType.City,   "Xanh dương", 3_000, 1_000, 1_500, [600, 800, 900, 1_100]),
        new(15, "Điện Biên",      TileType.City,   "Xanh dương", 3_000, 1_000, 1_500, [600, 800, 900, 1_100]),
        new(16, "Vũng Tàu",       TileType.Resort, "Nghỉ dưỡng", 2_000, 0,     1_000, [500, 1_000, 2_000]),
        new(17, "BẾN XE",         TileType.Bus),

        // Cạnh trên: Ô 18 -> Ô 25
        new(18, "Bình Dương",     TileType.City,   "Tím",        4_000, 1_000, 2_000, [800, 1_000, 1_200, 1_400]),
        new(19, "Phú Quốc",       TileType.Resort, "Nghỉ dưỡng", 2_000, 0,     1_000, [500, 1_000, 2_000]),
        new(20, "Thái Bình",      TileType.City,   "Tím",        4_000, 1_000, 2_000, [800, 1_000, 1_200, 1_400]),
        new(21, "CƠ HỘI",         TileType.Chance),
        new(22, "Hải Phòng",      TileType.City,   "Xanh ngọc",  7_000, 1_000, 3_500, [1_400, 1_800, 2_100, 2_500]),
        new(23, "Sapa",           TileType.City,   "Xanh ngọc",  4_000, 1_000, 2_000, [800, 1_000, 1_200, 1_400]),
        new(24, "Pleiku",         TileType.City,   "Xanh ngọc",  3_000, 1_000, 1_500, [600, 800, 900, 1_100]),
        new(25, "THĂM TÙ",        TileType.Visit),

        // Cạnh phải: Ô 26 -> Ô 32
        new(26, "Hòa Bình",       TileType.City,   "Hồng đậm",   3_000, 1_000, 1_500, [600, 800, 900, 1_100]),
        new(27, "Cần Thơ",        TileType.City,   "Hồng đậm",   7_000, 1_000, 3_500, [1_400, 1_800, 2_100, 2_500]),
        new(28, "Nghệ An",        TileType.City,   "Hồng đậm",   6_000, 1_000, 3_000, [1_200, 1_500, 1_800, 2_100]),
        new(29, "KHÍ VẬN",        TileType.Chest),
        new(30, "Cà Mau",         TileType.City,   "Nâu",        3_000, 1_000, 1_500, [600, 800, 900, 1_100]),
        new(31, "Hồ Chí Minh",    TileType.City,   "Nâu",       10_000, 1_000, 5_000, [2_000, 2_500, 3_000, 3_500]),
        new(32, "THUẾ",           TileType.Tax)
    ];

    public static TileDefinition GetTile(int tileId)
    {
        if (tileId < 1 || tileId > TotalTiles)
            throw new ArgumentOutOfRangeException(nameof(tileId), $"Ô phải nằm trong khoảng 1..{TotalTiles}.");
        return Tiles[tileId - 1];
    }

    public static IReadOnlyList<TileDefinition> GetGroupTiles(string group) =>
        Tiles.Where(t => t.Type == TileType.City && t.Group == group).ToList();

    public static int AdvancePosition(int currentPosition, int steps, out bool passedStart)
    {
        var zeroBased = currentPosition - 1 + steps;
        passedStart = zeroBased >= TotalTiles;
        var wrapped = ((zeroBased % TotalTiles) + TotalTiles) % TotalTiles;
        return wrapped + 1;
    }
}
