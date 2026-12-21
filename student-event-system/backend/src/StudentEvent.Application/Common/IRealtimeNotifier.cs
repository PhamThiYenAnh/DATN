using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.Common;

public record RealtimeNotificationPayload(
    Guid Id,
    string Title,
    string Content,
    NotificationType Type,
    string? ReferenceUrl,
    DateTimeOffset CreatedAt);

public record RealtimeAttendancePayload(
    Guid EventId,
    int CheckedInCount,
    int CompletedCount,
    int TotalEligible,
    string StudentFullName,
    string? StudentCode,
    string CheckType,
    DateTimeOffset Timestamp);

public interface IRealtimeNotifier
{
    Task NotifyUserAsync(
        Guid userId,
        RealtimeNotificationPayload payload,
        CancellationToken ct = default);

    Task BroadcastEventAttendanceAsync(
        Guid eventId,
        RealtimeAttendancePayload payload,
        CancellationToken ct = default);
}

public sealed class NoOpRealtimeNotifier : IRealtimeNotifier
{
    public static readonly NoOpRealtimeNotifier Instance = new();

    public Task NotifyUserAsync(
        Guid userId,
        RealtimeNotificationPayload payload,
        CancellationToken ct = default) => Task.CompletedTask;

    public Task BroadcastEventAttendanceAsync(
        Guid eventId,
        RealtimeAttendancePayload payload,
        CancellationToken ct = default) => Task.CompletedTask;
}
