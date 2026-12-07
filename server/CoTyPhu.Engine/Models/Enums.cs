namespace CoTyPhu.Engine.Models;

public enum TileType
{
    Start,   // Ô 01: XUẤT PHÁT
    City,    // 20 ô địa danh (xây 1..4 tầng)
    Resort,  // 3 ô khu nghỉ dưỡng (Sầm Sơn, Vũng Tàu, Phú Quốc)
    Chance,  // Ô 03, 21: CƠ HỘI
    Chest,   // Ô 13, 29: KHÍ VẬN
    Tax,     // Ô 32: THUẾ
    Jail,    // Ô 09: VÀO TÙ (giữ 2 lượt)
    Bus,     // Ô 17: BẾN XE (đi tới ô bất kỳ)
    Visit    // Ô 25: THĂM TÙ
}

public enum TurnPhase
{
    Lobby,
    /// <summary>Đầu ván: mọi người tung xúc xắc, ai cao nhất đi trước.</summary>
    OrderRoll,
    WaitRoll,
    Moving,
    ResolveTile,
    WaitBuy,
    WaitUpgrade,
    WaitBus,
    WaitCardPick,
    PayDebt,
    PostAction,
    GameOver
}

public enum JailMethod
{
    Pay,
    Card,
    Roll
}

public enum UpgradeRuleMode
{
    StandardVietnamBoard, // Xây thêm 1 tầng khi ghé lại ô của mình
    ColorGroupMonopoly    // Phải đủ bộ màu mới được xây lên tầng 2–4
}

public enum CardDeckType
{
    Chance,
    Chest,
    Troll
}

public enum CardEffectType
{
    MoveToTile,
    MoveRelative,
    GoToJail,
    GainMoney,
    PayMoney,
    CollectFromEachPlayer,
    PayEachPlayer,
    PayPerFloor,
    PayPerCity,
    GetOutOfJailFree,
    // Troll cards
    SwapPositionWithRandom,
    FreezeNextPlayer,
    StealFromRichest,
    GrantFeeShield,
    StormReduceOpponentFloors,
    FreeBusTravel
}
