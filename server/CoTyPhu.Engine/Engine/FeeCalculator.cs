using CoTyPhu.Engine.Board;
using CoTyPhu.Engine.Models;

namespace CoTyPhu.Engine.Engine;

public static class FeeCalculator
{
    /// <summary>
    /// Tính phí tham quan (Triệu) khi đi vào ô đã có chủ.
    /// </summary>
    public static int CalculateFee(GameRoomState state, TileDefinition tile, OwnershipState ownership)
    {
        if (ownership.Mortgaged)
            return 0;

        if (tile.FeesMillion is null || tile.FeesMillion.Length == 0)
            return 0;

        if (tile.Type == TileType.City)
        {
            var floorIdx = Math.Clamp(ownership.Floors, 1, BoardConfig.MaxFloors) - 1;
            return tile.FeesMillion[floorIdx];
        }

        if (tile.Type == TileType.Resort)
        {
            var resortCount = state.Ownerships.Values.Count(o =>
                o.OwnerId == ownership.OwnerId &&
                !o.Mortgaged &&
                BoardConfig.GetTile(o.TileId).Type == TileType.Resort);

            if (resortCount <= 0) return 0;
            var idx = Math.Clamp(resortCount, 1, tile.FeesMillion.Length) - 1;
            return tile.FeesMillion[idx];
        }

        return 0;
    }

    /// <summary>
    /// Tính tổng tài sản (Triệu) để xếp hạng khi hết giờ.
    /// </summary>
    public static int CalculateNetWorth(GameRoomState state, PlayerState player)
    {
        var total = player.MoneyMillion;

        foreach (var own in state.Ownerships.Values.Where(o => o.OwnerId == player.Id))
        {
            var tile = BoardConfig.GetTile(own.TileId);
            total += own.Mortgaged ? tile.MortgageValueMillion : tile.BuyPriceMillion;
            if (tile.Type == TileType.City && own.Floors > 1)
            {
                total += (own.Floors - 1) * BoardConfig.UpgradeFloorPriceMillion;
            }
        }

        return total;
    }

    public static bool OwnsFullColorGroup(GameRoomState state, string playerId, string? group)
    {
        if (string.IsNullOrWhiteSpace(group)) return false;
        var groupTiles = BoardConfig.GetGroupTiles(group);
        return groupTiles.All(t =>
            state.Ownerships.TryGetValue(t.Id, out var own) &&
            own.OwnerId == playerId &&
            !own.Mortgaged);
    }

    public static string FormatMoney(int million)
    {
        if (million == 0) return "0 đ";
        if (Math.Abs(million) < 1_000) return $"{million} Triệu";
        var ty = million / 1_000.0;
        return ty % 1 == 0 ? $"{(int)ty} Tỷ" : $"{ty:0.#} Tỷ";
    }
}
