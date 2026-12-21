using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class SuspiciousCheckInLogRepository : Repository<SuspiciousCheckInLog>, ISuspiciousCheckInLogRepository
{
    public SuspiciousCheckInLogRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<IReadOnlyList<SuspiciousCheckInLog>> GetByEventIdWithStudentsAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(s => s.Student)
                .ThenInclude(u => u.Faculty)
            .Where(s => s.EventId == eventId)
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync(cancellationToken);
}
