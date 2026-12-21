using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface IEventApprovalLogRepository : IRepository<EventApprovalLog>
{
    Task<IReadOnlyList<EventApprovalLog>> GetByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);
}
