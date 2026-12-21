using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Interfaces;

public interface IEventStaffAssignmentRepository : IRepository<EventStaffAssignment>
{
    Task<EventStaffAssignment?> GetByEventAndUserAsync(
        Guid eventId,
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<EventStaffAssignment>> GetByEventIdWithUsersAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<EventStaffAssignment>> GetByUserIdWithEventsAsync(
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> GetEventIdsWithPermissionAsync(
        Guid userId,
        EventPermission permission,
        CancellationToken cancellationToken = default);

    Task<bool> HasPermissionAsync(
        Guid eventId,
        Guid userId,
        EventPermission permission,
        CancellationToken cancellationToken = default);
}
