using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class RefreshTokenRepository : Repository<RefreshToken>, IRefreshTokenRepository
{
    public RefreshTokenRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<RefreshToken?> GetByTokenAsync(string token, CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(rt => rt.User)
                .ThenInclude(u => u.Faculty)
            .Include(rt => rt.User)
                .ThenInclude(u => u.Organization)
            .FirstOrDefaultAsync(rt => rt.Token == token, cancellationToken);
}
