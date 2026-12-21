using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Interfaces;

public interface IReputationLogRepository : IRepository<ReputationLog>
{
    Task<bool> ExistsAttendedBonusForRegistrationAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default);

    Task<ReputationLog?> GetPenaltyLogForRegistrationAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<ReputationLog>> GetByUserIdAsync(
        Guid userId,
        int take = 100,
        CancellationToken cancellationToken = default);
}

public interface IAbsenceAppealRepository : IRepository<AbsenceAppeal>
{
    Task<AbsenceAppeal?> GetByIdWithDetailsAsync(
        Guid id,
        CancellationToken cancellationToken = default);

    Task<AbsenceAppeal?> GetByIdForUpdateWithDetailsAsync(
        Guid id,
        CancellationToken cancellationToken = default);

    Task<AbsenceAppeal?> GetByRegistrationIdAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AbsenceAppeal>> GetFilteredAsync(
        AppealStatus? status,
        Guid? eventId,
        Guid? restrictToManagerUserId = null,
        CancellationToken cancellationToken = default,
        IReadOnlyCollection<Guid>? allowedEventIds = null);
}
