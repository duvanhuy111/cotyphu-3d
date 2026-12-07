namespace CoTyPhu.Engine.Models;

public sealed class GameRoomState
{
    public required string RoomCode { get; init; }
    public required string HostPlayerId { get; set; }
    public int Version { get; set; }
    public TurnPhase Phase { get; set; } = TurnPhase.Lobby;
    public HouseRules Rules { get; set; } = new();

    public List<PlayerState> Players { get; } = [];
    public Dictionary<int, OwnershipState> Ownerships { get; } = [];

    public int CurrentPlayerIndex { get; set; }
    public int DoublesCount { get; set; }
    public bool CanRollAgain { get; set; }
    public (int D1, int D2)? LastDice { get; set; }

    /// <summary>Kết quả tung xúc xắc chọn người đi trước: playerId -> [d1, d2].</summary>
    public Dictionary<string, int[]> OrderDice { get; } = [];

    public Queue<CardDefinition> ChanceDeck { get; } = new();
    public Queue<CardDefinition> ChestDeck { get; } = new();

    public PendingDebt? PendingDebt { get; set; }
    public PendingCardPick? PendingCardPick { get; set; }
    public TradeOffer? PendingTrade { get; set; }

    public string? WinnerPlayerId { get; set; }
    public DateTime? GameStartedAtUtc { get; set; }
    public DateTime? TurnDeadlineUtc { get; set; }

    public PlayerState CurrentPlayer => Players[CurrentPlayerIndex];
}
