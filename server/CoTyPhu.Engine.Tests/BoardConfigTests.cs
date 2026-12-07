using CoTyPhu.Engine.Board;
using CoTyPhu.Engine.Models;
using Xunit;

namespace CoTyPhu.Engine.Tests;

public sealed class BoardConfigTests
{
    [Fact]
    public void Board_ShouldHaveExact32Tiles_MatchingRealVietnamBoard()
    {
        Assert.Equal(32, BoardConfig.Tiles.Count);
        Assert.Equal(20, BoardConfig.Tiles.Count(t => t.Type == TileType.City));
        Assert.Equal(3, BoardConfig.Tiles.Count(t => t.Type == TileType.Resort));
        Assert.Equal(2, BoardConfig.Tiles.Count(t => t.Type == TileType.Chance));
        Assert.Equal(2, BoardConfig.Tiles.Count(t => t.Type == TileType.Chest));
        Assert.Equal(1, BoardConfig.Tiles.Count(t => t.Type == TileType.Tax));

        Assert.Equal(TileType.Start, BoardConfig.GetTile(1).Type);
        Assert.Equal(TileType.Jail, BoardConfig.GetTile(9).Type);
        Assert.Equal(TileType.Bus, BoardConfig.GetTile(17).Type);
        Assert.Equal(TileType.Visit, BoardConfig.GetTile(25).Type);
        Assert.Equal(TileType.Tax, BoardConfig.GetTile(32).Type);
    }

    [Fact]
    public void KeyCities_ShouldMatchExactPricesAndFees()
    {
        var hanoi = BoardConfig.GetTile(8);
        Assert.Equal("Thủ Đô Hà Nội", hanoi.Name);
        Assert.Equal(10_000, hanoi.BuyPriceMillion);
        Assert.Equal(5_000, hanoi.MortgageValueMillion);
        Assert.Equal([2_000, 2_500, 3_000, 3_500], hanoi.FeesMillion);

        var hcm = BoardConfig.GetTile(31);
        Assert.Equal("Hồ Chí Minh", hcm.Name);
        Assert.Equal(10_000, hcm.BuyPriceMillion);
        Assert.Equal([2_000, 2_500, 3_000, 3_500], hcm.FeesMillion);

        var samSon = BoardConfig.GetTile(5);
        Assert.Equal("Sầm Sơn", samSon.Name);
        Assert.Equal(2_000, samSon.BuyPriceMillion);
        Assert.Equal([500, 1_000, 2_000], samSon.FeesMillion);
    }
}
