# Stage 1: Build .NET 9
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY CoTyPhu.Engine/CoTyPhu.Engine.csproj CoTyPhu.Engine/
COPY CoTyPhu.Server/CoTyPhu.Server.csproj CoTyPhu.Server/
RUN dotnet restore CoTyPhu.Server/CoTyPhu.Server.csproj

COPY CoTyPhu.Engine/ CoTyPhu.Engine/
COPY CoTyPhu.Server/ CoTyPhu.Server/
RUN dotnet publish CoTyPhu.Server/CoTyPhu.Server.csproj -c Release -o /app/publish --no-restore

# Stage 2: Runtime gọn nhẹ
FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS final
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=10000
EXPOSE 10000

ENTRYPOINT ["dotnet", "CoTyPhu.Server.dll"]
