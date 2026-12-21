using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class SemesterRepository : Repository<Semester>, ISemesterRepository
{
    public SemesterRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<Semester?> GetByCodeAsync(string code, CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        return await DbSet.FirstOrDefaultAsync(s => s.Code.ToUpper() == normalized, cancellationToken);
    }

    public async Task<bool> ExistsByCodeAsync(
        string code,
        Guid? excludeId = null,
        CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        var query = DbSet.AsNoTracking().Where(s => s.Code.ToUpper() == normalized);
        if (excludeId.HasValue)
        {
            query = query.Where(s => s.Id != excludeId.Value);
        }

        return await query.AnyAsync(cancellationToken);
    }

    public async Task<Semester?> GetCurrentAsync(CancellationToken cancellationToken = default) =>
        await DbSet.FirstOrDefaultAsync(s => s.IsCurrent, cancellationToken);

    public async Task<Semester?> FindByDateAsync(DateTimeOffset utcDate, CancellationToken cancellationToken = default)
    {
        var target = utcDate.ToUniversalTime();
        return await DbSet
            .OrderByDescending(s => s.IsCurrent)
            .ThenByDescending(s => s.StartDate)
            .FirstOrDefaultAsync(s => s.StartDate <= target && s.EndDate >= target, cancellationToken);
    }

    public async Task<IReadOnlyList<Semester>> ListAllOrderedAsync(CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .OrderByDescending(s => s.IsCurrent)
            .ThenByDescending(s => s.StartDate)
            .ToListAsync(cancellationToken);

    public async Task ClearCurrentFlagAsync(Guid? excludeId = null, CancellationToken cancellationToken = default)
    {
        var query = DbSet.Where(s => s.IsCurrent);
        if (excludeId.HasValue)
        {
            query = query.Where(s => s.Id != excludeId.Value);
        }

        var currentItems = await query.ToListAsync(cancellationToken);
        foreach (var item in currentItems)
        {
            item.IsCurrent = false;
        }
    }
}

public class FacultyRepository : Repository<Faculty>, IFacultyRepository
{
    public FacultyRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<Faculty?> GetByCodeAsync(string code, CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        return await DbSet.FirstOrDefaultAsync(f => f.Code.ToUpper() == normalized, cancellationToken);
    }

    public async Task<bool> ExistsByCodeAsync(
        string code,
        Guid? excludeId = null,
        CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        var query = DbSet.AsNoTracking().Where(f => f.Code.ToUpper() == normalized);
        if (excludeId.HasValue)
        {
            query = query.Where(f => f.Id != excludeId.Value);
        }

        return await query.AnyAsync(cancellationToken);
    }

    public async Task<bool> HasDependenciesAsync(Guid facultyId, CancellationToken cancellationToken = default)
    {
        var hasUsers = await Context.Users.AsNoTracking().AnyAsync(u => u.FacultyId == facultyId, cancellationToken);
        if (hasUsers)
        {
            return true;
        }

        return await Context.Events.AsNoTracking().AnyAsync(e => e.FacultyId == facultyId, cancellationToken);
    }

    public async Task<IReadOnlyList<Faculty>> ListActiveOrderedAsync(CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Where(f => f.IsActive)
            .OrderBy(f => f.Code)
            .ToListAsync(cancellationToken);
}

public class DrlCategoryRepository : Repository<DrlCategory>, IDrlCategoryRepository
{
    public DrlCategoryRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<bool> ExistsByCodeAsync(
        string code,
        Guid? excludeId = null,
        CancellationToken cancellationToken = default)
    {
        var normalized = code.Trim().ToUpperInvariant();
        var query = DbSet.AsNoTracking().Where(c => c.Code.ToUpper() == normalized);
        if (excludeId.HasValue)
        {
            query = query.Where(c => c.Id != excludeId.Value);
        }

        return await query.AnyAsync(cancellationToken);
    }

    public async Task<bool> HasEventsAsync(Guid categoryId, CancellationToken cancellationToken = default) =>
        await Context.Events.AsNoTracking().AnyAsync(e => e.DrlCategoryId == categoryId, cancellationToken);
}
