# Stage 1: Build
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src

COPY StudentEvent.sln ./
COPY src/StudentEvent.Domain/StudentEvent.Domain.csproj src/StudentEvent.Domain/
COPY src/StudentEvent.Application/StudentEvent.Application.csproj src/StudentEvent.Application/
COPY src/StudentEvent.Infrastructure/StudentEvent.Infrastructure.csproj src/StudentEvent.Infrastructure/
COPY src/StudentEvent.API/StudentEvent.API.csproj src/StudentEvent.API/
COPY src/StudentEvent.Tests/StudentEvent.Tests.csproj src/StudentEvent.Tests/

RUN dotnet restore src/StudentEvent.API/StudentEvent.API.csproj

COPY src/ src/
RUN dotnet publish src/StudentEvent.API/StudentEvent.API.csproj -c Release -o /app/publish --no-restore

# Stage 2: Runtime
FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
EXPOSE 8080

RUN apt-get update \
    && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core \
    && fc-cache -f \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "StudentEvent.API.dll"]
