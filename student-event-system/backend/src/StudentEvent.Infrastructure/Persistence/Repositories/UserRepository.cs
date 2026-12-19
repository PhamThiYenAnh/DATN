using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class UserRepository : Repository<User>, IUserRepository
{
    public UserRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<User?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(u => u.Faculty)
            .Include(u => u.Organization)
            .FirstOrDefaultAsync(u => u.Id == id, cancellationToken);

    public async Task<User?> GetByEmailAsync(string email, CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(u => u.Faculty)
            .Include(u => u.Organization)
            .FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

    public async Task<User?> GetByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(u => u.Faculty)
            .Include(u => u.Organization)
            .FirstOrDefaultAsync(u => u.StudentCode == studentCode, cancellationToken);

    public async Task<User?> GetByEmailOrStudentCodeAsync(string identifier, CancellationToken cancellationToken = default)
    {
        var lower = identifier.Trim().ToLowerInvariant();
        var upper = identifier.Trim().ToUpperInvariant();

        return await DbSet
            .Include(u => u.Faculty)
            .Include(u => u.Organization)
            .FirstOrDefaultAsync(
                u => u.Email == lower || (u.StudentCode != null && u.StudentCode == upper),
                cancellationToken);
    }

    public async Task<bool> ExistsByEmailAsync(string email, CancellationToken cancellationToken = default) =>
        await DbSet.AnyAsync(u => u.Email == email, cancellationToken);

    public async Task<bool> ExistsByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default) =>
        await DbSet.AnyAsync(u => u.StudentCode == studentCode, cancellationToken);
}
