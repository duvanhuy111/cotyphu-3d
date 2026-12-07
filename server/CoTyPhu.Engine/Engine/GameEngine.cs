using CoTyPhu.Engine.Board;
using CoTyPhu.Engine.Events;
using CoTyPhu.Engine.Models;

namespace CoTyPhu.Engine.Engine;

public sealed class GameEngine
{
    private readonly Random _rng;

    public GameEngine(Random? rng = null)
    {
        _rng = rng ?? Random.Shared;
    }

    /// <param name="rollForOrder">
    /// true: mở đầu bằng bước mọi người tung xúc xắc, ai cao điểm nhất đi trước (dùng khi chơi thật).
    /// false: người ở ghế đầu đi trước (dùng cho test).
    /// </param>
    public GameActionResult StartGame(GameRoomState state, bool rollForOrder = false)
    {
        if (state.Phase != TurnPhase.Lobby)
            return GameActionResult.Fail("Ván chơi đã bắt đầu rồi.");
        if (state.Players.Count < 2 || state.Players.Count > 4)
            return GameActionResult.Fail("Cần từ 2 đến 4 người chơi để bắt đầu.");

        state.Ownerships.Clear();
        state.PendingDebt = null;
        state.PendingCardPick = null;
        state.PendingTrade = null;
        state.WinnerPlayerId = null;
        state.DoublesCount = 0;
        state.CanRollAgain = false;
        state.LastDice = null;

        foreach (var p in state.Players)
        {
            p.MoneyMillion = state.Rules.StartingMoneyMillion;
            p.Position = BoardConfig.StartTileId;
            p.InJail = false;
            p.JailTurnsLeft = 0;
            p.JailFreeCards = 0;
            p.FeeShields = 0;
            p.SkipNextTurn = false;
            p.IsBankrupt = false;
        }

        CardDecks.PopulateShuffledDecks(state, _rng);

        state.CurrentPlayerIndex = 0;
        state.OrderDice.Clear();
        state.GameStartedAtUtc = DateTime.UtcNow;
        state.Version++;

        if (rollForOrder)
        {
            state.Phase = TurnPhase.OrderRoll;
            state.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(OrderRollTimeoutSeconds);
            return GameActionResult.Ok(new GameEvent(
                "GameStarted",
                $"Ván bắt đầu! Mỗi người nhận {FeeCalculator.FormatMoney(state.Rules.StartingMoneyMillion)}. Mọi người tung xúc xắc, ai cao điểm nhất được đi trước!",
                new() { ["orderRoll"] = true }));
        }

        state.Phase = TurnPhase.WaitRoll;
        state.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(state.Rules.TurnTimeoutSeconds);
        return GameActionResult.Ok(new GameEvent(
            "GameStarted",
            $"Ván Cờ Tỷ Phú 32 ô bắt đầu! Mỗi người nhận {FeeCalculator.FormatMoney(state.Rules.StartingMoneyMillion)}.",
            new() { ["firstPlayerId"] = state.CurrentPlayer.Id }));
    }

    /// <summary>Thời gian chờ mọi người tung xúc xắc chọn người đi trước; hết giờ máy tung thay.</summary>
    public const int OrderRollTimeoutSeconds = 15;

    /// <summary>Tung xúc xắc chọn người đi trước. Khi mọi người đã tung: ai cao nhất đi đầu (hòa thì tung lại giữa những người hòa).</summary>
    public GameActionResult RollForOrder(GameRoomState state, string playerId, (int D1, int D2)? fixedDice = null)
    {
        if (state.Phase != TurnPhase.OrderRoll)
            return GameActionResult.Fail("Không phải lúc tung xúc xắc chọn người đi trước.");
        var player = state.Players.FirstOrDefault(p => p.Id == playerId);
        if (player is null)
            return GameActionResult.Fail("Không tìm thấy người chơi.");
        if (state.OrderDice.ContainsKey(playerId))
            return GameActionResult.Fail("Bạn đã tung rồi, chờ mọi người nhé.");

        var (d1, d2) = fixedDice ?? (_rng.Next(1, 7), _rng.Next(1, 7));
        state.OrderDice[playerId] = [d1, d2];
        var events = new List<GameEvent>
        {
            new("OrderDiceRolled", $"{player.Name} tung được {d1} + {d2} = {d1 + d2}",
                new() { ["playerId"] = player.Id, ["d1"] = d1, ["d2"] = d2 })
        };

        if (state.Players.All(p => state.OrderDice.ContainsKey(p.Id)))
            DecideFirstPlayer(state, events);

        state.Version++;
        return GameActionResult.Ok(events);
    }

