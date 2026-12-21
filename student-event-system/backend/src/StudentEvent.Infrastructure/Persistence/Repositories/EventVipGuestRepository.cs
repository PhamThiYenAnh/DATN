using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class EventVipGuestRepository : Repository<EventVipGuest>, IEventVipGuestRepository
{
    public EventVipGuestRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<EventVipGuest?> GetByIdWithDetailsAsync(
        Guid id,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(v => v.Event)
                .ThenInclude(e => e.Faculty)
            .Include(v => v.VerifiedByUser)
            .Include(v => v.CreatedByUser)
            .FirstOrDefaultAsync(v => v.Id == id, cancellationToken);

    public async Task<EventVipGuest?> GetByTicketCodeAsync(
        string ticketCode,
        CancellationToken cancellationToken = default)
    {
        var normalized = ticketCode.Trim().ToUpperInvariant();
        return await DbSet
            .Include(v => v.Event)
                .ThenInclude(e => e.Faculty)
            .Include(v => v.VerifiedByUser)
            .Include(v => v.CreatedByUser)
            .FirstOrDefaultAsync(
                v => v.TicketCode.ToUpper() == normalized,
                cancellationToken);
    }

    public async Task<EventVipGuest?> FindMatchForCheckInAsync(
        Guid eventId,
        string query,
        CancellationToken cancellationToken = default)
    {
        var trimmed = query.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            return null;
        }

        // 1. Exact TicketCode match (across any event so scanner can detect wrong-event VIP tickets)
        var upper = trimmed.ToUpperInvariant();
        var byCode = await DbSet
            .Include(v => v.Event)
                .ThenInclude(e => e.Faculty)
            .Include(v => v.VerifiedByUser)
            .FirstOrDefaultAsync(v => v.TicketCode.ToUpper() == upper, cancellationToken);
        if (byCode is not null)
        {
            return byCode;
        }

        // 2. Fallback within requested event by PhoneNumber or FullName
        var lower = trimmed.ToLowerInvariant();
        return await DbSet
            .Include(v => v.Event)
                .ThenInclude(e => e.Faculty)
            .Include(v => v.VerifiedByUser)
            .Where(v => v.EventId == eventId &&
                        ((v.PhoneNumber != null && v.PhoneNumber.ToLower() == lower) ||
                         v.FullName.ToLower().Contains(lower)))
            .OrderByDescending(v => v.Status != VipGuestStatus.Cancelled)
            .ThenBy(v => v.SeatLabel)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<EventVipGuest>> GetByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(v => v.VerifiedByUser)
            .Include(v => v.CreatedByUser)
            .Where(v => v.EventId == eventId)
            .OrderBy(v => v.Status == VipGuestStatus.Cancelled)
            .ThenBy(v => v.SeatLabel)
            .ThenBy(v => v.CreatedAt)
            .ToListAsync(cancellationToken);

    public async Task<int> CountActiveByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .CountAsync(
                v => v.EventId == eventId && v.Status != VipGuestStatus.Cancelled,
                cancellationToken);

    public async Task<Dictionary<Guid, int>> CountActiveByEventIdsAsync(
        IReadOnlyCollection<Guid> eventIds,
        CancellationToken cancellationToken = default)
    {
        if (eventIds.Count == 0)
        {
            return new Dictionary<Guid, int>();
        }

        return await DbSet
            .AsNoTracking()
            .Where(v => eventIds.Contains(v.EventId) && v.Status != VipGuestStatus.Cancelled)
            .GroupBy(v => v.EventId)
            .Select(g => new { EventId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.EventId, x => x.Count, cancellationToken);
    }
}
