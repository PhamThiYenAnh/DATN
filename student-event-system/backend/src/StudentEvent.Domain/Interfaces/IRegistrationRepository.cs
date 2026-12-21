using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface IRegistrationRepository : IRepository<Registration>
{
    Task<Registration?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default);

    Task<Registration?> GetActiveByEventAndStudentAsync(
        Guid eventId,
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<bool> HasOverlappingConfirmedEventAsync(
        Guid studentId,
        DateTimeOffset startTime,
        DateTimeOffset endTime,
        Guid excludeEventId,
        CancellationToken cancellationToken = default);

    Task<Registration?> GetByTicketCodeAsync(string ticketCode, CancellationToken cancellationToken = default);

    Task<Registration?> GetByEventAndStudentCodeAsync(
        Guid eventId,
        string studentCode,
        CancellationToken cancellationToken = default);

    Task<Registration?> GetNextWaitlistedAsync(Guid eventId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Registration>> GetWaitlistedFifoWithStudentsAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Registration>> GetConfirmedOrWaitlistedWithStudentsAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Registration>> GetConfirmedByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Registration>> GetByStudentIdAsync(Guid studentId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Registration>> GetByEventIdAsync(
        Guid eventId,
        string? studentCodeSearch = null,
        CancellationToken cancellationToken = default);

    Task<int> CountAttendedByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<int> CountActiveVipByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<Dictionary<Guid, int>> CountActiveVipByEventIdsAsync(
        IReadOnlyCollection<Guid> eventIds,
        CancellationToken cancellationToken = default);
}