    private void DecideFirstPlayer(GameRoomState state, List<GameEvent> events)
    {
        // Những người đang tranh vị trí đầu: ban đầu là những người cao điểm nhất
        var contenders = state.Players.ToList();
        var totals = contenders.ToDictionary(p => p.Id, p => state.OrderDice[p.Id].Sum());
        while (true)
        {
            var best = contenders.Max(p => totals[p.Id]);
            contenders = contenders.Where(p => totals[p.Id] == best).ToList();
            if (contenders.Count == 1) break;

            // Hòa điểm cao nhất: những người hòa tự tung lại
            events.Add(new GameEvent("OrderTie",
                $"{string.Join(", ", contenders.Select(p => p.Name))} hòa {best} điểm, tung lại!",
                new() { ["playerIds"] = contenders.Select(p => p.Id).ToList() }));
            foreach (var p in contenders)
            {
                var (a, b) = (_rng.Next(1, 7), _rng.Next(1, 7));
                totals[p.Id] = a + b;
                state.OrderDice[p.Id] = [a, b];
                events.Add(new GameEvent("OrderDiceRolled", $"{p.Name} tung lại được {a} + {b} = {a + b}",
                    new() { ["playerId"] = p.Id, ["d1"] = a, ["d2"] = b, ["reroll"] = true }));
            }
        }

        var first = contenders[0];
        state.CurrentPlayerIndex = state.Players.IndexOf(first);
        state.Phase = TurnPhase.WaitRoll;
        state.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(state.Rules.TurnTimeoutSeconds);
        events.Add(new GameEvent("FirstPlayerDecided",
            $"{first.Name} cao điểm nhất ({totals[first.Id]}), được đi trước!",
            new() { ["playerId"] = first.Id, ["total"] = totals[first.Id] }));
    }

    public GameActionResult RollDice(GameRoomState state, string playerId, (int D1, int D2)? fixedDice = null)
    {
        if (state.Phase != TurnPhase.WaitRoll)
            return GameActionResult.Fail("Hiện tại không phải lúc tung xúc xắc.");
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");

        var player = state.CurrentPlayer;
        if (player.InJail)
            return GameActionResult.Fail("Bạn đang ở trong tù. Hãy chọn cách thoát tù (trả 1 Tỷ, dùng thẻ, hoặc đổ đôi).");

        var (d1, d2) = fixedDice ?? (_rng.Next(1, 7), _rng.Next(1, 7));
        var isDouble = d1 == d2;
        state.LastDice = (d1, d2);

        var events = new List<GameEvent>
        {
            new("DiceRolled", $"{player.Name} tung được {d1} + {d2} = {d1 + d2}" + (isDouble ? " (ĐÔI!)" : ""),
                new() { ["playerId"] = player.Id, ["d1"] = d1, ["d2"] = d2, ["isDouble"] = isDouble })
        };

        if (isDouble)
        {
            state.DoublesCount++;
            if (state.DoublesCount >= 3)
            {
                state.CanRollAgain = false;
                SendToJail(state, player, events);
                state.Version++;
                return GameActionResult.Ok(events);
            }
            state.CanRollAgain = true;
        }
        else
        {
            state.CanRollAgain = false;
        }

        var targetPos = BoardConfig.AdvancePosition(player.Position, d1 + d2, out var passedStart);
        MoveToTileAndResolve(state, player, targetPos, passedStart, events);

        state.Version++;
        return GameActionResult.Ok(events);
    }

    public GameActionResult ResolveJail(GameRoomState state, string playerId, JailMethod method, (int D1, int D2)? fixedDice = null)
    {
        if (state.Phase != TurnPhase.WaitRoll)
            return GameActionResult.Fail("Hiện tại không phải lượt xử lý nhà tù.");
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");

        var player = state.CurrentPlayer;
        if (!player.InJail)
            return GameActionResult.Fail("Bạn không ở trong tù.");

        var events = new List<GameEvent>();

        switch (method)
        {
            case JailMethod.Pay:
                if (player.MoneyMillion < BoardConfig.JailBailMillion)
                    return GameActionResult.Fail("Không đủ 1 Tỷ để nộp phí ra tù.");

                player.MoneyMillion -= BoardConfig.JailBailMillion;
                player.InJail = false;
                player.JailTurnsLeft = 0;
                events.Add(new GameEvent("JailReleased",
                    $"{player.Name} trả 1 Tỷ để ra tù và được tung xúc xắc!",
                    new() { ["playerId"] = player.Id, ["method"] = "pay" }));
                state.Version++;
                return GameActionResult.Ok(events);

            case JailMethod.Card:
                if (player.JailFreeCards <= 0)
                    return GameActionResult.Fail("Bạn không có thẻ Ra tù miễn phí.");

                player.JailFreeCards--;
                player.InJail = false;
                player.JailTurnsLeft = 0;
                events.Add(new GameEvent("JailReleased",
                    $"{player.Name} dùng thẻ Ra tù miễn phí!",
                    new() { ["playerId"] = player.Id, ["method"] = "card" }));
                state.Version++;
                return GameActionResult.Ok(events);

            case JailMethod.Roll:
                var (d1, d2) = fixedDice ?? (_rng.Next(1, 7), _rng.Next(1, 7));
                state.LastDice = (d1, d2);
                var isDouble = d1 == d2;
                events.Add(new GameEvent("DiceRolled",
                    $"{player.Name} tung xúc xắc thoát tù: {d1} + {d2}" + (isDouble ? " (ĐÔI - RA TÙ!)" : ""),
                    new() { ["playerId"] = player.Id, ["d1"] = d1, ["d2"] = d2, ["isDouble"] = isDouble }));

                if (isDouble)
                {
                    player.InJail = false;
                    player.JailTurnsLeft = 0;
                    state.CanRollAgain = false;
                    var target = BoardConfig.AdvancePosition(player.Position, d1 + d2, out var passed);
                    MoveToTileAndResolve(state, player, target, passed, events);
                }
                else
                {
                    player.JailTurnsLeft = Math.Max(0, player.JailTurnsLeft - 1);
                    if (player.JailTurnsLeft == 0)
                    {
                        player.InJail = false;
                        events.Add(new GameEvent("JailServed",
                            $"{player.Name} đã hết 2 lượt bị giữ, lượt sau được đi tự do.",
                            new() { ["playerId"] = player.Id }));
                    }
                    else
                    {
                        events.Add(new GameEvent("JailStay",
                            $"{player.Name} chưa đổ được đôi (còn {player.JailTurnsLeft} lượt bị giữ).",
                            new() { ["playerId"] = player.Id, ["turnsLeft"] = player.JailTurnsLeft }));
                    }
                    state.Phase = TurnPhase.PostAction;
                }
                state.Version++;
                return GameActionResult.Ok(events);

            default:
                return GameActionResult.Fail("Phương thức thoát tù không hợp lệ.");
        }
    }

