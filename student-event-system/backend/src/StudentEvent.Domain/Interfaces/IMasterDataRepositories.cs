using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface ISemesterRepository : IRepository<Semester>
{
    Task<Semester?> GetByCodeAsync(string code, CancellationToken cancellationToken = default);
    Task<bool> ExistsByCodeAsync(string code, Guid? excludeId = null, CancellationToken cancellationToken = default);
    Task<Semester?> GetCurrentAsync(CancellationToken cancellationToken = default);
    Task<Semester?> FindByDateAsync(DateTimeOffset utcDate, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Semester>> ListAllOrderedAsync(CancellationToken cancellationToken = default);
    Task ClearCurrentFlagAsync(Guid? excludeId = null, CancellationToken cancellationToken = default);
}

public interface IFacultyRepository : IRepository<Faculty>
{
    Task<Faculty?> GetByCodeAsync(string code, CancellationToken cancellationToken = default);
    Task<bool> ExistsByCodeAsync(string code, Guid? excludeId = null, CancellationToken cancellationToken = default);
    Task<bool> HasDependenciesAsync(Guid facultyId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Faculty>> ListActiveOrderedAsync(CancellationToken cancellationToken = default);
}

public interface IDrlCategoryRepository : IRepository<DrlCategory>
{
    Task<bool> ExistsByCodeAsync(string code, Guid? excludeId = null, CancellationToken cancellationToken = default);
    Task<bool> HasEventsAsync(Guid categoryId, CancellationToken cancellationToken = default);
}
