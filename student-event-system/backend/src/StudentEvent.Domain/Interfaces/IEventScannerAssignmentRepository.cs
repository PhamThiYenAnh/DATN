using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface IEventScannerAssignmentRepository : IRepository<EventScannerAssignment>
{
    Task<bool> IsAssignedAsync(
        Guid eventId,
        Guid scannerUserId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<EventScannerAssignment>> GetByEventIdWithScannerAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> GetAssignedEventIdsAsync(
        Guid scannerUserId,
        CancellationToken cancellationToken = default);
}
