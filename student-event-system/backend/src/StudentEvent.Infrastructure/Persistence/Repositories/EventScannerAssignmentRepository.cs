using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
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
        CancellationToken cancellationToken = default)
    {
        var legacyAssigned = await DbSet.AsNoTracking().AnyAsync(
            a => a.EventId == eventId && a.ScannerUserId == scannerUserId,
            cancellationToken);
        if (legacyAssigned)
        {
            return true;
        }

        var staffPerms = await Context.EventStaffAssignments
            .AsNoTracking()
            .Where(a => a.EventId == eventId && a.UserId == scannerUserId)
            .Select(a => a.Permissions)
            .FirstOrDefaultAsync(cancellationToken);

        return (staffPerms & EventPermission.OperateScanner) == EventPermission.OperateScanner;
    }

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
        CancellationToken cancellationToken = default)
    {
        var legacyIds = await DbSet
            .AsNoTracking()
            .Where(a => a.ScannerUserId == scannerUserId)
            .Select(a => a.EventId)
            .ToListAsync(cancellationToken);

        var staffRows = await Context.EventStaffAssignments
            .AsNoTracking()
            .Where(a => a.UserId == scannerUserId)
            .Select(a => new { a.EventId, a.Permissions })
            .ToListAsync(cancellationToken);

        var staffIds = staffRows
            .Where(r => (r.Permissions & EventPermission.OperateScanner) == EventPermission.OperateScanner)
            .Select(r => r.EventId);

        return legacyIds.Concat(staffIds).Distinct().ToList();
    }
}