    public GameActionResult BuyProperty(GameRoomState state, string playerId)
    {
        if (state.Phase != TurnPhase.WaitBuy)
            return GameActionResult.Fail("Hiện tại không có ô đất nào chờ mua.");
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");

        var player = state.CurrentPlayer;
        var tile = BoardConfig.GetTile(player.Position);

        if (tile.Type is not (TileType.City or TileType.Resort))
            return GameActionResult.Fail("Ô này không thể mua.");
        if (state.Ownerships.ContainsKey(tile.Id))
            return GameActionResult.Fail("Ô này đã có chủ sở hữu.");
        if (player.MoneyMillion < tile.BuyPriceMillion)
            return GameActionResult.Fail($"Không đủ tiền (cần {FeeCalculator.FormatMoney(tile.BuyPriceMillion)}).");

        player.MoneyMillion -= tile.BuyPriceMillion;
        state.Ownerships[tile.Id] = new OwnershipState
        {
            TileId = tile.Id,
            OwnerId = player.Id,
            Floors = 1,
            Mortgaged = false
        };

        state.Phase = TurnPhase.PostAction;
        state.Version++;

        var label = tile.Type == TileType.City ? "mua đất & xây tầng 1" : "mua khu nghỉ dưỡng";
        return GameActionResult.Ok(new GameEvent(
            "PropertyBought",
            $"{player.Name} {label} tại {tile.Name} với giá {FeeCalculator.FormatMoney(tile.BuyPriceMillion)}.",
            new() { ["playerId"] = player.Id, ["tileId"] = tile.Id, ["price"] = tile.BuyPriceMillion, ["floors"] = 1 }));
    }

    public GameActionResult SkipBuy(GameRoomState state, string playerId)
    {
        if (state.Phase != TurnPhase.WaitBuy)
            return GameActionResult.Fail("Không ở bước mua đất.");
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");

        state.Phase = TurnPhase.PostAction;
        state.Version++;
        return GameActionResult.Ok(new GameEvent("BuySkipped", $"{state.CurrentPlayer.Name} bỏ qua việc mua đất."));
    }

    public GameActionResult UpgradeFloor(GameRoomState state, string playerId, int tileId)
    {
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");
        if (state.Phase is not (TurnPhase.WaitUpgrade or TurnPhase.PostAction))
            return GameActionResult.Fail("Hiện tại không thể xây thêm tầng.");

        var player = state.CurrentPlayer;
        var tile = BoardConfig.GetTile(tileId);
        if (tile.Type != TileType.City)
            return GameActionResult.Fail("Chỉ các ô địa danh mới có thể xây thêm tầng.");

        if (!state.Ownerships.TryGetValue(tileId, out var own) || own.OwnerId != player.Id)
            return GameActionResult.Fail("Bạn không sở hữu ô đất này.");
        if (own.Mortgaged)
            return GameActionResult.Fail("Ô đất đang bị cầm cố, không thể xây thêm tầng.");
        if (own.Floors >= BoardConfig.MaxFloors)
            return GameActionResult.Fail($"{tile.Name} đã đạt tối đa {BoardConfig.MaxFloors} tầng.");

        if (state.Rules.UpgradeMode == UpgradeRuleMode.StandardVietnamBoard && player.Position != tileId)
            return GameActionResult.Fail("Theo luật chuẩn bàn cờ Việt Nam, bạn chỉ xây thêm tầng khi dừng tại ô đất của mình.");

        if (state.Rules.UpgradeMode == UpgradeRuleMode.ColorGroupMonopoly &&
            !FeeCalculator.OwnsFullColorGroup(state, player.Id, tile.Group))
            return GameActionResult.Fail($"Bạn cần sở hữu trọn bộ nhóm màu {tile.Group} để nâng cấp tầng.");

        if (player.MoneyMillion < BoardConfig.UpgradeFloorPriceMillion)
            return GameActionResult.Fail("Không đủ 1 Tỷ để xây thêm tầng.");

        player.MoneyMillion -= BoardConfig.UpgradeFloorPriceMillion;
        own.Floors++;
        state.Phase = TurnPhase.PostAction;
        state.Version++;

        return GameActionResult.Ok(new GameEvent(
            "FloorUpgraded",
            $"{player.Name} nâng cấp {tile.Name} lên tầng {own.Floors} (giá 1 Tỷ).",
            new() { ["playerId"] = player.Id, ["tileId"] = tileId, ["floors"] = own.Floors }));
    }

    public GameActionResult SkipUpgrade(GameRoomState state, string playerId)
    {
        if (state.Phase != TurnPhase.WaitUpgrade)
            return GameActionResult.Fail("Không ở bước nâng cấp tầng.");
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");

        state.Phase = TurnPhase.PostAction;
        state.Version++;
        return GameActionResult.Ok(new GameEvent("UpgradeSkipped", $"{state.CurrentPlayer.Name} không xây thêm tầng."));
    }

