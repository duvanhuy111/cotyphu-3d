using CoTyPhu.Engine.Board;
using CoTyPhu.Engine.Engine;
using CoTyPhu.Engine.Models;
using Xunit;

namespace CoTyPhu.Engine.Tests;

public sealed class GameEngineRulesTests
{
    private static (GameRoomState State, GameEngine Engine) CreateStartedGame(int playerCount = 2, HouseRules? rules = null)
    {
        var state = new GameRoomState
        {
            RoomCode = "1234",
            HostPlayerId = "p1",
            Rules = rules ?? new HouseRules()
        };

        for (var i = 1; i <= playerCount; i++)
        {
            state.Players.Add(new PlayerState
            {
                Id = $"p{i}",
                Name = $"Người chơi {i}",
                IsReady = true
            });
        }

        var engine = new GameEngine(new Random(42));
        var res = engine.StartGame(state);
        Assert.True(res.Success);
        return (state, engine);
    }

    private static (GameRoomState State, GameEngine Engine) CreateOrderRollGame(int playerCount)
    {
        var state = new GameRoomState { RoomCode = "1234", HostPlayerId = "p1" };
        for (var i = 1; i <= playerCount; i++)
            state.Players.Add(new PlayerState { Id = $"p{i}", Name = $"Người chơi {i}", IsReady = true });
        var engine = new GameEngine(new Random(7));
        Assert.True(engine.StartGame(state, rollForOrder: true).Success);
        Assert.Equal(TurnPhase.OrderRoll, state.Phase);
        return (state, engine);
    }

    [Fact]
    public void OrderRoll_HighestTotalGoesFirst()
    {
        var (state, engine) = CreateOrderRollGame(3);
        Assert.False(engine.RollDice(state, "p1").Success); // chưa được đổ đi
        Assert.True(engine.RollForOrder(state, "p1", (1, 2)).Success);
        Assert.False(engine.RollForOrder(state, "p1", (6, 6)).Success); // không tung 2 lần
        Assert.True(engine.RollForOrder(state, "p2", (6, 5)).Success);
        Assert.Equal(TurnPhase.OrderRoll, state.Phase); // còn p3 chưa tung
        var res = engine.RollForOrder(state, "p3", (3, 3));
        Assert.True(res.Success);
        Assert.Equal(TurnPhase.WaitRoll, state.Phase);
        Assert.Equal("p2", state.CurrentPlayer.Id);
        Assert.Contains(res.Events, e => e.Type == "FirstPlayerDecided");
    }

    [Fact]
    public void OrderRoll_TieIsRerolledUntilOneWinner()
    {
        var (state, engine) = CreateOrderRollGame(3);
        engine.RollForOrder(state, "p1", (6, 6));
        engine.RollForOrder(state, "p2", (1, 1));
        var res = engine.RollForOrder(state, "p3", (6, 6));
        Assert.Equal(TurnPhase.WaitRoll, state.Phase);
        Assert.Contains(res.Events, e => e.Type == "OrderTie");
        Assert.Contains(state.CurrentPlayer.Id, new[] { "p1", "p3" }); // p2 thấp hơn hẳn, không được tung lại
    }

    [Fact]
    public void StartGame_ShouldGive10TyAtTile1()
    {
        var (state, _) = CreateStartedGame(4);
        Assert.Equal(TurnPhase.WaitRoll, state.Phase);
        Assert.All(state.Players, p =>
        {
            Assert.Equal(10_000, p.MoneyMillion);
            Assert.Equal(1, p.Position);
        });
    }

