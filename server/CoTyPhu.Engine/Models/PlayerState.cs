namespace CoTyPhu.Engine.Models;

public sealed class PlayerState
{
    public required string Id { get; init; }
    public required string Name { get; set; }
    public string Avatar { get; set; } = "default";
    public string Token { get; set; } = "vespa";
    public string Color { get; set; } = "#E74C3C";
    public bool IsReady { get; set; }
    public bool IsConnected { get; set; } = true;

    /// <summary>Số dư tính bằng TRIỆU (ví dụ 10 Tỷ = 10_000).</summary>
    public int MoneyMillion { get; set; }

    /// <summary>Vị trí hiện tại trên bàn cờ: 1..32.</summary>
    public int Position { get; set; } = 1;

    public bool InJail { get; set; }
    /// <summary>Số lượt còn bị giữ trong tù (Ô 09 giữ tối đa 2 lượt).</summary>
    public int JailTurnsLeft { get; set; }
    public int JailFreeCards { get; set; }
    public int FeeShields { get; set; }
    public bool SkipNextTurn { get; set; }
    public bool IsBankrupt { get; set; }
}