    public GameActionResult BusTravel(GameRoomState state, string playerId, int targetTileId)
    {
        if (state.Phase != TurnPhase.WaitBus)
            return GameActionResult.Fail("Hiện tại không ở bước chọn Bến xe.");
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");
        if (targetTileId < 1 || targetTileId > BoardConfig.TotalTiles || targetTileId == state.CurrentPlayer.Position)
            return GameActionResult.Fail("Ô đích không hợp lệ.");

        var player = state.CurrentPlayer;
        var passedStart = targetTileId < player.Position;
        var events = new List<GameEvent>
        {
            new("BusTraveled",
                $"{player.Name} đi từ Bến xe thẳng tới {BoardConfig.GetTile(targetTileId).Name}!",
                new() { ["playerId"] = player.Id, ["from"] = player.Position, ["to"] = targetTileId })
        };

        MoveToTileAndResolve(state, player, targetTileId, passedStart, events);
        state.Version++;
        return GameActionResult.Ok(events);
    }

    public GameActionResult PickCard(GameRoomState state, string playerId, int chosenIndex)
    {
        if (state.Phase != TurnPhase.WaitCardPick || state.PendingCardPick is null)
            return GameActionResult.Fail("Hiện tại không ở bước chọn thẻ bài.");
        if (state.CurrentPlayer.Id != playerId || state.PendingCardPick.PlayerId != playerId)
            return GameActionResult.Fail("Chưa tới lượt bạn chọn thẻ.");

        var pick = state.PendingCardPick;
        var deck = pick.Deck == CardDeckType.Chance ? state.ChanceDeck : state.ChestDeck;
        state.PendingCardPick = null;

        var events = new List<GameEvent>();
        if (deck.Count == 0)
        {
            state.Phase = TurnPhase.PostAction;
            state.Version++;
            return GameActionResult.Ok(events);
        }

        // Tráo lại toàn bộ xấp bài trước MỖI lần rút -> vị trí lá nào cũng ngẫu nhiên,
        // không thể đoán hay rút lại đúng lá vừa bị đưa xuống đáy.
        var list = deck.ToList();
        for (var i = list.Count - 1; i > 0; i--)
        {
            var j = _rng.Next(i + 1);
            (list[i], list[j]) = (list[j], list[i]);
        }
        var safeIdx = ((chosenIndex % list.Count) + list.Count) % list.Count;
        var card = list[safeIdx];
        list.RemoveAt(safeIdx);
        list.Add(card); // Đưa lá vừa rút xuống đáy xấp bài

        deck.Clear();
        foreach (var c in list) deck.Enqueue(c);

        CardResolver.ResolveCard(
            state,
            state.CurrentPlayer,
            card,
            events,
            _rng,
            MoveToTileAndResolve,
            SendToJail,
            ChargePlayer);

        // Gắn thêm chosenIndex vào sự kiện CardDrawn để client biết chính xác lá nào được lật
        var drawnIdx = events.FindIndex(e => e.Type == "CardDrawn");
        if (drawnIdx >= 0 && events[drawnIdx].Data is { } data)
        {
            data["chosenIndex"] = safeIdx;
            data["cardCount"] = pick.CardCount;
        }

        state.Version++;
        return GameActionResult.Ok(events);
    }

    public GameActionResult SellFloor(GameRoomState state, string playerId, int tileId)
    {
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");
        if (state.Phase is not (TurnPhase.PostAction or TurnPhase.PayDebt))
            return GameActionResult.Fail("Không thể bán tầng ở bước hiện tại.");

        if (!state.Ownerships.TryGetValue(tileId, out var own) || own.OwnerId != playerId)
            return GameActionResult.Fail("Bạn không sở hữu ô này.");
        if (own.Floors <= 1)
            return GameActionResult.Fail("Ô chỉ còn tầng 1, không thể bán thêm (hãy dùng Cầm cố).");

        own.Floors--;
        state.CurrentPlayer.MoneyMillion += BoardConfig.SellFloorRefundMillion;
        state.Version++;

        var tile = BoardConfig.GetTile(tileId);
        return GameActionResult.Ok(new GameEvent(
            "FloorSold",
            $"{state.CurrentPlayer.Name} bán 1 tầng tại {tile.Name}, nhận 500 Triệu (còn {own.Floors} tầng).",
            new() { ["playerId"] = playerId, ["tileId"] = tileId, ["floors"] = own.Floors }));
    }

    public GameActionResult Mortgage(GameRoomState state, string playerId, int tileId)
    {
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");
        if (state.Phase is not (TurnPhase.PostAction or TurnPhase.PayDebt))
            return GameActionResult.Fail("Không thể cầm cố ở bước hiện tại.");

        if (!state.Ownerships.TryGetValue(tileId, out var own) || own.OwnerId != playerId)
            return GameActionResult.Fail("Bạn không sở hữu ô này.");
        if (own.Mortgaged)
            return GameActionResult.Fail("Ô này đã được cầm cố rồi.");
        if (own.Floors > 1)
            return GameActionResult.Fail("Hãy bán hết các tầng xây thêm (về tầng 1) trước khi cầm cố.");

        var tile = BoardConfig.GetTile(tileId);
        own.Mortgaged = true;
        state.CurrentPlayer.MoneyMillion += tile.MortgageValueMillion;
        state.Version++;

        return GameActionResult.Ok(new GameEvent(
            "PropertyMortgaged",
            $"{state.CurrentPlayer.Name} cầm cố {tile.Name}, nhận {FeeCalculator.FormatMoney(tile.MortgageValueMillion)}.",
            new() { ["playerId"] = playerId, ["tileId"] = tileId, ["amount"] = tile.MortgageValueMillion }));
    }

