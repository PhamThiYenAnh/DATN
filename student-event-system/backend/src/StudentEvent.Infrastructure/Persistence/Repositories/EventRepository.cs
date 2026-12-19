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
            .Include(e => e.Organization)
            .Include(e => e.DrlCategory)
            .FirstOrDefaultAsync(e => e.Id == id, cancellationToken);

    public async Task<Event?> GetByIdForUpdateAsync(Guid id, CancellationToken cancellationToken = default)
    {
        if (Context.Database.IsRelational())
        {
            return await DbSet
                .FromSqlInterpolated($"SELECT * FROM events WHERE \"Id\" = {id} FOR UPDATE")
                .FirstOrDefaultAsync(cancellationToken);
        }

        return await DbSet.FirstOrDefaultAsync(e => e.Id == id, cancellationToken);
    }

    public async Task<(IReadOnlyList<Event> Items, int TotalCount)> GetPagedAsync(
        string? search,
        EventStatus? status,
        Guid? drlCategoryId,
        Guid? organizationId,
        DateTimeOffset? fromDate,
        DateTimeOffset? toDate,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var query = DbSet
            .AsNoTracking()
            .Include(e => e.Organization)
            .Include(e => e.DrlCategory)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(e =>
                e.Title.ToLower().Contains(term) ||
                e.LocationName.ToLower().Contains(term) ||
                e.Organization.Name.ToLower().Contains(term));
        }

        if (status.HasValue)
        {
            query = query.Where(e => e.Status == status.Value);
        }

        if (drlCategoryId.HasValue)
        {
            query = query.Where(e => e.DrlCategoryId == drlCategoryId.Value);
        }

        if (organizationId.HasValue)
        {
            query = query.Where(e => e.OrganizationId == organizationId.Value);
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

    public async Task<IReadOnlyList<Event>> GetByOrganizerAsync(
        Guid? organizationId,
        Guid creatorUserId,
        bool includeAllForAdmin,
        CancellationToken cancellationToken = default)
    {
        var query = DbSet
            .AsNoTracking()
            .Include(e => e.Organization)
            .Include(e => e.DrlCategory)
            .AsQueryable();

        if (!includeAllForAdmin)
        {
            query = query.Where(e =>
                e.CreatedByUserId == creatorUserId ||
                (organizationId.HasValue && e.OrganizationId == organizationId.Value));
        }

        return await query
            .OrderByDescending(e => e.CreatedAt)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Event>> GetPendingAsync(CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(e => e.Organization)
            .Include(e => e.DrlCategory)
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
        return await DbSet
            .AsNoTracking()
            .Where(e =>
                e.Id != excludeEventId &&
                e.Status == EventStatus.Approved &&
                e.LocationName.ToLower() == normalizedLoc &&
                e.StartTime < endTime &&
                e.EndTime > startTime)
            .ToListAsync(cancellationToken);
    }
}
