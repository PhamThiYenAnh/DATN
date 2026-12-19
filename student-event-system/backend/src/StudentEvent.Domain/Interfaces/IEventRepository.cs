using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Interfaces;

public interface IEventRepository : IRepository<Event>
{
    Task<Event?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default);

    /// <summary>
    /// Acquires a PostgreSQL row-level lock (FOR UPDATE) inside an active transaction
    /// alongside xmin optimistic concurrency protection.
    /// </summary>
    Task<Event?> GetByIdForUpdateAsync(Guid id, CancellationToken cancellationToken = default);

    Task<(IReadOnlyList<Event> Items, int TotalCount)> GetPagedAsync(
        string? search,
        EventStatus? status,
        Guid? drlCategoryId,
        Guid? organizationId,
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Event>> GetByOrganizerAsync(
        Guid? organizationId,
        Guid creatorUserId,
        bool includeAllForAdmin,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Event>> GetPendingAsync(CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Event>> FindApprovedConflictsAsync(
        Guid excludeEventId,
        string locationName,
        DateTimeOffset startTime,
        DateTimeOffset endTime,
        CancellationToken cancellationToken = default);
}