    public GameActionResult Unmortgage(GameRoomState state, string playerId, int tileId)
    {
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");
        if (state.Phase != TurnPhase.PostAction)
            return GameActionResult.Fail("Chỉ được chuộc đất ở bước kết thúc lượt.");

        if (!state.Ownerships.TryGetValue(tileId, out var own) || own.OwnerId != playerId)
            return GameActionResult.Fail("Bạn không sở hữu ô này.");
        if (!own.Mortgaged)
            return GameActionResult.Fail("Ô này không bị cầm cố.");

        var tile = BoardConfig.GetTile(tileId);
        var redeemCost = (int)Math.Ceiling(tile.MortgageValueMillion * 1.1);
        if (state.CurrentPlayer.MoneyMillion < redeemCost)
            return GameActionResult.Fail($"Cần {FeeCalculator.FormatMoney(redeemCost)} để chuộc lại {tile.Name}.");

        state.CurrentPlayer.MoneyMillion -= redeemCost;
        own.Mortgaged = false;
        state.Version++;

        return GameActionResult.Ok(new GameEvent(
            "PropertyUnmortgaged",
            $"{state.CurrentPlayer.Name} chuộc lại {tile.Name} với giá {FeeCalculator.FormatMoney(redeemCost)}.",
            new() { ["playerId"] = playerId, ["tileId"] = tileId, ["cost"] = redeemCost }));
    }

    public GameActionResult PayPendingDebt(GameRoomState state, string playerId)
    {
        if (state.Phase != TurnPhase.PayDebt || state.PendingDebt is null)
            return GameActionResult.Fail("Không có khoản nợ nào cần thanh toán.");
        if (state.PendingDebt.DebtorId != playerId)
            return GameActionResult.Fail("Đây không phải khoản nợ của bạn.");

        var debtor = state.Players.First(p => p.Id == playerId);
        var debt = state.PendingDebt;
        if (debtor.MoneyMillion < debt.AmountMillion)
            return GameActionResult.Fail($"Bạn vẫn thiếu {FeeCalculator.FormatMoney(debt.AmountMillion - debtor.MoneyMillion)}. Hãy bán tầng, cầm cố hoặc tuyên bố phá sản.");

        debtor.MoneyMillion -= debt.AmountMillion;
        if (debt.CreditorId is not null)
        {
            var creditor = state.Players.FirstOrDefault(p => p.Id == debt.CreditorId);
            if (creditor is not null) creditor.MoneyMillion += debt.AmountMillion;
        }

        state.PendingDebt = null;
        state.Phase = TurnPhase.PostAction;
        state.Version++;

        return GameActionResult.Ok(new GameEvent(
            "DebtPaid",
            $"{debtor.Name} đã thanh toán đủ {FeeCalculator.FormatMoney(debt.AmountMillion)} ({debt.Reason}).",
            new() { ["playerId"] = debtor.Id, ["creditorId"] = debt.CreditorId, ["amount"] = debt.AmountMillion }));
    }

    public GameActionResult DeclareBankruptcy(GameRoomState state, string playerId)
    {
        if (state.CurrentPlayer.Id != playerId && state.PendingDebt?.DebtorId != playerId)
            return GameActionResult.Fail("Bạn không thể tuyên bố phá sản lúc này.");

        var player = state.Players.First(p => p.Id == playerId);
        if (player.IsBankrupt)
            return GameActionResult.Fail("Người chơi đã phá sản rồi.");

        var events = new List<GameEvent>();
        var creditorId = state.PendingDebt?.DebtorId == playerId ? state.PendingDebt.CreditorId : null;

        if (creditorId is not null)
        {
            var creditor = state.Players.First(p => p.Id == creditorId);
            creditor.MoneyMillion += Math.Max(0, player.MoneyMillion);
            foreach (var own in state.Ownerships.Values.Where(o => o.OwnerId == player.Id))
            {
                own.OwnerId = creditor.Id;
            }
            events.Add(new GameEvent("PlayerBankrupt",
                $"{player.Name} phá sản! Toàn bộ tài sản chuyển cho {creditor.Name}.",
                new() { ["playerId"] = player.Id, ["creditorId"] = creditor.Id }));
        }
        else
        {
            var ownedKeys = state.Ownerships.Values.Where(o => o.OwnerId == player.Id).Select(o => o.TileId).ToList();
            foreach (var key in ownedKeys) state.Ownerships.Remove(key);
            events.Add(new GameEvent("PlayerBankrupt",
                $"{player.Name} phá sản! Toàn bộ đất trả về Ngân hàng.",
                new() { ["playerId"] = player.Id }));
        }

        player.MoneyMillion = 0;
        player.IsBankrupt = true;
        player.InJail = false;
        state.PendingDebt = null;
        state.CanRollAgain = false;

        var activePlayers = state.Players.Where(p => !p.IsBankrupt).ToList();
        if (activePlayers.Count == 1)
        {
            state.WinnerPlayerId = activePlayers[0].Id;
            state.Phase = TurnPhase.GameOver;
            events.Add(new GameEvent("GameOver",
                $"Chúc mừng {activePlayers[0].Name} trở thành Tỷ Phú chiến thắng!",
                new() { ["winnerId"] = activePlayers[0].Id }));
        }
        else
        {
            AdvanceToNextPlayer(state, events);
        }

        state.Version++;
        return GameActionResult.Ok(events);
    }

