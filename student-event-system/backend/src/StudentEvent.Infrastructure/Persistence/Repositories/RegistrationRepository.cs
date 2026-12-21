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

    public async Task<Registration?> GetByIdWithDetailsAsync(
        Guid id,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(r => r.Event)
                .ThenInclude(e => e.Faculty)
            .Include(r => r.Student)
                .ThenInclude(s => s.Faculty)
            .Include(r => r.CheckIn)
                .ThenInclude(c => c!.VerifiedByUser)
            .Include(r => r.Feedback)
            .Include(r => r.Certificate)
            .FirstOrDefaultAsync(r => r.Id == id, cancellationToken);

    public async Task<Registration?> GetActiveByEventAndStudentAsync(
        Guid eventId,
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(r => r.Event)
                .ThenInclude(e => e.Faculty)
            .Include(r => r.CheckIn)
                .ThenInclude(c => c!.VerifiedByUser)
            .Include(r => r.Feedback)
            .Include(r => r.Certificate)
            .Include(r => r.AbsenceAppeal)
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
        CancellationToken cancellationToken = default)
    {
        var startUtc = startTime.ToUniversalTime();
        var endUtc = endTime.ToUniversalTime();
        return await DbSet
            .AsNoTracking()
            .AnyAsync(
                r => r.StudentId == studentId
                     && r.EventId != excludeEventId
                     && r.Status == RegistrationStatus.Confirmed
                     && r.Event.Status != EventStatus.Cancelled
                     && r.Event.StartTime < endUtc
                     && r.Event.EndTime > startUtc,
                cancellationToken);
    }

    public async Task<Registration?> GetByTicketCodeAsync(
        string ticketCode,
        CancellationToken cancellationToken = default)
    {
        var normalized = ticketCode.Trim();
        return await DbSet
            .Include(r => r.Event)
                .ThenInclude(e => e.Faculty)
            .Include(r => r.Student)
                .ThenInclude(s => s.Faculty)
            .Include(r => r.CheckIn)
                .ThenInclude(c => c!.VerifiedByUser)
            .FirstOrDefaultAsync(
                r => r.TicketCode != null && r.TicketCode.ToUpper() == normalized.ToUpper(),
                cancellationToken);
    }

    public async Task<Registration?> GetByEventAndStudentCodeAsync(
        Guid eventId,
        string studentCode,
        CancellationToken cancellationToken = default)
    {
        var normalized = studentCode.Trim().ToUpperInvariant();
        return await DbSet
            .Include(r => r.Event)
                .ThenInclude(e => e.Faculty)
            .Include(r => r.Student)
                .ThenInclude(s => s.Faculty)
            .Include(r => r.CheckIn)
                .ThenInclude(c => c!.VerifiedByUser)
            .Where(r => r.EventId == eventId &&
                        r.Student.StudentCode != null &&
                        r.Student.StudentCode.ToUpper() == normalized)
            .OrderByDescending(r => r.Status != RegistrationStatus.Cancelled)
            .ThenByDescending(r => r.RegisteredAt)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<Registration?> GetNextWaitlistedAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Where(r => r.EventId == eventId && r.Status == RegistrationStatus.Waitlisted)
            .OrderBy(r => r.RegisteredAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetWaitlistedFifoWithStudentsAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(r => r.Student)
            .Where(r => r.EventId == eventId && r.Status == RegistrationStatus.Waitlisted)
            .OrderBy(r => r.RegisteredAt)
            .ThenBy(r => r.Id)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetConfirmedOrWaitlistedWithStudentsAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(r => r.Student)
            .Where(r => r.EventId == eventId &&
                        (r.Status == RegistrationStatus.Confirmed || r.Status == RegistrationStatus.Waitlisted))
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetConfirmedByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Where(r => r.EventId == eventId && r.Status == RegistrationStatus.Confirmed)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetByStudentIdAsync(
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(r => r.Event)
                .ThenInclude(e => e.Faculty)
            .Include(r => r.CheckIn)
            .Include(r => r.Feedback)
            .Include(r => r.Certificate)
            .Include(r => r.AbsenceAppeal)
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
                .ThenInclude(c => c!.VerifiedByUser)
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

    public async Task<int> CountAttendedByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .CountAsync(
                r => r.EventId == eventId && r.Status == RegistrationStatus.Attended,
                cancellationToken);

    public async Task<int> CountActiveVipByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .CountAsync(
                r => r.EventId == eventId &&
                     r.Tier == TicketTier.Vip &&
                     (r.Status == RegistrationStatus.Confirmed || r.Status == RegistrationStatus.Attended),
                cancellationToken);

    public async Task<Dictionary<Guid, int>> CountActiveVipByEventIdsAsync(
        IReadOnlyCollection<Guid> eventIds,
        CancellationToken cancellationToken = default)
    {
        if (eventIds.Count == 0)
        {
            return new Dictionary<Guid, int>();
        }

        return await DbSet
            .AsNoTracking()
            .Where(r =>
                eventIds.Contains(r.EventId) &&
                r.Tier == TicketTier.Vip &&
                (r.Status == RegistrationStatus.Confirmed || r.Status == RegistrationStatus.Attended))
            .GroupBy(r => r.EventId)
            .Select(g => new { EventId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.EventId, x => x.Count, cancellationToken);
    }
}
