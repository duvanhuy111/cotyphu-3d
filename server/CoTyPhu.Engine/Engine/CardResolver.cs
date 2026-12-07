using CoTyPhu.Engine.Board;
using CoTyPhu.Engine.Events;
using CoTyPhu.Engine.Models;

namespace CoTyPhu.Engine.Engine;

internal static class CardResolver
{
    public static void ResolveCard(
        GameRoomState state,
        PlayerState player,
        CardDefinition card,
        List<GameEvent> events,
        Random rng,
        Action<GameRoomState, PlayerState, int, bool, List<GameEvent>> moveToTileAndResolve,
        Action<GameRoomState, PlayerState, List<GameEvent>> sendToJail,
        Action<GameRoomState, PlayerState, string?, int, string, List<GameEvent>> chargePlayer)
    {
        events.Add(new GameEvent(
            "CardDrawn",
            $"{player.Name} rút thẻ [{card.Title}]: {card.Description}",
            new Dictionary<string, object?>
            {
                ["playerId"] = player.Id,
                ["cardId"] = card.Id,
                ["deck"] = card.Deck.ToString(),
                ["title"] = card.Title,
                ["description"] = card.Description,
                ["lucky"] = card.IsLucky
            }));

        switch (card.Effect)
        {
            case CardEffectType.GainMoney:
                player.MoneyMillion += card.AmountMillion;
                events.Add(new GameEvent("MoneyGained",
                    $"{player.Name} nhận {FeeCalculator.FormatMoney(card.AmountMillion)}.",
                    new() { ["playerId"] = player.Id, ["amount"] = card.AmountMillion }));
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.PayMoney:
                chargePlayer(state, player, null, card.AmountMillion, card.Title, events);
                break;

            case CardEffectType.GetOutOfJailFree:
                player.JailFreeCards++;
                events.Add(new GameEvent("JailCardGained",
                    $"{player.Name} nhận 1 thẻ Ra tù miễn phí.",
                    new() { ["playerId"] = player.Id }));
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.GoToJail:
                sendToJail(state, player, events);
                break;

            case CardEffectType.MoveToTile:
                var grantStartReward = card.TargetTileId == BoardConfig.StartTileId || card.TargetTileId < player.Position;
                moveToTileAndResolve(state, player, card.TargetTileId, grantStartReward, events);
                break;

            case CardEffectType.MoveRelative:
                var newPos = BoardConfig.AdvancePosition(player.Position, card.RelativeSteps, out var passed);
                moveToTileAndResolve(state, player, newPos, card.RelativeSteps > 0 && passed, events);
                break;

            case CardEffectType.CollectFromEachPlayer:
                var totalCollected = 0;
                foreach (var other in state.Players.Where(p => p.Id != player.Id && !p.IsBankrupt))
                {
                    var actual = Math.Min(other.MoneyMillion, card.AmountMillion);
                    other.MoneyMillion -= actual;
                    player.MoneyMillion += actual;
                    totalCollected += actual;
                }
                events.Add(new GameEvent("CollectedFromAll",
                    $"{player.Name} nhận tổng cộng {FeeCalculator.FormatMoney(totalCollected)} từ mọi người.",
                    new() { ["playerId"] = player.Id, ["amount"] = totalCollected }));
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.PayEachPlayer:
                var others = state.Players.Where(p => p.Id != player.Id && !p.IsBankrupt).ToList();
                var totalNeeded = others.Count * card.AmountMillion;
                if (player.MoneyMillion >= totalNeeded)
                {
                    player.MoneyMillion -= totalNeeded;
                    foreach (var other in others) other.MoneyMillion += card.AmountMillion;
                    events.Add(new GameEvent("PaidAllPlayers",
                        $"{player.Name} trả mỗi người {FeeCalculator.FormatMoney(card.AmountMillion)}.",
                        new() { ["playerId"] = player.Id, ["total"] = totalNeeded }));
                    state.Phase = TurnPhase.PostAction;
                }
                else
                {
                    chargePlayer(state, player, null, totalNeeded, card.Title, events);
                }
                break;

            case CardEffectType.PayPerFloor:
                var totalFloors = state.Ownerships.Values
                    .Where(o => o.OwnerId == player.Id && BoardConfig.GetTile(o.TileId).Type == TileType.City)
                    .Sum(o => o.Floors);
                var floorCost = totalFloors * card.AmountMillion;
                if (floorCost > 0)
                    chargePlayer(state, player, null, floorCost, $"{card.Title} ({totalFloors} tầng)", events);
                else
                    state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.PayPerCity:
                var cityCount = state.Ownerships.Values
                    .Count(o => o.OwnerId == player.Id && BoardConfig.GetTile(o.TileId).Type == TileType.City);
                var cityCost = cityCount * card.AmountMillion;
                if (cityCost > 0)
                    chargePlayer(state, player, null, cityCost, $"{card.Title} ({cityCount} địa danh)", events);
                else
                    state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.SwapPositionWithRandom:
                var candidates = state.Players.Where(p => p.Id != player.Id && !p.IsBankrupt && !p.InJail).ToList();
                if (candidates.Count > 0)
                {
                    var target = candidates[rng.Next(candidates.Count)];
                    (player.Position, target.Position) = (target.Position, player.Position);
                    events.Add(new GameEvent("PositionSwapped",
                        $"{player.Name} đổi vị trí với {target.Name}!",
                        new() { ["player1"] = player.Id, ["player2"] = target.Id }));
                }
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.FreezeNextPlayer:
                var nextIdx = FindNextActiveIndex(state, state.CurrentPlayerIndex);
                if (nextIdx != state.CurrentPlayerIndex)
                {
                    var victim = state.Players[nextIdx];
                    victim.SkipNextTurn = true;
                    events.Add(new GameEvent("PlayerFrozen",
                        $"{victim.Name} bị đóng băng, mất lượt kế tiếp!",
                        new() { ["targetPlayerId"] = victim.Id }));
                }
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.StealFromRichest:
                var richest = state.Players
                    .Where(p => p.Id != player.Id && !p.IsBankrupt)
                    .OrderByDescending(p => p.MoneyMillion)
                    .FirstOrDefault();
                if (richest is not null && richest.MoneyMillion > 0)
                {
                    var stolen = Math.Min(richest.MoneyMillion, card.AmountMillion);
                    richest.MoneyMillion -= stolen;
                    player.MoneyMillion += stolen;
                    events.Add(new GameEvent("MoneyStolen",
                        $"{player.Name} lấy {FeeCalculator.FormatMoney(stolen)} từ {richest.Name}!",
                        new() { ["from"] = richest.Id, ["to"] = player.Id, ["amount"] = stolen }));
                }
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.GrantFeeShield:
                player.FeeShields++;
                events.Add(new GameEvent("ShieldGained",
                    $"{player.Name} nhận 1 Khiên miễn phí tham quan!",
                    new() { ["playerId"] = player.Id }));
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.StormReduceOpponentFloors:
                foreach (var opponent in state.Players.Where(p => p.Id != player.Id && !p.IsBankrupt))
                {
                    var highest = state.Ownerships.Values
                        .Where(o => o.OwnerId == opponent.Id && o.Floors > 1 && BoardConfig.GetTile(o.TileId).Type == TileType.City)
                        .OrderByDescending(o => o.Floors)
                        .FirstOrDefault();
                    if (highest is not null)
                    {
                        highest.Floors--;
                        var t = BoardConfig.GetTile(highest.TileId);
                        events.Add(new GameEvent("FloorDamaged",
                            $"Bão làm giảm 1 tầng tại {t.Name} của {opponent.Name} (còn {highest.Floors} tầng).",
                            new() { ["tileId"] = t.Id, ["floors"] = highest.Floors }));
                    }
                }
                state.Phase = TurnPhase.PostAction;
                break;

            case CardEffectType.FreeBusTravel:
                state.Phase = TurnPhase.WaitBus;
                events.Add(new GameEvent("BusSelectStarted",
                    $"{player.Name} được chọn bất kỳ ô nào trên bàn cờ để bay tới!",
                    new() { ["playerId"] = player.Id }));
                break;
        }
    }

    private static int FindNextActiveIndex(GameRoomState state, int fromIndex)
    {
        for (var step = 1; step <= state.Players.Count; step++)
        {
            var idx = (fromIndex + step) % state.Players.Count;
            if (!state.Players[idx].IsBankrupt) return idx;
        }
        return fromIndex;
    }
}
