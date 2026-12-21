using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface IRefreshTokenRepository : IRepository<RefreshToken>
{
    Task<RefreshToken?> GetByTokenAsync(string token, CancellationToken cancellationToken = default);
    Task RevokeAllActiveByUserIdAsync(Guid userId, DateTimeOffset revokedAt, CancellationToken cancellationToken = default);
}
