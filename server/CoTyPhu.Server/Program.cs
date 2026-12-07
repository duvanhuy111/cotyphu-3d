using System.Text.Json.Serialization;
using CoTyPhu.Engine.Board;
using CoTyPhu.Server.Hubs;
using CoTyPhu.Server.Services;
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);

// Render / Cloud hosting cấp cổng qua biến môi trường PORT
var portEnv = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(portEnv))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{portEnv}");
}

builder.Services.AddSingleton<RoomManager>();
builder.Services.AddHostedService<TurnTimerService>();

builder.Services.AddSignalR()
    .AddJsonProtocol(options =>
    {
        options.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

var corsEnv = Environment.GetEnvironmentVariable("CORS_ORIGINS");
var allowedOrigins = !string.IsNullOrWhiteSpace(corsEnv)
    ? corsEnv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    : builder.Configuration.GetSection("Cors:Origins").Get<string[]>()
      ?? ["http://localhost:5173", "http://127.0.0.1:5173"];

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        if (allowedOrigins.Contains("*"))
        {
            policy.SetIsOriginAllowed(_ => true)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        }
        else
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        }
    });
});

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

var app = builder.Build();

app.UseForwardedHeaders();
app.UseCors();

app.MapGet("/", () => Results.Ok(new { status = "ok", game = "CoTyPhu3D – Vì Một Việt Nam Thịnh Vượng", tiles = BoardConfig.TotalTiles }));
app.MapGet("/health", () => Results.Ok(new { status = "ok", game = "CoTyPhu3D", tiles = BoardConfig.TotalTiles }));
app.MapGet("/api/board", () => Results.Ok(BoardConfig.Tiles));
app.MapHub<GameHub>("/hubs/game");

app.Run();
