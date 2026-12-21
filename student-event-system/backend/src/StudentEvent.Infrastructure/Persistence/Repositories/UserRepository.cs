using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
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
            .FirstOrDefaultAsync(u => u.Id == id, cancellationToken);

    public async Task<User?> GetByEmailAsync(string email, CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(u => u.Faculty)
            .FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

    public async Task<User?> GetByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(u => u.Faculty)
            .FirstOrDefaultAsync(u => u.StudentCode == studentCode, cancellationToken);

    public async Task<User?> GetByEmailOrStudentCodeAsync(string identifier, CancellationToken cancellationToken = default)
    {
        var lower = identifier.Trim().ToLowerInvariant();
        var upper = identifier.Trim().ToUpperInvariant();

        return await DbSet
            .Include(u => u.Faculty)
            .FirstOrDefaultAsync(
                u => u.Email == lower || (u.StudentCode != null && u.StudentCode == upper),
                cancellationToken);
    }

    public async Task<bool> ExistsByEmailAsync(string email, CancellationToken cancellationToken = default) =>
        await DbSet.AnyAsync(u => u.Email == email, cancellationToken);

    public async Task<bool> ExistsByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default) =>
        await DbSet.AnyAsync(u => u.StudentCode == studentCode, cancellationToken);

    public async Task<bool> ExistsByEmailExcludingAsync(
        string email,
        Guid excludeUserId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AnyAsync(u => u.Email == email && u.Id != excludeUserId, cancellationToken);

    public async Task<bool> ExistsByStudentCodeExcludingAsync(
        string studentCode,
        Guid excludeUserId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AnyAsync(u => u.StudentCode == studentCode && u.Id != excludeUserId, cancellationToken);

    public async Task<IReadOnlyList<User>> GetActiveByRoleAsync(
        UserRole role,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(u => u.Faculty)
            .Where(u => u.Role == role && u.IsActive)
            .OrderBy(u => u.FullName)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<User>> GetByIdsAsync(
        IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(u => u.Faculty)
            .Where(u => ids.Contains(u.Id))
            .ToListAsync(cancellationToken);

    public async Task<(IReadOnlyList<User> Items, int TotalCount)> GetPagedAdminAsync(
        string? search,
        UserRole? role,
        Guid? facultyId,
        bool? isActive,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default)
    {
        var query = DbSet
            .AsNoTracking()
            .Include(u => u.Faculty)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(u =>
                u.FullName.ToLower().Contains(term) ||
                u.Email.ToLower().Contains(term) ||
                (u.StudentCode != null && u.StudentCode.ToLower().Contains(term)));
        }

        if (role.HasValue)
        {
            query = query.Where(u => u.Role == role.Value);
        }

        if (facultyId.HasValue)
        {
            query = query.Where(u => u.FacultyId == facultyId.Value);
        }

        if (isActive.HasValue)
        {
            query = query.Where(u => u.IsActive == isActive.Value);
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(u => u.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return (items, totalCount);
    }

    public async Task<(HashSet<string> Emails, HashSet<string> StudentCodes)> GetExistingIdentifiersAsync(
        CancellationToken cancellationToken = default)
    {
        var raw = await DbSet
            .AsNoTracking()
            .Select(u => new { u.Email, u.StudentCode })
            .ToListAsync(cancellationToken);

        var emails = new HashSet<string>(
            raw.Select(x => x.Email.ToLowerInvariant()),
            StringComparer.OrdinalIgnoreCase);

        var studentCodes = new HashSet<string>(
            raw.Where(x => !string.IsNullOrWhiteSpace(x.StudentCode))
                .Select(x => x.StudentCode!.ToUpperInvariant()),
            StringComparer.OrdinalIgnoreCase);

        return (emails, studentCodes);
    }

    public async Task<IReadOnlyList<User>> SearchActiveUsersAsync(
        string? query,
        int take = 15,
        CancellationToken cancellationToken = default)
    {
        var limit = Math.Clamp(take, 1, 50);
        var q = DbSet
            .AsNoTracking()
            .Include(u => u.Faculty)
            .Where(u => u.IsActive);

        if (!string.IsNullOrWhiteSpace(query))
        {
            var term = query.Trim().ToLower();
            q = q.Where(u =>
                u.FullName.ToLower().Contains(term) ||
                u.Email.ToLower().Contains(term) ||
                (u.StudentCode != null && u.StudentCode.ToLower().Contains(term)));
        }

        return await q
            .OrderBy(u => u.Role)
            .ThenBy(u => u.FullName)
            .Take(limit)
            .ToListAsync(cancellationToken);
    }
}