    public GameActionResult ProposeTrade(GameRoomState state, TradeOffer offer)
    {
        if (state.Phase != TurnPhase.PostAction)
            return GameActionResult.Fail("Chỉ được đề nghị giao dịch trong bước hành động cuối lượt.");
        if (state.CurrentPlayer.Id != offer.FromPlayerId)
            return GameActionResult.Fail("Chỉ người đang trong lượt mới được gửi giao dịch.");
        if (offer.FromPlayerId == offer.ToPlayerId)
            return GameActionResult.Fail("Không thể tự giao dịch với chính mình.");

        var from = state.Players.FirstOrDefault(p => p.Id == offer.FromPlayerId && !p.IsBankrupt);
        var to = state.Players.FirstOrDefault(p => p.Id == offer.ToPlayerId && !p.IsBankrupt);
        if (from is null || to is null)
            return GameActionResult.Fail("Người chơi không hợp lệ.");

        if (offer.OfferMoneyMillion < 0 || offer.RequestMoneyMillion < 0)
            return GameActionResult.Fail("Số tiền giao dịch phải >= 0.");
        if (from.MoneyMillion < offer.OfferMoneyMillion || to.MoneyMillion < offer.RequestMoneyMillion)
            return GameActionResult.Fail("Một trong hai bên không đủ tiền mặt.");
        if (from.JailFreeCards < offer.OfferJailCards || to.JailFreeCards < offer.RequestJailCards)
            return GameActionResult.Fail("Không đủ thẻ Ra tù miễn phí.");

        if (offer.OfferTileIds.Any(id => !state.Ownerships.TryGetValue(id, out var o) || o.OwnerId != from.Id))
            return GameActionResult.Fail("Có ô đất bạn đề nghị không thuộc quyền sở hữu của bạn.");
        if (offer.RequestTileIds.Any(id => !state.Ownerships.TryGetValue(id, out var o) || o.OwnerId != to.Id))
            return GameActionResult.Fail("Có ô đất bạn yêu cầu không thuộc đối phương.");

        state.PendingTrade = offer;
        state.Version++;
        return GameActionResult.Ok(new GameEvent(
            "TradeProposed",
            $"{from.Name} gửi lời đề nghị giao dịch tới {to.Name}.",
            new() { ["tradeId"] = offer.Id, ["from"] = from.Id, ["to"] = to.Id }));
    }

    public GameActionResult RespondTrade(GameRoomState state, string playerId, string tradeId, bool accept)
    {
        if (state.PendingTrade is null || state.PendingTrade.Id != tradeId)
            return GameActionResult.Fail("Không tìm thấy giao dịch đang chờ.");
        if (state.PendingTrade.ToPlayerId != playerId)
            return GameActionResult.Fail("Bạn không phải bên nhận của giao dịch này.");

        var offer = state.PendingTrade;
        state.PendingTrade = null;

        if (!accept)
        {
            state.Version++;
            return GameActionResult.Ok(new GameEvent("TradeRejected", "Lời đề nghị giao dịch đã bị từ chối."));
        }

        var from = state.Players.First(p => p.Id == offer.FromPlayerId);
        var to = state.Players.First(p => p.Id == offer.ToPlayerId);

        from.MoneyMillion = from.MoneyMillion - offer.OfferMoneyMillion + offer.RequestMoneyMillion;
        to.MoneyMillion = to.MoneyMillion - offer.RequestMoneyMillion + offer.OfferMoneyMillion;
        from.JailFreeCards = from.JailFreeCards - offer.OfferJailCards + offer.RequestJailCards;
        to.JailFreeCards = to.JailFreeCards - offer.RequestJailCards + offer.OfferJailCards;

        foreach (var id in offer.OfferTileIds) state.Ownerships[id].OwnerId = to.Id;
        foreach (var id in offer.RequestTileIds) state.Ownerships[id].OwnerId = from.Id;

        state.Version++;
        return GameActionResult.Ok(new GameEvent(
            "TradeAccepted",
            $"{from.Name} và {to.Name} đã hoàn tất giao dịch!",
            new() { ["tradeId"] = offer.Id }));
    }

    public GameActionResult EndTurn(GameRoomState state, string playerId)
    {
        if (state.Phase != TurnPhase.PostAction)
            return GameActionResult.Fail("Hãy hoàn thành hành động hiện tại trước khi kết thúc lượt.");
        if (state.CurrentPlayer.Id != playerId)
            return GameActionResult.Fail("Chưa tới lượt của bạn.");

        state.PendingTrade = null;
        var events = new List<GameEvent>();

        if (state.CanRollAgain && !state.CurrentPlayer.InJail && !state.CurrentPlayer.IsBankrupt)
        {
            state.CanRollAgain = false;
            state.Phase = TurnPhase.WaitRoll;
            state.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(state.Rules.TurnTimeoutSeconds);
            events.Add(new GameEvent("ExtraRollGranted",
                $"{state.CurrentPlayer.Name} được tung xúc xắc thêm lần nữa do đổ đôi!",
                new() { ["playerId"] = state.CurrentPlayer.Id }));
        }
        else
        {
            AdvanceToNextPlayer(state, events);
        }

        state.Version++;
        return GameActionResult.Ok(events);
    }

