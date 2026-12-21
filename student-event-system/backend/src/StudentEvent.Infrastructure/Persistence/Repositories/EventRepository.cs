using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class EventRepository : Repository<Event>, IEventRepository
{
    public EventRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<Event?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(e => e.Faculty)
            .Include(e => e.DrlCategory)
            .Include(e => e.Semester)
            .Include(e => e.ManagerUser)
            .Include(e => e.ScannerAssignments)
                .ThenInclude(a => a.ScannerUser)
            .Include(e => e.StaffAssignments)
                .ThenInclude(a => a.User)
            .FirstOrDefaultAsync(e => e.Id == id, cancellationToken);

    public async Task<Event?> GetByIdForUpdateAsync(Guid id, CancellationToken cancellationToken = default)
    {
        if (Context.Database.IsRelational())
        {
            var rows = await DbSet
                .FromSqlInterpolated($"SELECT *, xmin FROM events WHERE \"Id\" = {id} FOR UPDATE")
                .ToListAsync(cancellationToken);

            return rows.FirstOrDefault();
        }

        return await DbSet.FirstOrDefaultAsync(e => e.Id == id, cancellationToken);
    }

    public async Task<(IReadOnlyList<Event> Items, int TotalCount)> GetPagedAsync(
        string? search,
        IReadOnlyCollection<EventStatus>? allowedStatuses,
        Guid? drlCategoryId,
        Guid? facultyId,
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        int page,
        int pageSize,
        Guid? restrictNonPublicToManagerId = null,
        CancellationToken cancellationToken = default)
    {
        var query = DbSet
            .AsNoTracking()
            .Include(e => e.Faculty)
            .Include(e => e.DrlCategory)
            .Include(e => e.Semester)
            .Include(e => e.ManagerUser)
            .Include(e => e.ScannerAssignments)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(e =>
                e.Title.ToLower().Contains(term) ||
                e.LocationName.ToLower().Contains(term) ||
                e.Faculty.Name.ToLower().Contains(term) ||
                e.ManagerUser.FullName.ToLower().Contains(term));
        }

        if (allowedStatuses is { Count: > 0 })
        {
            query = query.Where(e => allowedStatuses.Contains(e.Status));
        }

        if (restrictNonPublicToManagerId.HasValue)
        {
            var managerId = restrictNonPublicToManagerId.Value;
            query = query.Where(e =>
                e.Status == EventStatus.Approved ||
                e.Status == EventStatus.Completed ||
                e.ManagerUserId == managerId);
        }

        if (drlCategoryId.HasValue)
        {
            query = query.Where(e => e.DrlCategoryId == drlCategoryId.Value);
        }

        if (facultyId.HasValue)
        {
            query = query.Where(e => e.FacultyId == facultyId.Value);
        }

        if (fromDate.HasValue)
        {
            var fromUtc = fromDate.Value.ToUniversalTime();
            query = query.Where(e => e.StartTime >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toUtc = toDate.Value.ToUniversalTime();
            query = query.Where(e => e.StartTime <= toUtc);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .OrderBy(e => e.StartTime)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return (items, totalCount);
    }

    public async Task<IReadOnlyList<Event>> GetManagedEventsAsync(
        Guid actorUserId,
        bool includeAllForAdmin,
        CancellationToken cancellationToken = default)
    {
        var query = DbSet
            .AsNoTracking()
            .Include(e => e.Faculty)
            .Include(e => e.DrlCategory)
            .Include(e => e.Semester)
            .Include(e => e.ManagerUser)
            .Include(e => e.ScannerAssignments)
            .Include(e => e.StaffAssignments)
            .AsQueryable();

        if (!includeAllForAdmin)
        {
            query = query.Where(e =>
                e.ManagerUserId == actorUserId ||
                e.StaffAssignments.Any(a => a.UserId == actorUserId && a.Permissions != EventPermission.None));
        }

        return await query
            .OrderByDescending(e => e.CreatedAt)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Event>> GetAssignedForScannerAsync(
        Guid scannerUserId,
        CancellationToken cancellationToken = default)
    {
        var staffRows = await Context.EventStaffAssignments
            .AsNoTracking()
            .Where(a => a.UserId == scannerUserId)
            .Select(a => new { a.EventId, a.Permissions })
            .ToListAsync(cancellationToken);

        var staffScannerEventIds = staffRows
            .Where(r => (r.Permissions & EventPermission.OperateScanner) == EventPermission.OperateScanner)
            .Select(r => r.EventId)
            .ToHashSet();

        return await DbSet
            .AsNoTracking()
            .Include(e => e.Faculty)
            .Include(e => e.DrlCategory)
            .Include(e => e.Semester)
            .Include(e => e.ManagerUser)
            .Include(e => e.ScannerAssignments)
            .Where(e =>
                e.ScannerAssignments.Any(a => a.ScannerUserId == scannerUserId) ||
                staffScannerEventIds.Contains(e.Id))
            .OrderBy(e => e.StartTime)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Event>> GetPendingAsync(CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(e => e.Faculty)
            .Include(e => e.DrlCategory)
            .Include(e => e.Semester)
            .Include(e => e.ManagerUser)
            .Include(e => e.ScannerAssignments)
            .Where(e => e.Status == EventStatus.Pending)
            .OrderBy(e => e.StartTime)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Event>> FindApprovedConflictsAsync(
        Guid excludeEventId,
        string locationName,
        DateTimeOffset startTime,
        DateTimeOffset endTime,
        CancellationToken cancellationToken = default)
    {
        var normalizedLoc = locationName.Trim().ToLower();
        var startUtc = startTime.ToUniversalTime();
        var endUtc = endTime.ToUniversalTime();
        return await DbSet
            .AsNoTracking()
            .Where(e =>
                e.Id != excludeEventId &&
                e.Status == EventStatus.Approved &&
                e.LocationName.ToLower() == normalizedLoc &&
                e.StartTime < endUtc &&
                e.EndTime > startUtc)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Event>> GetApprovedOpenForRegistrationAsync(
        DateTimeOffset utcNow,
        CancellationToken cancellationToken = default)
    {
        var targetUtc = utcNow.ToUniversalTime();
        return await DbSet
            .AsNoTracking()
            .Include(e => e.Faculty)
            .Include(e => e.DrlCategory)
            .Include(e => e.Semester)
            .Include(e => e.ManagerUser)
            .Include(e => e.ScannerAssignments)
            .Where(e => e.Status == EventStatus.Approved && e.RegistrationDeadline > targetUtc)
            .OrderBy(e => e.StartTime)
            .ToListAsync(cancellationToken);
    }
}
