using CoTyPhu.Engine.Models;

namespace CoTyPhu.Engine.Board;

public static class CardDecks
{
    public static readonly IReadOnlyList<CardDefinition> ChanceCards =
    [
        new("CH01", CardDeckType.Chance, "Tiến tới Xuất Phát",   "Tiến thẳng tới ô XUẤT PHÁT (nhận 2 Tỷ).",                       CardEffectType.MoveToTile, TargetTileId: 1),
        new("CH02", CardDeckType.Chance, "Du lịch Hà Nội",       "Du lịch Thủ Đô Hà Nội. Đi qua XUẤT PHÁT nhận 2 Tỷ.",             CardEffectType.MoveToTile, TargetTileId: 8),
        new("CH03", CardDeckType.Chance, "Công tác TP.HCM",      "Vào TP. Hồ Chí Minh công tác. Đi qua XUẤT PHÁT nhận 2 Tỷ.",      CardEffectType.MoveToTile, TargetTileId: 31),
        new("CH04", CardDeckType.Chance, "Ghé thăm Đà Nẵng",     "Ghé thăm Đà Nẵng. Đi qua XUẤT PHÁT nhận 2 Tỷ.",                  CardEffectType.MoveToTile, TargetTileId: 4),
        new("CH05", CardDeckType.Chance, "Nghỉ dưỡng Phú Quốc",  "Đi nghỉ dưỡng tại Phú Quốc. Đi qua XUẤT PHÁT nhận 2 Tỷ.",        CardEffectType.MoveToTile, TargetTileId: 19),
        new("CH06", CardDeckType.Chance, "Tới Bến Xe",           "Tới ô BẾN XE để chọn điểm đến tiếp theo.",                       CardEffectType.MoveToTile, TargetTileId: 17),
        new("CH07", CardDeckType.Chance, "Cổ tức tăng trần",     "Chứng khoán tăng trần: nhận cổ tức 1.5 Tỷ.",                     CardEffectType.GainMoney, AmountMillion: 1_500),
        new("CH08", CardDeckType.Chance, "Khởi nghiệp thắng lớn","Trúng thưởng dự án khởi nghiệp: nhận 1 Tỷ.",                       CardEffectType.GainMoney, AmountMillion: 1_000),
        new("CH09", CardDeckType.Chance, "Ra tù miễn phí",       "Thẻ Ra tù miễn phí (giữ lại dùng sau hoặc trao đổi).",           CardEffectType.GetOutOfJailFree),
        new("CH10", CardDeckType.Chance, "Đi nhầm đường",        "Lùi lại 3 ô.",                                                     CardEffectType.MoveRelative, RelativeSteps: -3),
        new("CH11", CardDeckType.Chance, "Vào tù ngay",          "Đi thẳng vào tù (Ô 09), không đi qua XUẤT PHÁT.",                  CardEffectType.GoToJail),
        new("CH12", CardDeckType.Chance, "Bảo trì công trình",   "Trả 300 Triệu cho mỗi tầng nhà bạn đang sở hữu.",                  CardEffectType.PayPerFloor, AmountMillion: 300),
        new("CH13", CardDeckType.Chance, "Vi phạm giao thông",   "Nộp phạt 500 Triệu.",                                              CardEffectType.PayMoney, AmountMillion: 500),
        new("CH14", CardDeckType.Chance, "Săn mây Sapa",         "Ghé thăm Sapa săn mây. Đi qua XUẤT PHÁT nhận 2 Tỷ.",             CardEffectType.MoveToTile, TargetTileId: 23),
        new("CH15", CardDeckType.Chance, "Khao cả nhóm",         "Khao cả nhóm ăn mừng: trả mỗi người chơi 500 Triệu.",              CardEffectType.PayEachPlayer, AmountMillion: 500),
        new("CH16", CardDeckType.Chance, "Đầu tư đáo hạn",       "Khoản đầu tư đáo hạn: nhận 2 Tỷ.",                                 CardEffectType.GainMoney, AmountMillion: 2_000),
    ];

