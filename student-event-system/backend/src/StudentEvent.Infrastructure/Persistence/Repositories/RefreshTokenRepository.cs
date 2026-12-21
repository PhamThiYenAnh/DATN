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
            .FirstOrDefaultAsync(rt => rt.Token == token, cancellationToken);

    public async Task RevokeAllActiveByUserIdAsync(
        Guid userId,
        DateTimeOffset revokedAt,
        CancellationToken cancellationToken = default)
    {
        var revokedUtc = revokedAt.ToUniversalTime();
        var activeTokens = await DbSet
            .Where(rt => rt.UserId == userId && rt.RevokedAt == null && rt.ExpiresAt > revokedUtc)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAt = revokedUtc;
            token.UpdatedAt = revokedUtc;
        }
    }
}