    [Fact]
    public void BuyCity_And_PayFee_And_UpgradeFloors_ShouldFollowVietnamBoard()
    {
        var (state, engine) = CreateStartedGame(2);

        // P1 tung 1+1=2? Không, dùng 1+2=3 -> Ô 04 (Đà Nẵng, giá 7 Tỷ, phí tầng 1 = 1.4 Tỷ)
        var roll1 = engine.RollDice(state, "p1", (1, 2));
        Assert.True(roll1.Success);
        Assert.Equal(4, state.Players[0].Position);
        Assert.Equal(TurnPhase.WaitBuy, state.Phase);

        // P1 mua Đà Nẵng (7 Tỷ) -> còn 3 Tỷ, tầng 1
        var buy = engine.BuyProperty(state, "p1");
        Assert.True(buy.Success);
        Assert.Equal(3_000, state.Players[0].MoneyMillion);
        Assert.Equal(1, state.Ownerships[4].Floors);

        engine.EndTurn(state, "p1");

        // P2 tung 1+2=3 -> đi vào Ô 04 Đà Nẵng -> trả 1.4 Tỷ cho P1
        var roll2 = engine.RollDice(state, "p2", (1, 2));
        Assert.True(roll2.Success);
        Assert.Equal(8_600, state.Players[1].MoneyMillion);
        Assert.Equal(4_400, state.Players[0].MoneyMillion);

        engine.EndTurn(state, "p2");

        // Đặt P1 về Ô 02 rồi tung 1+1? Không, tung (1,1) vào lại Ô 04 để test nâng tầng 2
        state.Players[0].Position = 2;
        engine.RollDice(state, "p1", (1, 1));
        Assert.Equal(TurnPhase.WaitUpgrade, state.Phase);

        var upg = engine.UpgradeFloor(state, "p1", 4);
        Assert.True(upg.Success);
        Assert.Equal(2, state.Ownerships[4].Floors);
        Assert.Equal(3_400, state.Players[0].MoneyMillion); // 4.4 Tỷ - 1 Tỷ

        // Kiểm tra phí tầng 2 của Đà Nẵng = 1.8 Tỷ
        var fee = FeeCalculator.CalculateFee(state, BoardConfig.GetTile(4), state.Ownerships[4]);
        Assert.Equal(1_800, fee);
    }

    [Fact]
    public void Resorts_ShouldScaleFees_500Tr_1Ty_2Ty()
    {
        var (state, _) = CreateStartedGame(2);

        state.Ownerships[5] = new OwnershipState { TileId = 5, OwnerId = "p1" };
        Assert.Equal(500, FeeCalculator.CalculateFee(state, BoardConfig.GetTile(5), state.Ownerships[5]));

        state.Ownerships[16] = new OwnershipState { TileId = 16, OwnerId = "p1" };
        Assert.Equal(1_000, FeeCalculator.CalculateFee(state, BoardConfig.GetTile(5), state.Ownerships[5]));

        state.Ownerships[19] = new OwnershipState { TileId = 19, OwnerId = "p1" };
        Assert.Equal(2_000, FeeCalculator.CalculateFee(state, BoardConfig.GetTile(19), state.Ownerships[19]));
    }

    [Fact]
    public void Jail_Tile09_ShouldHold2Turns_AndAllowBail1Ty()
    {
        var (state, engine) = CreateStartedGame(2);

        // P1 tung 4+4=8 từ Ô 01 -> Ô 09 (VÀO TÙ)
        engine.RollDice(state, "p1", (4, 4));
        Assert.Equal(9, state.Players[0].Position);
        Assert.True(state.Players[0].InJail);
        Assert.Equal(2, state.Players[0].JailTurnsLeft);
        Assert.False(state.CanRollAgain); // Vào tù không được tung tiếp dù đổ đôi

        engine.EndTurn(state, "p1");
        engine.RollDice(state, "p2", (1, 2)); // Ô 04 Đà Nẵng
        engine.SkipBuy(state, "p2");
        engine.EndTurn(state, "p2");

        // Lượt P1: trả 1 Tỷ ra tù
        var bail = engine.ResolveJail(state, "p1", JailMethod.Pay);
        Assert.True(bail.Success);
        Assert.False(state.Players[0].InJail);
        Assert.Equal(9_000, state.Players[0].MoneyMillion);
    }