    public static readonly IReadOnlyList<CardDefinition> ChestCards =
    [
        new("KV01", CardDeckType.Chest, "Tiến tới Xuất Phát",    "Tiến tới ô XUẤT PHÁT (nhận 2 Tỷ).",                                CardEffectType.MoveToTile, TargetTileId: 1),
        new("KV02", CardDeckType.Chest, "Hoàn tiền ngân hàng",   "Ngân hàng VIJAGO hoàn tiền nhầm: nhận 2 Tỷ.",                      CardEffectType.GainMoney, AmountMillion: 2_000),
        new("KV03", CardDeckType.Chest, "Bảo hiểm y tế",         "Đóng phí bảo hiểm y tế: nộp 500 Triệu.",                           CardEffectType.PayMoney, AmountMillion: 500),
        new("KV04", CardDeckType.Chest, "Bán đất sinh lời",      "Bán đất sinh lời: nhận 1 Tỷ.",                                     CardEffectType.GainMoney, AmountMillion: 1_000),
        new("KV05", CardDeckType.Chest, "Ra tù miễn phí",        "Thẻ Ra tù miễn phí.",                                              CardEffectType.GetOutOfJailFree),
        new("KV06", CardDeckType.Chest, "Vào tù ngay",           "Vào tù ngay (Ô 09), không qua XUẤT PHÁT.",                         CardEffectType.GoToJail),
        new("KV07", CardDeckType.Chest, "Thưởng cuối năm",       "Thưởng cuối năm: nhận 1.5 Tỷ.",                                    CardEffectType.GainMoney, AmountMillion: 1_500),
        new("KV08", CardDeckType.Chest, "Hoàn thuế thu nhập",    "Hoàn thuế thu nhập: nhận 500 Triệu.",                              CardEffectType.GainMoney, AmountMillion: 500),
        new("KV09", CardDeckType.Chest, "Sinh nhật của bạn",     "Hôm nay sinh nhật bạn: mỗi người chơi mừng bạn 500 Triệu.",        CardEffectType.CollectFromEachPlayer, AmountMillion: 500),
        new("KV10", CardDeckType.Chest, "Trúng xổ số",           "Trúng giải xổ số kiến thiết: nhận 2 Tỷ.",                          CardEffectType.GainMoney, AmountMillion: 2_000),
        new("KV11", CardDeckType.Chest, "Sửa xe đột xuất",       "Chi phí sửa xe: nộp 1 Tỷ.",                                        CardEffectType.PayMoney, AmountMillion: 1_000),
        new("KV12", CardDeckType.Chest, "Quỹ từ thiện",          "Đóng quỹ từ thiện cộng đồng: nộp 500 Triệu.",                      CardEffectType.PayMoney, AmountMillion: 500),
        new("KV13", CardDeckType.Chest, "Hoa hồng môi giới",     "Nhận tiền hoa hồng môi giới: nhận 800 Triệu.",                     CardEffectType.GainMoney, AmountMillion: 800),
        new("KV14", CardDeckType.Chest, "Nâng cấp hạ tầng",      "Trả 400 Triệu cho mỗi địa danh bạn sở hữu.",                       CardEffectType.PayPerCity, AmountMillion: 400),
        new("KV15", CardDeckType.Chest, "Giải du lịch VN",       "Đạt giải cuộc thi du lịch Việt Nam: nhận 600 Triệu.",              CardEffectType.GainMoney, AmountMillion: 600),
        new("KV16", CardDeckType.Chest, "Nhận thừa kế",          "Được thừa kế tài sản: nhận 1.5 Tỷ.",                               CardEffectType.GainMoney, AmountMillion: 1_500),
    ];

    public static readonly IReadOnlyList<CardDefinition> TrollCards =
    [
        new("TR01", CardDeckType.Troll, "Đổi chỗ",               "Đổi vị trí quân cờ với 1 người bất kỳ.",                           CardEffectType.SwapPositionWithRandom),
        new("TR02", CardDeckType.Troll, "Lì xì đầu năm",         "Mọi người lì xì cho bạn 500 Triệu.",                               CardEffectType.CollectFromEachPlayer, AmountMillion: 500),
        new("TR03", CardDeckType.Troll, "Đóng băng",             "Người chơi kế tiếp bị đóng băng, mất 1 lượt.",                     CardEffectType.FreezeNextPlayer),
        new("TR04", CardDeckType.Troll, "Cướp cạn",              "Lấy 1 Tỷ từ người đang nhiều tiền mặt nhất.",                      CardEffectType.StealFromRichest, AmountMillion: 1_000),
        new("TR05", CardDeckType.Troll, "Bao cả hội đi nhậu",    "Bạn trả mỗi người 500 Triệu.",                                     CardEffectType.PayEachPlayer, AmountMillion: 500),
        new("TR06", CardDeckType.Troll, "Khiên miễn phí",        "Miễn trả phí tham quan 1 lần (giữ lại dùng sau).",                 CardEffectType.GrantFeeShield),
        new("TR07", CardDeckType.Troll, "Bão đổ bộ",             "Mỗi đối thủ bị giảm 1 tầng ở ô cao tầng nhất (tối thiểu 1 tầng).", CardEffectType.StormReduceOpponentFloors),
        new("TR08", CardDeckType.Troll, "Vé máy bay VIP",        "Bay ngay tới ô bất kỳ bạn muốn trên bàn cờ.",                      CardEffectType.FreeBusTravel),
    ];

    public static void PopulateShuffledDecks(GameRoomState state, Random rng)
    {
        state.ChanceDeck.Clear();
        state.ChestDeck.Clear();

        var chance = ChanceCards.ToList();
        var chest = ChestCards.ToList();

        if (state.Rules.EnableTrollCards)
        {
            for (var i = 0; i < TrollCards.Count; i++)
            {
                if (i % 2 == 0) chance.Add(TrollCards[i]);
                else chest.Add(TrollCards[i]);
            }
        }

        Shuffle(chance, rng);
        Shuffle(chest, rng);

        foreach (var c in chance) state.ChanceDeck.Enqueue(c);
        foreach (var c in chest) state.ChestDeck.Enqueue(c);
    }

    private static void Shuffle<T>(List<T> list, Random rng)
    {
        for (var i = list.Count - 1; i > 0; i--)
        {
            var j = rng.Next(i + 1);
            (list[i], list[j]) = (list[j], list[i]);
        }
    }
}
