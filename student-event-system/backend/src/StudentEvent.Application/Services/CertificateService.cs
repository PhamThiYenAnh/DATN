using System.Security.Cryptography;
using System.Text.Json;
using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Certificates;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface ICertificateService
{
    Task<FeedbackResultDto> SubmitFeedbackAndIssueCertificateAsync(
        Guid studentId,
        Guid eventId,
        SubmitFeedbackRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CertificateDto>> GetMyCertificatesAsync(
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<(byte[] PdfBytes, string FileName)> DownloadCertificatePdfAsync(
        Guid certificateId,
        Guid actorUserId,
        UserRole actorRole,
        string publicVerifyBaseUrl,
        CancellationToken cancellationToken = default);

    Task<PublicCertificateVerificationDto> VerifyPublicAsync(
        string verificationCode,
        CancellationToken cancellationToken = default);
}

public class CertificateService : ICertificateService
{
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IFeedbackRepository _feedbackRepository;
    private readonly ICertificateRepository _certificateRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IBackgroundJobScheduler _jobScheduler;
    private readonly ICertificatePdfService _pdfService;
    private readonly IFileStorageService _fileStorageService;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<SubmitFeedbackRequest> _feedbackValidator;

    public CertificateService(
        IRegistrationRepository registrationRepository,
        IFeedbackRepository feedbackRepository,
        ICertificateRepository certificateRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IBackgroundJobScheduler jobScheduler,
        ICertificatePdfService pdfService,
        IFileStorageService fileStorageService,
        IDateTimeProvider clock,
        IValidator<SubmitFeedbackRequest> feedbackValidator)
    {
        _registrationRepository = registrationRepository;
        _feedbackRepository = feedbackRepository;
        _certificateRepository = certificateRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _jobScheduler = jobScheduler;
        _pdfService = pdfService;
        _fileStorageService = fileStorageService;
        _clock = clock;
        _feedbackValidator = feedbackValidator;
    }

    public async Task<FeedbackResultDto> SubmitFeedbackAndIssueCertificateAsync(
        Guid studentId,
        Guid eventId,
        SubmitFeedbackRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_feedbackValidator, request, cancellationToken);

        var registration = await _registrationRepository.GetActiveByEventAndStudentAsync(eventId, studentId, cancellationToken)
            ?? throw new NotFoundException("Bạn chưa đăng ký sự kiện này.", "REGISTRATION_NOT_FOUND");

        if (registration.Status != RegistrationStatus.Attended)
        {
            throw new ConflictException(
                "Chỉ sinh viên đã hoàn thành điểm danh (Attended) mới có thể gửi đánh giá và nhận chứng nhận.",
                "NOT_ATTENDED");
        }

        if (await _feedbackRepository.ExistsByRegistrationIdAsync(registration.Id, cancellationToken))
        {
            throw new ConflictException("Bạn đã gửi đánh giá cho sự kiện này trước đó.", "ALREADY_REVIEWED");
        }

        var surveyJson = request.SurveyAnswers is { Count: > 0 }
            ? JsonSerializer.Serialize(request.SurveyAnswers)
            : null;

        var feedback = new Feedback
        {
            RegistrationId = registration.Id,
            Rating = request.Rating,
            Comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim(),
            SurveyAnswers = surveyJson
        };

        await _feedbackRepository.AddAsync(feedback, cancellationToken);

        var certificate = await _certificateRepository.GetByRegistrationIdAsync(registration.Id, cancellationToken);
        if (certificate is null)
        {
            var code = GenerateVerificationCode();
            certificate = new Certificate
            {
                RegistrationId = registration.Id,
                VerificationCode = code,
                PdfUrl = string.Empty,
                IssuedAt = _clock.UtcNow
            };
            await _certificateRepository.AddAsync(certificate, cancellationToken);

            await _notificationRepository.AddAsync(new Notification
            {
                UserId = studentId,
                Title = "Chứng nhận điện tử đã sẵn sàng!",
                Content = $"Cảm ơn bạn đã đánh giá sự kiện \"{registration.Event?.Title}\". Mã xác thực chứng nhận: {code}.",
                Type = NotificationType.CertificateIssued,
                ReferenceUrl = "/student/certificates"
            }, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        // Enqueue Hangfire background PDF rendering
        _jobScheduler.EnqueueCertificateGeneration(registration.Id);

        return new FeedbackResultDto(
            feedback.Id,
            registration.Id,
            feedback.Rating,
            feedback.Comment,
            certificate.Id,
            certificate.VerificationCode,
            certificate.IssuedAt);
    }

    public async Task<IReadOnlyList<CertificateDto>> GetMyCertificatesAsync(
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        var items = await _certificateRepository.GetByStudentIdAsync(studentId, cancellationToken);
        return items.Select(c => new CertificateDto(
            c.Id,
            c.RegistrationId,
            c.Registration.EventId,
            c.Registration.Event.Title,
            c.Registration.Event.Organization?.Name ?? string.Empty,
            c.Registration.Event.StartTime,
            c.VerificationCode,
            c.PdfUrl,
            c.IssuedAt)).ToList();
    }

    public async Task<(byte[] PdfBytes, string FileName)> DownloadCertificatePdfAsync(
        Guid certificateId,
        Guid actorUserId,
        UserRole actorRole,
        string publicVerifyBaseUrl,
        CancellationToken cancellationToken = default)
    {
        var cert = await _certificateRepository.GetByIdWithDetailsAsync(certificateId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy chứng nhận.", "CERTIFICATE_NOT_FOUND");

        if (actorRole == UserRole.Student && cert.Registration.StudentId != actorUserId)
        {
            throw new ForbiddenException("Bạn không có quyền tải chứng nhận của sinh viên khác.");
        }

        if (!string.IsNullOrWhiteSpace(cert.PdfUrl))
        {
            var cached = await _fileStorageService.ReadFileAsync(cert.PdfUrl, cancellationToken);
            if (cached is not null)
            {
                return (cached, $"Certificate_{cert.VerificationCode}.pdf");
            }
        }

        var verifyUrl = $"{publicVerifyBaseUrl.TrimEnd('/')}/verify/{cert.VerificationCode}";
        var model = new CertificateRenderModel(
            cert.VerificationCode,
            cert.Registration.Student.FullName,
            cert.Registration.Student.StudentCode ?? "N/A",
            cert.Registration.Student.Faculty?.Name ?? "Đại học",
            cert.Registration.Event.Title,
            cert.Registration.Event.Organization?.Name ?? "Ban Tổ chức Sự kiện",
            cert.Registration.Event.StartTime,
            cert.IssuedAt,
            verifyUrl);

        var (relativeUrl, pdfBytes) = await _pdfService.GenerateAndSaveAsync(model, cancellationToken);
        cert.PdfUrl = relativeUrl;
        _certificateRepository.Update(cert);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        return (pdfBytes, $"Certificate_{cert.VerificationCode}.pdf");
    }

    public async Task<PublicCertificateVerificationDto> VerifyPublicAsync(
        string verificationCode,
        CancellationToken cancellationToken = default)
    {
        var cert = await _certificateRepository.GetByVerificationCodeAsync(verificationCode.Trim(), cancellationToken);
        if (cert is null)
        {
            throw new NotFoundException($"Mã chứng nhận '{verificationCode}' không tồn tại trong hệ thống.", "CERTIFICATE_INVALID");
        }

        return new PublicCertificateVerificationDto(
            IsValid: true,
            cert.VerificationCode,
            cert.Registration.Student.FullName,
            cert.Registration.Student.StudentCode,
            cert.Registration.Event.Title,
            cert.Registration.Event.Organization?.Name ?? string.Empty,
            cert.Registration.Event.StartTime,
            cert.IssuedAt);
    }

    private static string GenerateVerificationCode()
    {
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(5));
        return $"CERT-{DateTimeOffset.UtcNow:yyyy}-{token}";
    }
}