    [Fact]
    public void ThreeConsecutiveDoubles_ShouldSendToJail()
    {
        var (state, engine) = CreateStartedGame(2);

        // Đôi 1: Ô 01 -> Ô 03? 1+1=2 -> Ô 03 (Cơ Hội), tránh thẻ bằng cách đặt ô an toàn
        state.Players[0].Position = 23; // Sapa -> +2 = Ô 25 (THĂM TÙ)
        engine.RollDice(state, "p1", (1, 1));
        Assert.Equal(1, state.DoublesCount);
        engine.EndTurn(state, "p1");

        // Đôi 2: Ô 25 -> +4 = Ô 29? dùng +6 = Ô 31 (HCM)
        engine.RollDice(state, "p1", (3, 3));
        Assert.Equal(2, state.DoublesCount);
        engine.SkipBuy(state, "p1");
        engine.EndTurn(state, "p1");

        // Đôi 3 -> thẳng vào tù Ô 09
        engine.RollDice(state, "p1", (2, 2));
        Assert.True(state.Players[0].InJail);
        Assert.Equal(9, state.Players[0].Position);
    }

    [Fact]
    public void BusTile17_ShouldAllowTravelToAnyTile_AndGrantPassStartReward()
    {
        var (state, engine) = CreateStartedGame(2);
        state.Players[0].Position = 12;

        // Tung 2+3=5 -> Ô 17 (BẾN XE)
        engine.RollDice(state, "p1", (2, 3));
        Assert.Equal(TurnPhase.WaitBus, state.Phase);

        // Chọn bay tới Ô 08 (Thủ Đô Hà Nội) -> đi qua XUẤT PHÁT (+2 Tỷ)
        var bus = engine.BusTravel(state, "p1", 8);
        Assert.True(bus.Success);
        Assert.Equal(8, state.Players[0].Position);
        Assert.Equal(12_000, state.Players[0].MoneyMillion); // 10 Tỷ + 2 Tỷ
        Assert.Equal(TurnPhase.WaitBuy, state.Phase);
    }

    [Fact]
    public void TaxTile32_ShouldDeduct1Ty()
    {
        var (state, engine) = CreateStartedGame(2);
        state.Players[0].Position = 30;

        engine.RollDice(state, "p1", (1, 1)); // -> Ô 32 (THUẾ)
        Assert.Equal(32, state.Players[0].Position);
        Assert.Equal(9_000, state.Players[0].MoneyMillion);
    }

    [Fact]
    public void InsufficientFunds_ShouldEmitBankruptcyWarning_FromAnotherPlayer()
    {
        var (state, engine) = CreateStartedGame(3);
        state.Ownerships[8] = new OwnershipState { TileId = 8, OwnerId = "p2", Floors = 4 };
        state.Players[0].MoneyMillion = 1_000;
        state.Players[0].Position = 5;
        foreach (var p in state.Players) p.IsConnected = true;

        var res = engine.RollDice(state, "p1", (1, 2)); // -> Hà Nội, thiếu tiền
        Assert.Equal(TurnPhase.PayDebt, state.Phase);
        var warn = Assert.Single(res.Events, e => e.Type == "BankruptcyWarning");
        Assert.Equal("p1", warn.Data!["debtorId"]);
        Assert.Contains((string)warn.Data["shouterId"]!, new[] { "p2", "p3" }); // không phải người sắp phá sản
    }

    [Fact]
    public void Cards_ChanceAndChest_AreMixedLuckyAndUnlucky()
    {
        // Cả Cơ Hội lẫn Khí Vận đều có hên lẫn xui (không phải toàn hên)
        foreach (var deck in new[] { CardDecks.ChanceCards, CardDecks.ChestCards })
        {
            Assert.Equal(16, deck.Count);
            var unlucky = deck.Where(c => !c.IsLucky).Select(c => c.Id).ToList();
            Assert.InRange(unlucky.Count, 4, 8);
            Assert.InRange(deck.Count(c => c.IsLucky), 8, 12);
        }
        Assert.False(CardDecks.ChanceCards.Single(c => c.Id == "CH11").IsLucky); // vào tù
        Assert.False(CardDecks.ChanceCards.Single(c => c.Id == "CH10").IsLucky); // lùi 3 ô
        Assert.True(CardDecks.ChanceCards.Single(c => c.Id == "CH07").IsLucky);  // nhận cổ tức
        Assert.False(CardDecks.ChestCards.Single(c => c.Id == "KV11").IsLucky);  // sửa xe nộp 1 tỷ
        Assert.True(CardDecks.ChestCards.Single(c => c.Id == "KV10").IsLucky);   // trúng xổ số
    }

