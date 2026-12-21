using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.Services;

public interface IEventService
{
    Task<PagedResult<EventSummaryDto>> GetEventsAsync(
        EventFilterRequest filter,
        Guid? currentUserId = null,
        UserRole? currentUserRole = null,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> GetEventByIdAsync(
        Guid id,
        Guid? currentUserId = null,
        UserRole? currentUserRole = null,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> CreateEventAsync(
        Guid creatorUserId,
        UserRole creatorRole,
        CreateEventRequest request,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> UpdateEventAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        UpdateEventRequest request,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> SubmitEventAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> CancelEventAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancelEventRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<EventSummaryDto>> GetMyEventsAsync(
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<EventSummaryDto>> GetScannerAssignedEventsAsync(
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<EventSummaryDto>> GetPendingEventsAsync(CancellationToken cancellationToken = default);

    Task<EventApprovalResultDto> ApproveEventAsync(
        Guid eventId,
        Guid adminUserId,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> RejectEventAsync(
        Guid eventId,
        Guid adminUserId,
        RejectEventRequest request,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> AssignManagerAsync(
        Guid eventId,
        Guid adminUserId,
        AssignEventManagerRequest request,
        CancellationToken cancellationToken = default);

    Task<EventDetailDto> AssignScannersAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        AssignEventScannersRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AssignableStaffDto>> GetAssignableManagersAsync(
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AssignableStaffDto>> GetAssignableScannersAsync(
        CancellationToken cancellationToken = default);
}
