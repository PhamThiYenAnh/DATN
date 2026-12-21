using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Domain.Interfaces;

public interface IUserRepository : IRepository<User>
{
    Task<User?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default);
    Task<User?> GetByEmailAsync(string email, CancellationToken cancellationToken = default);
    Task<User?> GetByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default);
    Task<User?> GetByEmailOrStudentCodeAsync(string identifier, CancellationToken cancellationToken = default);
    Task<bool> ExistsByEmailAsync(string email, CancellationToken cancellationToken = default);
    Task<bool> ExistsByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default);
    Task<bool> ExistsByEmailExcludingAsync(string email, Guid excludeUserId, CancellationToken cancellationToken = default);
    Task<bool> ExistsByStudentCodeExcludingAsync(string studentCode, Guid excludeUserId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<User>> GetActiveByRoleAsync(UserRole role, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<User>> GetByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken = default);
    Task<(IReadOnlyList<User> Items, int TotalCount)> GetPagedAdminAsync(
        string? search,
        UserRole? role,
        Guid? facultyId,
        bool? isActive,
        int page,
        int pageSize,
        CancellationToken cancellationToken = default);
    Task<(HashSet<string> Emails, HashSet<string> StudentCodes)> GetExistingIdentifiersAsync(
        CancellationToken cancellationToken = default);
    Task<IReadOnlyList<User>> SearchActiveUsersAsync(
        string? query,
        int take = 15,
        CancellationToken cancellationToken = default);
}
