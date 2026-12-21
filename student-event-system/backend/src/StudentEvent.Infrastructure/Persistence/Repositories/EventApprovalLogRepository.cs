using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class EventApprovalLogRepository : Repository<EventApprovalLog>, IEventApprovalLogRepository
{
    public EventApprovalLogRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<IReadOnlyList<EventApprovalLog>> GetByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(x => x.ActorUser)
            .Where(x => x.EventId == eventId)
            .OrderBy(x => x.CreatedAt)
            .ToListAsync(cancellationToken);
}
