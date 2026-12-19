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
        await DbSet.FirstOrDefaultAsync(c => c.RegistrationId == registrationId, cancellationToken);
}
