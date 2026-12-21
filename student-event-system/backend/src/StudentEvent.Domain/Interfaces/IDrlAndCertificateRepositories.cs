using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface IDrlQueryRepository
{
    Task<IReadOnlyList<DrlCategory>> GetAllCategoriesAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Semester>> GetAllSemestersAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Registration>> GetAttendedByStudentAsync(
        Guid studentId,
        Guid? semesterId = null,
        CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Registration>> GetAttendedForExportAsync(
        Guid? eventId = null,
        Guid? semesterId = null,
        Guid? facultyId = null,
        CancellationToken cancellationToken = default);
}

public interface ICertificateRepository : IRepository<Certificate>
{
    Task<Certificate?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Certificate?> GetByRegistrationIdAsync(Guid registrationId, CancellationToken cancellationToken = default);
    Task<Certificate?> GetByVerificationCodeAsync(string verificationCode, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Certificate>> GetByStudentIdAsync(Guid studentId, CancellationToken cancellationToken = default);
}

public interface IFeedbackRepository : IRepository<Feedback>
{
    Task<bool> ExistsByRegistrationIdAsync(Guid registrationId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Feedback>> GetByEventIdWithStudentAsync(Guid eventId, CancellationToken cancellationToken = default);
}
