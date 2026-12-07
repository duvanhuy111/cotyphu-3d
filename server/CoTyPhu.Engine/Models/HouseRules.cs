namespace CoTyPhu.Engine.Models;

public sealed record HouseRules
{
    /// <summary>Tiền khởi đầu tại ô Xuất phát (mặc định 10 Tỷ = 10_000 Triệu).</summary>
    public int StartingMoneyMillion { get; init; } = 10_000;

    /// <summary>Tiền thưởng đi qua ô Xuất phát (mặc định 2 Tỷ = 2_000 Triệu).</summary>
    public int PassStartRewardMillion { get; init; } = 2_000;

    /// <summary>Dừng đúng ô Xuất phát nhận gấp đôi (4 Tỷ).</summary>
    public bool DoubleOnExactStart { get; init; } = false;

    /// <summary>Kiểu luật xây thêm tầng (tầng 2–4).</summary>
    public UpgradeRuleMode UpgradeMode { get; init; } = UpgradeRuleMode.StandardVietnamBoard;

    /// <summary>Trộn thêm bộ 8 thẻ Troll vào Cơ Hội / Khí Vận.</summary>
    public bool EnableTrollCards { get; init; } = false;

    /// <summary>Giới hạn thời gian ván (phút). 0 = không giới hạn.</summary>
    public int TimeLimitMinutes { get; init; } = 0;

    /// <summary>Thời gian mỗi lượt (giây).</summary>
    public int TurnTimeoutSeconds { get; init; } = 45;
}
