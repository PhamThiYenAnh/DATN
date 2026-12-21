using Microsoft.AspNetCore.SignalR;
using StudentEvent.API.Hubs;
using StudentEvent.Application.Common;

namespace StudentEvent.API.Services;

public class SignalRRealtimeNotifier : IRealtimeNotifier
{
    private readonly IHubContext<EventRealtimeHub> _hubContext;

    public SignalRRealtimeNotifier(IHubContext<EventRealtimeHub> hubContext)
    {
        _hubContext = hubContext;
    }

    public Task NotifyUserAsync(
        Guid userId,
        RealtimeNotificationPayload payload,
        CancellationToken ct = default) =>
        _hubContext.Clients
            .Group(EventRealtimeHub.UserGroup(userId))
            .SendAsync("NotificationReceived", payload, ct);

    public Task BroadcastEventAttendanceAsync(
        Guid eventId,
        RealtimeAttendancePayload payload,
        CancellationToken ct = default) =>
        _hubContext.Clients
            .Group(EventRealtimeHub.EventRoomGroup(eventId))
            .SendAsync("AttendanceUpdated", payload, ct);
}
