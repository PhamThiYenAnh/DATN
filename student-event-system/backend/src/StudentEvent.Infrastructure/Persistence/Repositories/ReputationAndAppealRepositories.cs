using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class ReputationLogRepository : Repository<ReputationLog>, IReputationLogRepository
{
    public ReputationLogRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<bool> ExistsAttendedBonusForRegistrationAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AsNoTracking().AnyAsync(
            x => x.RegistrationId == registrationId && x.ReasonType == ReputationReasonType.AttendedBonus,
            cancellationToken);

    public async Task<ReputationLog?> GetPenaltyLogForRegistrationAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Where(x => x.RegistrationId == registrationId &&
                        (x.ReasonType == ReputationReasonType.NoShowPenalty ||
                         x.ReasonType == ReputationReasonType.IncompleteCheckOutPenalty))
            .OrderByDescending(x => x.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<ReputationLog>> GetByUserIdAsync(
        Guid userId,
        int take = 100,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(x => x.Event)
            .Where(x => x.UserId == userId)
            .OrderByDescending(x => x.CreatedAt)
            .Take(take)
            .ToListAsync(cancellationToken);
}

public class AbsenceAppealRepository : Repository<AbsenceAppeal>, IAbsenceAppealRepository
{
    public AbsenceAppealRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<AbsenceAppeal?> GetByIdWithDetailsAsync(
        Guid id,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(a => a.Registration)
                .ThenInclude(r => r.Event)
                    .ThenInclude(e => e.Faculty)
            .Include(a => a.Registration)
                .ThenInclude(r => r.CheckIn)
            .Include(a => a.Student)
                .ThenInclude(s => s.Faculty)
            .Include(a => a.ReviewedByUser)
            .FirstOrDefaultAsync(a => a.Id == id, cancellationToken);

    public async Task<AbsenceAppeal?> GetByIdForUpdateWithDetailsAsync(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        if (Context.Database.IsRelational())
        {
            await Context.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM absence_appeals WHERE \"Id\" = {id} FOR UPDATE",
                cancellationToken);
        }

        return await GetByIdWithDetailsAsync(id, cancellationToken);
    }

    public async Task<AbsenceAppeal?> GetByRegistrationIdAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.RegistrationId == registrationId, cancellationToken);

    public async Task<IReadOnlyList<AbsenceAppeal>> GetFilteredAsync(
        AppealStatus? status,
        Guid? eventId,
        Guid? restrictToManagerUserId = null,
        CancellationToken cancellationToken = default,
        IReadOnlyCollection<Guid>? allowedEventIds = null)
    {
        var query = DbSet
            .AsNoTracking()
            .Include(a => a.Registration)
                .ThenInclude(r => r.Event)
                    .ThenInclude(e => e.Faculty)
            .Include(a => a.Student)
                .ThenInclude(s => s.Faculty)
            .Include(a => a.ReviewedByUser)
            .AsQueryable();

        if (status.HasValue)
        {
            query = query.Where(a => a.Status == status.Value);
        }

        if (eventId.HasValue)
        {
            query = query.Where(a => a.Registration.EventId == eventId.Value);
        }

        if (allowedEventIds is not null)
        {
            if (allowedEventIds.Count == 0)
            {
                return Array.Empty<AbsenceAppeal>();
            }

            query = query.Where(a => allowedEventIds.Contains(a.Registration.EventId));
        }
        else if (restrictToManagerUserId.HasValue)
        {
            var managerId = restrictToManagerUserId.Value;
            query = query.Where(a => a.Registration.Event.ManagerUserId == managerId);
        }

        return await query
            .OrderByDescending(a => a.CreatedAt)
            .ToListAsync(cancellationToken);
    }
}
