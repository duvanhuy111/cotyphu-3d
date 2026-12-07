namespace CoTyPhu.Engine.Models;

public sealed class OwnershipState
{
    public required int TileId { get; init; }
    public required string OwnerId { get; set; }

    /// <summary>Số tầng hiện có cho ô địa danh: 1..4 (khu nghỉ dưỡng luôn là 1).</summary>
    public int Floors { get; set; } = 1;

    public bool Mortgaged { get; set; }
}
