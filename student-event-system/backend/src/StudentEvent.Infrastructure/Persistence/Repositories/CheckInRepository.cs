using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class CheckInRepository : Repository<CheckIn>, ICheckInRepository
{
    public CheckInRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<CheckIn?> GetByRegistrationIdAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(c => c.VerifiedByUser)
            .FirstOrDefaultAsync(c => c.RegistrationId == registrationId, cancellationToken);

    public async Task<CheckIn?> FindByEventAndDeviceOtherStudentAsync(
        Guid eventId,
        string deviceFingerprintHash,
        Guid excludeStudentId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(c => c.Registration)
            .FirstOrDefaultAsync(
                c => c.EventId == eventId
                     && c.DeviceFingerprintHash == deviceFingerprintHash
                     && c.Registration.StudentId != excludeStudentId,
                cancellationToken);
}
