using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class EventScannerAssignmentRepository : Repository<EventScannerAssignment>, IEventScannerAssignmentRepository
{
    public EventScannerAssignmentRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<bool> IsAssignedAsync(
        Guid eventId,
        Guid scannerUserId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AsNoTracking().AnyAsync(
            a => a.EventId == eventId && a.ScannerUserId == scannerUserId,
            cancellationToken);

    public async Task<IReadOnlyList<EventScannerAssignment>> GetByEventIdWithScannerAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(a => a.ScannerUser)
            .Where(a => a.EventId == eventId)
            .OrderBy(a => a.CreatedAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Guid>> GetAssignedEventIdsAsync(
        Guid scannerUserId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Where(a => a.ScannerUserId == scannerUserId)
            .Select(a => a.EventId)
            .ToListAsync(cancellationToken);
}
