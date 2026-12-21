using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.API.Hubs;

[Authorize]
public class EventRealtimeHub : Hub
{
    private readonly IEventRepository _eventRepository;
    private readonly IUserRepository _userRepository;
    private readonly IEventScannerAssignmentRepository _scannerAssignmentRepository;

    public EventRealtimeHub(
        IEventRepository eventRepository,
        IUserRepository userRepository,
        IEventScannerAssignmentRepository scannerAssignmentRepository)
    {
        _eventRepository = eventRepository;
        _userRepository = userRepository;
        _scannerAssignmentRepository = scannerAssignmentRepository;
    }

    public static string UserGroup(Guid userId) => $"user:{userId}";
    public static string EventRoomGroup(Guid eventId) => $"event-room:{eventId}";

    public override async Task OnConnectedAsync()
    {
        var userId = Context.User?.TryGetUserId();
        if (userId.HasValue)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, UserGroup(userId.Value));
        }

        await base.OnConnectedAsync();
    }

    public async Task JoinEventRoom(Guid eventId)
    {
        var userId = Context.User?.TryGetUserId();
        var role = Context.User?.TryGetRole();

        if (!userId.HasValue || !role.HasValue)
        {
            throw new HubException("Vui lòng đăng nhập để kết nối màn hình sự kiện.");
        }

        if (role.Value is not (UserRole.Admin or UserRole.EventManager or UserRole.TicketScanner))
        {
            throw new HubException("Chỉ Quản trị viên, Chủ nhiệm phụ trách sự kiện hoặc Người Soát Vé được phân công mới có quyền theo dõi phòng điểm danh realtime.");
        }

        var ev = await _eventRepository.GetByIdAsync(eventId);
        if (ev is null)
        {
            throw new HubException("Không tìm thấy sự kiện.");
        }

        var canAccess = await EventOwnershipHelper.CanOperateCheckInDeskAsync(
            ev,
            userId.Value,
            role.Value,
            _userRepository,
            _scannerAssignmentRepository);

        if (!canAccess)
        {
            throw new HubException("Bạn không có quyền truy cập phòng realtime của sự kiện này.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, EventRoomGroup(eventId));
    }

    public async Task LeaveEventRoom(Guid eventId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, EventRoomGroup(eventId));
    }
}
