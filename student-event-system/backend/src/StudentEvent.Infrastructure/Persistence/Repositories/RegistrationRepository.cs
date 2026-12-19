using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class RegistrationRepository : Repository<Registration>, IRegistrationRepository
{
    public RegistrationRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<Registration?> GetActiveByEventAndStudentAsync(
        Guid eventId,
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(r => r.Event)
            .Include(r => r.CheckIn)
            .Include(r => r.Feedback)
            .Include(r => r.Certificate)
            .FirstOrDefaultAsync(
                r => r.EventId == eventId
                     && r.StudentId == studentId
                     && r.Status != RegistrationStatus.Cancelled,
                cancellationToken);

    public async Task<bool> HasOverlappingConfirmedEventAsync(
        Guid studentId,
        DateTimeOffset startTime,
        DateTimeOffset endTime,
        Guid excludeEventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .AnyAsync(
                r => r.StudentId == studentId
                     && r.EventId != excludeEventId
                     && r.Status == RegistrationStatus.Confirmed
                     && r.Event.StartTime < endTime
                     && r.Event.EndTime > startTime,
                cancellationToken);

    public async Task<Registration?> GetByTicketCodeAsync(
        string ticketCode,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(r => r.Event)
            .Include(r => r.Student)
            .Include(r => r.CheckIn)
            .FirstOrDefaultAsync(r => r.TicketCode == ticketCode, cancellationToken);

    public async Task<Registration?> GetNextWaitlistedAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Where(r => r.EventId == eventId && r.Status == RegistrationStatus.Waitlisted)
            .OrderBy(r => r.RegisteredAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetByStudentIdAsync(
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(r => r.Event)
            .Include(r => r.CheckIn)
            .Include(r => r.Feedback)
            .Include(r => r.Certificate)
            .Where(r => r.StudentId == studentId)
            .OrderByDescending(r => r.RegisteredAt)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetByEventIdAsync(
        Guid eventId,
        string? studentCodeSearch = null,
        CancellationToken cancellationToken = default)
    {
        var query = DbSet
            .AsNoTracking()
            .Include(r => r.Student)
                .ThenInclude(s => s.Faculty)
            .Include(r => r.CheckIn)
            .Where(r => r.EventId == eventId);

        if (!string.IsNullOrWhiteSpace(studentCodeSearch))
        {
            var term = studentCodeSearch.Trim().ToLower();
            query = query.Where(r =>
                (r.Student.StudentCode != null && r.Student.StudentCode.ToLower().Contains(term)) ||
                r.Student.FullName.ToLower().Contains(term) ||
                (r.TicketCode != null && r.TicketCode.ToLower().Contains(term)));
        }

        return await query
            .OrderBy(r => r.Status)
            .ThenBy(r => r.RegisteredAt)
            .ToListAsync(cancellationToken);
    }
}