    public GameActionResult FinishByTimeLimit(GameRoomState state)
    {
        if (state.Phase == TurnPhase.GameOver || state.Phase == TurnPhase.Lobby)
            return GameActionResult.Fail("Ván chơi không đang diễn ra.");

        var ranking = state.Players
            .Where(p => !p.IsBankrupt)
            .Select(p => (Player: p, NetWorth: FeeCalculator.CalculateNetWorth(state, p)))
            .OrderByDescending(x => x.NetWorth)
            .ToList();

        var winner = ranking[0];
        state.WinnerPlayerId = winner.Player.Id;
        state.Phase = TurnPhase.GameOver;
        state.Version++;

        return GameActionResult.Ok(new GameEvent(
            "GameOver",
            $"Hết giờ! {winner.Player.Name} chiến thắng với tổng tài sản {FeeCalculator.FormatMoney(winner.NetWorth)}.",
            new() { ["winnerId"] = winner.Player.Id, ["netWorth"] = winner.NetWorth }));
    }

    // ----------------- Helpers nội bộ -----------------

    private void MoveToTileAndResolve(
        GameRoomState state,
        PlayerState player,
        int targetTileId,
        bool passedStart,
        List<GameEvent> events)
    {
        var from = player.Position;
        player.Position = targetTileId;
        var tile = BoardConfig.GetTile(targetTileId);

        events.Add(new GameEvent("PlayerMoved",
            $"{player.Name} di chuyển tới Ô {tile.Id:00} – {tile.Name}.",
            new() { ["playerId"] = player.Id, ["from"] = from, ["to"] = targetTileId }));

        if (passedStart)
        {
            var reward = (targetTileId == BoardConfig.StartTileId && state.Rules.DoubleOnExactStart)
                ? state.Rules.PassStartRewardMillion * 2
                : state.Rules.PassStartRewardMillion;

            player.MoneyMillion += reward;
            events.Add(new GameEvent("PassedStart",
                $"{player.Name} qua ô XUẤT PHÁT, nhận +{FeeCalculator.FormatMoney(reward)}!",
                new() { ["playerId"] = player.Id, ["amount"] = reward }));
        }

        ResolveLandingTile(state, player, tile, events);
    }

    private void ResolveLandingTile(GameRoomState state, PlayerState player, TileDefinition tile, List<GameEvent> events)
    {
        switch (tile.Type)
        {
            case TileType.Start:
            case TileType.Visit:
                state.Phase = TurnPhase.PostAction;
                break;

            case TileType.Jail:
                SendToJail(state, player, events);
                break;

            case TileType.Bus:
                state.Phase = TurnPhase.WaitBus;
                events.Add(new GameEvent("BusSelectStarted",
                    $"{player.Name} dừng tại BẾN XE! Hãy chọn bất kỳ ô nào trên bàn cờ để đi tới.",
                    new() { ["playerId"] = player.Id }));
                break;

            case TileType.Tax:
                ChargePlayer(state, player, null, BoardConfig.TaxAmountMillion, "Đóng thuế công dân", events);
                break;

            case TileType.Chance:
                StartCardPick(state, player, CardDeckType.Chance, state.ChanceDeck, events);
                break;

            case TileType.Chest:
                StartCardPick(state, player, CardDeckType.Chest, state.ChestDeck, events);
                break;

            case TileType.City:
            case TileType.Resort:
                if (!state.Ownerships.TryGetValue(tile.Id, out var own))
                {
                    state.Phase = TurnPhase.WaitBuy;
                    events.Add(new GameEvent("BuyAvailable",
                        $"{tile.Name} chưa có chủ (giá {FeeCalculator.FormatMoney(tile.BuyPriceMillion)}).",
                        new() { ["playerId"] = player.Id, ["tileId"] = tile.Id, ["price"] = tile.BuyPriceMillion }));
                }
                else if (own.OwnerId == player.Id)
                {
                    if (tile.Type == TileType.City && !own.Mortgaged && own.Floors < BoardConfig.MaxFloors)
                    {
                        var canUpgrade = state.Rules.UpgradeMode == UpgradeRuleMode.StandardVietnamBoard ||
                                         FeeCalculator.OwnsFullColorGroup(state, player.Id, tile.Group);
                        if (canUpgrade && player.MoneyMillion >= BoardConfig.UpgradeFloorPriceMillion)
                        {
                            state.Phase = TurnPhase.WaitUpgrade;
                            events.Add(new GameEvent("UpgradeAvailable",
                                $"{player.Name} ghé lại {tile.Name} (tầng {own.Floors}) – có thể xây tầng {own.Floors + 1} giá 1 Tỷ.",
                                new() { ["playerId"] = player.Id, ["tileId"] = tile.Id, ["nextFloor"] = own.Floors + 1 }));
                            break;
                        }
                    }
                    state.Phase = TurnPhase.PostAction;
                }
                else
                {
                    var fee = FeeCalculator.CalculateFee(state, tile, own);
                    if (fee <= 0)
                    {
                        state.Phase = TurnPhase.PostAction;
                        break;
                    }

                    if (player.FeeShields > 0)
                    {
                        player.FeeShields--;
                        events.Add(new GameEvent("ShieldUsed",
                            $"{player.Name} dùng Khiên miễn phí tham quan tại {tile.Name} (tiết kiệm {FeeCalculator.FormatMoney(fee)})!",
                            new() { ["playerId"] = player.Id, ["tileId"] = tile.Id, ["saved"] = fee }));
                        state.Phase = TurnPhase.PostAction;
                        break;
                    }

                    var owner = state.Players.First(p => p.Id == own.OwnerId);
                    ChargePlayer(state, player, owner.Id, fee, $"Phí tham quan {tile.Name}", events);
                }
                break;
        }
    }

