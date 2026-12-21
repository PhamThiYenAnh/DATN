using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface ISuspiciousCheckInLogRepository : IRepository<SuspiciousCheckInLog>
{
    Task<IReadOnlyList<SuspiciousCheckInLog>> GetByEventIdWithStudentsAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);
}
