using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class DrlQueryRepository : IDrlQueryRepository
{
    private readonly StudentEventDbContext _context;

    public DrlQueryRepository(StudentEventDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<DrlCategory>> GetAllCategoriesAsync(CancellationToken cancellationToken = default) =>
        await _context.DrlCategories.AsNoTracking().OrderBy(c => c.Code).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetAttendedByStudentAsync(
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await _context.Registrations
            .AsNoTracking()
            .Include(r => r.Event)
                .ThenInclude(e => e.DrlCategory)
            .Include(r => r.Event)
                .ThenInclude(e => e.Organization)
            .Include(r => r.CheckIn)
            .Include(r => r.Feedback)
            .Include(r => r.Certificate)
            .Where(r => r.StudentId == studentId && r.Status == RegistrationStatus.Attended)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Registration>> GetAttendedForExportAsync(
        Guid? eventId = null,
        CancellationToken cancellationToken = default)
    {
        var query = _context.Registrations
            .AsNoTracking()
            .Include(r => r.Student)
                .ThenInclude(s => s.Faculty)
            .Include(r => r.Event)
                .ThenInclude(e => e.DrlCategory)
            .Include(r => r.CheckIn)
            .Where(r => r.Status == RegistrationStatus.Attended);

        if (eventId.HasValue)
        {
            query = query.Where(r => r.EventId == eventId.Value);
        }

        return await query
            .OrderBy(r => r.Event.StartTime)
            .ThenBy(r => r.Student.StudentCode)
            .ToListAsync(cancellationToken);
    }
}

public class CertificateRepository : Repository<Certificate>, ICertificateRepository
{
    public CertificateRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<Certificate?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default) =>
        await DbSet
            .Include(c => c.Registration)
                .ThenInclude(r => r.Student)
                    .ThenInclude(s => s.Faculty)
            .Include(c => c.Registration)
                .ThenInclude(r => r.Event)
                    .ThenInclude(e => e.Organization)
            .FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

    public async Task<Certificate?> GetByRegistrationIdAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default) =>
        await DbSet.FirstOrDefaultAsync(c => c.RegistrationId == registrationId, cancellationToken);

    public async Task<Certificate?> GetByVerificationCodeAsync(
        string verificationCode,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(c => c.Registration)
                .ThenInclude(r => r.Student)
            .Include(c => c.Registration)
                .ThenInclude(r => r.Event)
                    .ThenInclude(e => e.Organization)
            .FirstOrDefaultAsync(c => c.VerificationCode == verificationCode, cancellationToken);

    public async Task<IReadOnlyList<Certificate>> GetByStudentIdAsync(
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet
            .AsNoTracking()
            .Include(c => c.Registration)
                .ThenInclude(r => r.Event)
                    .ThenInclude(e => e.Organization)
            .Where(c => c.Registration.StudentId == studentId)
            .OrderByDescending(c => c.IssuedAt)
            .ToListAsync(cancellationToken);
}

public class FeedbackRepository : Repository<Feedback>, IFeedbackRepository
{
    public FeedbackRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<bool> ExistsByRegistrationIdAsync(
        Guid registrationId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AnyAsync(f => f.RegistrationId == registrationId, cancellationToken);
}
