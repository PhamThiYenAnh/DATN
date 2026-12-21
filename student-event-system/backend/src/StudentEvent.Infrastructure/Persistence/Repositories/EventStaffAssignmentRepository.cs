using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class EventStaffAssignmentRepository : Repository<EventStaffAssignment>, IEventStaffAssignmentRepository
{
    public EventStaffAssignmentRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<EventStaffAssignment?> GetByEventAndUserAsync(
        Guid eventId,
        Guid userId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(a => a.User)
                .ThenInclude(u => u.Faculty)
            .Include(a => a.AssignedByUser)
            .FirstOrDefaultAsync(a => a.EventId == eventId && a.UserId == userId, cancellationToken);

    public async Task<IReadOnlyList<EventStaffAssignment>> GetByEventIdWithUsersAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(a => a.User)
                .ThenInclude(u => u.Faculty)
            .Include(a => a.AssignedByUser)
            .Where(a => a.EventId == eventId)
            .OrderBy(a => a.CreatedAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<EventStaffAssignment>> GetByUserIdWithEventsAsync(
        Guid userId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(a => a.Event)
                .ThenInclude(e => e.Faculty)
            .Include(a => a.Event)
                .ThenInclude(e => e.DrlCategory)
            .Include(a => a.Event)
                .ThenInclude(e => e.Semester)
            .Include(a => a.Event)
                .ThenInclude(e => e.ManagerUser)
            .Include(a => a.Event)
                .ThenInclude(e => e.ScannerAssignments)
            .Where(a => a.UserId == userId && a.Permissions != EventPermission.None)
            .OrderByDescending(a => a.Event.StartTime)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Guid>> GetEventIdsWithPermissionAsync(
        Guid userId,
        EventPermission permission,
        CancellationToken cancellationToken = default)
    {
        var rows = await DbSet
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .Select(a => new { a.EventId, a.Permissions })
            .ToListAsync(cancellationToken);

        return rows
            .Where(r => (r.Permissions & permission) == permission)
            .Select(r => r.EventId)
            .Distinct()
            .ToList();
    }

    public async Task<bool> HasPermissionAsync(
        Guid eventId,
        Guid userId,
        EventPermission permission,
        CancellationToken cancellationToken = default)
    {
        var perms = await DbSet
            .AsNoTracking()
            .Where(a => a.EventId == eventId && a.UserId == userId)
            .Select(a => a.Permissions)
            .FirstOrDefaultAsync(cancellationToken);

        return (perms & permission) == permission;
    }
}
