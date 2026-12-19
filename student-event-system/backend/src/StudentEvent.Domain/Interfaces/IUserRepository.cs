using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface IUserRepository : IRepository<User>
{
    Task<User?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default);
    Task<User?> GetByEmailAsync(string email, CancellationToken cancellationToken = default);
    Task<User?> GetByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default);
    Task<User?> GetByEmailOrStudentCodeAsync(string identifier, CancellationToken cancellationToken = default);
    Task<bool> ExistsByEmailAsync(string email, CancellationToken cancellationToken = default);
    Task<bool> ExistsByStudentCodeAsync(string studentCode, CancellationToken cancellationToken = default);
}
