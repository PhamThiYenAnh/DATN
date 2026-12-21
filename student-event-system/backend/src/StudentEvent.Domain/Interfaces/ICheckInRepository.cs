using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface ICheckInRepository : IRepository<CheckIn>
{
    Task<CheckIn?> GetByRegistrationIdAsync(Guid registrationId, CancellationToken cancellationToken = default);

    Task<CheckIn?> FindByEventAndDeviceOtherStudentAsync(
        Guid eventId,
        string deviceFingerprintHash,
        Guid excludeStudentId,
        CancellationToken cancellationToken = default);
}