    [Fact]
    public void Debt_Mortgage_And_Bankruptcy_ShouldEndGameCorrectly()
    {
        var (state, engine) = CreateStartedGame(2);
        // P2 sở hữu Hà Nội tầng 4 (phí 3.5 Tỷ)
        state.Ownerships[8] = new OwnershipState { TileId = 8, OwnerId = "p2", Floors = 4 };
        // P1 chỉ còn 1 Tỷ và đang sở hữu Đà Lạt (Ô 07, cầm cố được 2.5 Tỷ)
        state.Players[0].MoneyMillion = 1_000;
        state.Ownerships[7] = new OwnershipState { TileId = 7, OwnerId = "p1", Floors = 1 };
        state.Players[0].Position = 5;

        // P1 tung 1+2=3 -> Ô 08 (Hà Nội) -> thiếu tiền (cần 3.5 Tỷ, có 1 Tỷ)
        engine.RollDice(state, "p1", (1, 2));
        Assert.Equal(TurnPhase.PayDebt, state.Phase);
        Assert.NotNull(state.PendingDebt);

        // P1 cầm cố Đà Lạt (+2.5 Tỷ -> đủ 3.5 Tỷ) rồi trả nợ
        Assert.True(engine.Mortgage(state, "p1", 7).Success);
        Assert.Equal(3_500, state.Players[0].MoneyMillion);
        Assert.True(engine.PayPendingDebt(state, "p1").Success);
        Assert.Equal(0, state.Players[0].MoneyMillion);
        Assert.Equal(13_500, state.Players[1].MoneyMillion);
        Assert.Equal(TurnPhase.PostAction, state.Phase);

        // Nếu P1 tuyên bố phá sản -> P2 thắng GameOver
        var bk = engine.DeclareBankruptcy(state, "p1");
        Assert.True(bk.Success);
        Assert.Equal(TurnPhase.GameOver, state.Phase);
        Assert.Equal("p2", state.WinnerPlayerId);
    }

    [Fact]
    public void Trade_ShouldSwapTilesAndMoneyAtomically()
    {
        var (state, engine) = CreateStartedGame(2);
        state.Ownerships[2] = new OwnershipState { TileId = 2, OwnerId = "p1" };
        state.Ownerships[6] = new OwnershipState { TileId = 6, OwnerId = "p2" };
        state.Phase = TurnPhase.PostAction;

        var offer = new TradeOffer
        {
            Id = "tr1",
            FromPlayerId = "p1",
            ToPlayerId = "p2",
            OfferTileIds = [2],
            OfferMoneyMillion = 1_000,
            RequestTileIds = [6]
        };

        Assert.True(engine.ProposeTrade(state, offer).Success);
        Assert.True(engine.RespondTrade(state, "p2", "tr1", accept: true).Success);

        Assert.Equal("p2", state.Ownerships[2].OwnerId);
        Assert.Equal("p1", state.Ownerships[6].OwnerId);
        Assert.Equal(9_000, state.Players[0].MoneyMillion);
        Assert.Equal(11_000, state.Players[1].MoneyMillion);
    }

    [Fact]
    public void ChanceTile03_ShouldEnterWaitCardPick_AndResolvePickedCard()
    {
        var (state, engine) = CreateStartedGame(2);

        // P1 từ Ô 01 tung 1+1=2 -> Ô 03 (CƠ HỘI)
        var roll = engine.RollDice(state, "p1", (1, 1));
        Assert.True(roll.Success);
        Assert.Equal(3, state.Players[0].Position);
        Assert.Equal(TurnPhase.WaitCardPick, state.Phase);
        Assert.NotNull(state.PendingCardPick);
        Assert.Equal(CardDeckType.Chance, state.PendingCardPick!.Deck);
        Assert.Equal(16, state.PendingCardPick.CardCount);

        // Chọn lá bài số 5
        var pick = engine.PickCard(state, "p1", 5);
        Assert.True(pick.Success);
        Assert.Null(state.PendingCardPick);
        Assert.Contains(pick.Events, e => e.Type == "CardDrawn");
    }
}
