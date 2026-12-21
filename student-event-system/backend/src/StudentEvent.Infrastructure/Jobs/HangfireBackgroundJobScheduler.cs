using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Certificates;
using StudentEvent.Infrastructure.Persistence;

namespace StudentEvent.Infrastructure.Jobs;

public class CertificateGenerationJob
{
    private readonly StudentEventDbContext _dbContext;
    private readonly ICertificatePdfService _pdfService;
    private readonly IConfiguration _configuration;
    private readonly ILogger<CertificateGenerationJob> _logger;

    public CertificateGenerationJob(
        StudentEventDbContext dbContext,
        ICertificatePdfService pdfService,
        IConfiguration configuration,
        ILogger<CertificateGenerationJob> logger)
    {
        _dbContext = dbContext;
        _pdfService = pdfService;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task GenerateAsync(Guid registrationId)
    {
        var cert = await _dbContext.Certificates
            .Include(c => c.Registration)
                .ThenInclude(r => r.Student)
                    .ThenInclude(s => s.Faculty)
            .Include(c => c.Registration)
                .ThenInclude(r => r.Event)
                    .ThenInclude(e => e.Faculty)
            .FirstOrDefaultAsync(c => c.RegistrationId == registrationId);

        if (cert is null)
        {
            return;
        }

        var baseUrl = _configuration["App:PublicBaseUrl"] ?? "http://localhost";
        var model = new CertificateRenderModel(
            cert.VerificationCode,
            cert.Registration.Student.FullName,
            cert.Registration.Student.StudentCode ?? "N/A",
            cert.Registration.Student.Faculty?.Name ?? "Trường Đại học Đại Nam",
            cert.Registration.Event.Title,
            cert.Registration.Event.Faculty?.Name ?? "Phòng Công tác Sinh viên - Đại học Đại Nam",
            cert.Registration.Event.StartTime,
            cert.IssuedAt,
            $"{baseUrl.TrimEnd('/')}/verify/{cert.VerificationCode}");

        var (relativeUrl, _) = await _pdfService.GenerateAndSaveAsync(model);
        cert.PdfUrl = relativeUrl;
        await _dbContext.SaveChangesAsync();

        _logger.LogInformation("Generated PDF certificate {Code} at {Url}.", cert.VerificationCode, relativeUrl);
    }
}

public class HangfireBackgroundJobScheduler : IBackgroundJobScheduler
{
    private readonly IBackgroundJobClient _jobClient;

    public HangfireBackgroundJobScheduler(IBackgroundJobClient jobClient)
    {
        _jobClient = jobClient;
    }

    public void ScheduleEventReminder(Guid eventId, DateTimeOffset runAtUtc)
    {
        _jobClient.Schedule<EventReminderJob>(
            job => job.SendReminderAsync(eventId, CancellationToken.None),
            runAtUtc);
    }

    public void EnqueueCertificateGeneration(Guid registrationId)
    {
        _jobClient.Enqueue<CertificateGenerationJob>(
            job => job.GenerateAsync(registrationId));
    }
}