    private static void StartCardPick(
        GameRoomState state,
        PlayerState player,
        CardDeckType deckType,
        Queue<CardDefinition> deck,
        List<GameEvent> events)
    {
        if (deck.Count == 0)
        {
            state.Phase = TurnPhase.PostAction;
            return;
        }

        state.PendingCardPick = new PendingCardPick(player.Id, deckType, deck.Count);
        state.Phase = TurnPhase.WaitCardPick;
        var label = deckType == CardDeckType.Chance ? "CƠ HỘI" : "KHÍ VẬN";
        events.Add(new GameEvent("CardPickStarted",
            $"{player.Name} dừng ở ô {label}! Hãy chọn 1 trong {deck.Count} thẻ bài.",
            new() { ["playerId"] = player.Id, ["deck"] = deckType.ToString(), ["cardCount"] = deck.Count }));
    }

    private void SendToJail(GameRoomState state, PlayerState player, List<GameEvent> events)
    {
        player.Position = BoardConfig.JailTileId;
        player.InJail = true;
        player.JailTurnsLeft = BoardConfig.JailMaxTurns;
        state.DoublesCount = 0;
        state.CanRollAgain = false;
        state.Phase = TurnPhase.PostAction;

        events.Add(new GameEvent("PlayerJailed",
            $"{player.Name} bị đưa vào Ô 09 – VÀO TÙ (giữ {BoardConfig.JailMaxTurns} lượt)!",
            new() { ["playerId"] = player.Id, ["turns"] = BoardConfig.JailMaxTurns }));
    }

    private void ChargePlayer(
        GameRoomState state,
        PlayerState debtor,
        string? creditorId,
        int amountMillion,
        string reason,
        List<GameEvent> events)
    {
        if (debtor.MoneyMillion >= amountMillion)
        {
            debtor.MoneyMillion -= amountMillion;
            if (creditorId is not null)
            {
                var creditor = state.Players.First(p => p.Id == creditorId);
                creditor.MoneyMillion += amountMillion;
                events.Add(new GameEvent("FeePaid",
                    $"{debtor.Name} trả {FeeCalculator.FormatMoney(amountMillion)} cho {creditor.Name} ({reason}).",
                    new() { ["from"] = debtor.Id, ["to"] = creditor.Id, ["amount"] = amountMillion, ["reason"] = reason }));
            }
            else
            {
                events.Add(new GameEvent("TaxPaid",
                    $"{debtor.Name} nộp {FeeCalculator.FormatMoney(amountMillion)} ({reason}).",
                    new() { ["playerId"] = debtor.Id, ["amount"] = amountMillion, ["reason"] = reason }));
            }
            state.Phase = TurnPhase.PostAction;
        }
        else
        {
            state.PendingDebt = new PendingDebt(debtor.Id, creditorId, amountMillion, reason);
            state.Phase = TurnPhase.PayDebt;
            events.Add(new GameEvent("InsufficientFunds",
                $"{debtor.Name} cần trả {FeeCalculator.FormatMoney(amountMillion)} ({reason}) nhưng chỉ có {FeeCalculator.FormatMoney(debtor.MoneyMillion)}!",
                new() { ["playerId"] = debtor.Id, ["needed"] = amountMillion, ["current"] = debtor.MoneyMillion }));

            // Có người sắp phá sản: 1 người chơi khác (chưa có nguy cơ) lên tiếng, cả phòng cùng nghe
            var shouters = state.Players.Where(p => !p.IsBankrupt && p.Id != debtor.Id).ToList();
            var connected = shouters.Where(p => p.IsConnected).ToList();
            var pool = connected.Count > 0 ? connected : shouters;
            if (pool.Count > 0)
            {
                var shouter = pool[_rng.Next(pool.Count)];
                events.Add(new GameEvent("BankruptcyWarning",
                    $"{shouter.Name} la lên: {debtor.Name} sắp phá sản rồi!",
                    new() { ["debtorId"] = debtor.Id, ["shouterId"] = shouter.Id, ["track"] = _rng.Next(1000) }));
            }
        }
    }

    private void AdvanceToNextPlayer(GameRoomState state, List<GameEvent> events)
    {
        state.DoublesCount = 0;
        state.CanRollAgain = false;

        for (var step = 1; step <= state.Players.Count; step++)
        {
            var nextIdx = (state.CurrentPlayerIndex + step) % state.Players.Count;
            var candidate = state.Players[nextIdx];
            if (candidate.IsBankrupt) continue;

            if (candidate.SkipNextTurn)
            {
                candidate.SkipNextTurn = false;
                events.Add(new GameEvent("TurnSkipped",
                    $"{candidate.Name} bị đóng băng nên mất lượt này!",
                    new() { ["playerId"] = candidate.Id }));
                continue;
            }

            state.CurrentPlayerIndex = nextIdx;
            state.Phase = TurnPhase.WaitRoll;
            state.TurnDeadlineUtc = DateTime.UtcNow.AddSeconds(state.Rules.TurnTimeoutSeconds);
            events.Add(new GameEvent("TurnChanged",
                $"Đến lượt của {candidate.Name}!",
                new() { ["playerId"] = candidate.Id }));
            return;
        }
    }
}
