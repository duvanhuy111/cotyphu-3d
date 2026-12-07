namespace CoTyPhu.Engine.Events;

public sealed record GameEvent(
    string Type,
    string Message,
    Dictionary<string, object?>? Data = null
);

public sealed record GameActionResult(
    bool Success,
    string? Error,
    IReadOnlyList<GameEvent> Events
)
{
    public static GameActionResult Ok(params GameEvent[] events) => new(true, null, events);
    public static GameActionResult Ok(List<GameEvent> events) => new(true, null, events);
    public static GameActionResult Fail(string error) => new(false, error, []);
}
