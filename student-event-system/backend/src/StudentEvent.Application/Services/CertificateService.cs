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

    Task<EventFeedbackAnalyticsDto> GetEventFeedbackAnalyticsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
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
    private readonly IEventRepository _eventRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IFeedbackRepository _feedbackRepository;
    private readonly ICertificateRepository _certificateRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IBackgroundJobScheduler _jobScheduler;
    private readonly ICertificatePdfService _pdfService;
    private readonly IFileStorageService _fileStorageService;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<SubmitFeedbackRequest> _feedbackValidator;
    private readonly IRealtimeNotifier _realtimeNotifier;
    private readonly IEventPermissionService? _permissionService;

    public CertificateService(
        IEventRepository eventRepository,
        IRegistrationRepository registrationRepository,
        IFeedbackRepository feedbackRepository,
        ICertificateRepository certificateRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IBackgroundJobScheduler jobScheduler,
        ICertificatePdfService pdfService,
        IFileStorageService fileStorageService,
        IDateTimeProvider clock,
        IValidator<SubmitFeedbackRequest> feedbackValidator,
        IRealtimeNotifier? realtimeNotifier = null,
        IEventPermissionService? permissionService = null)
    {
        _eventRepository = eventRepository;
        _registrationRepository = registrationRepository;
        _feedbackRepository = feedbackRepository;
        _certificateRepository = certificateRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _jobScheduler = jobScheduler;
        _pdfService = pdfService;
        _fileStorageService = fileStorageService;
        _clock = clock;
        _feedbackValidator = feedbackValidator;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
        _permissionService = permissionService;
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

        if (registration.Event is not null && _clock.UtcNow < registration.Event.EndTime)
        {
            throw new ConflictException(
                "Chỉ có thể gửi đánh giá và nhận chứng nhận sau khi sự kiện đã kết thúc.",
                "EVENT_NOT_ENDED");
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
            IsAnonymous = request.IsAnonymous,
            SurveyAnswers = surveyJson
        };

        await _feedbackRepository.AddAsync(feedback, cancellationToken);

        var certificate = await _certificateRepository.GetByRegistrationIdAsync(registration.Id, cancellationToken);
        Notification? certNotif = null;
        if (certificate is null)
        {
            var now = _clock.UtcNow;
            var code = GenerateVerificationCode();
            certificate = new Certificate
            {
                RegistrationId = registration.Id,
                VerificationCode = code,
                PdfUrl = string.Empty,
                IssuedAt = now
            };
            await _certificateRepository.AddAsync(certificate, cancellationToken);

            certNotif = new Notification
            {
                UserId = studentId,
                Title = "Chứng nhận điện tử đã sẵn sàng!",
                Content = $"Cảm ơn bạn đã đánh giá sự kiện \"{registration.Event?.Title}\". Mã xác thực chứng nhận: {code}.",
                Type = NotificationType.CertificateIssued,
                ReferenceUrl = "/student/certificates",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(certNotif, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        if (certNotif is not null)
        {
            await _realtimeNotifier.NotifyUserAsync(
                certNotif.UserId,
                new RealtimeNotificationPayload(
                    certNotif.Id,
                    certNotif.Title,
                    certNotif.Content,
                    certNotif.Type,
                    certNotif.ReferenceUrl,
                    certNotif.CreatedAt),
                cancellationToken);
        }

        _jobScheduler.EnqueueCertificateGeneration(registration.Id);

        return new FeedbackResultDto(
            feedback.Id,
            registration.Id,
            feedback.Rating,
            feedback.Comment,
            certificate.Id,
            certificate.VerificationCode,
            certificate.IssuedAt,
            feedback.IsAnonymous);
    }

    public async Task<EventFeedbackAnalyticsDto> GetEventFeedbackAnalyticsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        if (_permissionService is not null)
        {
            await _permissionService.EnsurePermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.ManageRegistrationsAndAppeals,
                "Bạn không có quyền xem thống kê khảo sát của sự kiện này.",
                "FORBIDDEN_EVENT",
                cancellationToken);
        }
        else
        {
            await EventOwnershipHelper.EnsureCanManageEventAsync(
                ev,
                actorUserId,
                actorRole,
                _userRepository,
                "Bạn không có quyền xem thống kê khảo sát của sự kiện thuộc Chủ nhiệm khác.",
                "FORBIDDEN_EVENT",
                cancellationToken);
        }

        var totalAttended = await _registrationRepository.CountAttendedByEventIdAsync(eventId, cancellationToken);
        var feedbacks = await _feedbackRepository.GetByEventIdWithStudentAsync(eventId, cancellationToken);
        var totalFeedbacks = feedbacks.Count;

        var responseRate = totalAttended > 0
            ? Math.Round(Math.Min(100.0, (double)totalFeedbacks / totalAttended * 100.0), 1)
            : 0.0;

        var averageRating = totalFeedbacks > 0
            ? Math.Round(feedbacks.Average(f => f.Rating), 2)
            : 0.0;

        var ratingDistribution = Enumerable.Range(1, 5)
            .Reverse()
            .Select(star =>
            {
                var count = feedbacks.Count(f => f.Rating == star);
                var pct = totalFeedbacks > 0 ? Math.Round((double)count / totalFeedbacks * 100.0, 1) : 0.0;
                return new RatingDistributionItemDto(star, count, pct);
            })
            .ToList();

        var surveyAggregation = new Dictionary<string, Dictionary<string, int>>(StringComparer.OrdinalIgnoreCase);
        var feedbackItems = new List<FeedbackItemDto>(totalFeedbacks);

        foreach (var fb in feedbacks)
        {
            var parsedAnswers = ParseSurveyAnswers(fb.SurveyAnswers);
            foreach (var (key, val) in parsedAnswers)
            {
                if (!surveyAggregation.TryGetValue(key, out var answerCounts))
                {
                    answerCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
                    surveyAggregation[key] = answerCounts;
                }

                answerCounts[val] = answerCounts.GetValueOrDefault(val, 0) + 1;
            }

            var displayName = fb.IsAnonymous
                ? "Sinh viên ẩn danh"
                : (fb.Registration?.Student?.FullName ?? "Sinh viên");
            string? displayCode = fb.IsAnonymous
                ? null
                : fb.Registration?.Student?.StudentCode;

            feedbackItems.Add(new FeedbackItemDto(
                fb.Id,
                fb.Rating,
                fb.Comment,
                fb.IsAnonymous,
                displayName,
                displayCode,
                parsedAnswers,
                fb.CreatedAt));
        }

        var surveyBreakdown = surveyAggregation
            .OrderBy(kv => kv.Key, StringComparer.OrdinalIgnoreCase)
            .Select(kv =>
            {
                var questionTotal = kv.Value.Values.Sum();
                var options = kv.Value
                    .OrderByDescending(x => x.Value)
                    .ThenBy(x => x.Key, StringComparer.OrdinalIgnoreCase)
                    .Select(opt => new SurveyOptionStatDto(
                        opt.Key,
                        opt.Value,
                        questionTotal > 0 ? Math.Round((double)opt.Value / questionTotal * 100.0, 1) : 0.0))
                    .ToList();

                return new SurveyQuestionSummaryDto(kv.Key, options);
            })
            .ToList();

        return new EventFeedbackAnalyticsDto(
            ev.Id,
            ev.Title,
            totalAttended,
            totalFeedbacks,
            responseRate,
            averageRating,
            ratingDistribution,
            surveyBreakdown,
            feedbackItems);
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
            c.Registration.Event.Faculty?.Name ?? string.Empty,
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

        if (actorRole == UserRole.EventManager)
        {
            await EventOwnershipHelper.EnsureCanManageEventAsync(
                cert.Registration.Event,
                actorUserId,
                actorRole,
                _userRepository,
                "Bạn không có quyền tải chứng nhận của sự kiện thuộc Chủ nhiệm khác.",
                "FORBIDDEN_CERTIFICATE",
                cancellationToken);
        }
        else if (actorRole == UserRole.TicketScanner)
        {
            throw new ForbiddenException("Người Soát Vé không có quyền tải chứng nhận của sinh viên.", "FORBIDDEN_CERTIFICATE");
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
            cert.Registration.Student.Faculty?.Name ?? "Trường Đại học Đại Nam",
            cert.Registration.Event.Title,
            cert.Registration.Event.Faculty?.Name ?? "Phòng Công tác Sinh viên - Đại học Đại Nam",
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
            cert.Registration.Event.Faculty?.Name ?? string.Empty,
            cert.Registration.Event.StartTime,
            cert.IssuedAt);
    }

    private static Dictionary<string, string> ParseSurveyAnswers(string? rawJson)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return result;
        }

        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return result;
            }

            foreach (var prop in doc.RootElement.EnumerateObject())
            {
                var valueText = prop.Value.ValueKind switch
                {
                    JsonValueKind.String => prop.Value.GetString() ?? string.Empty,
                    JsonValueKind.True => "Có",
                    JsonValueKind.False => "Không",
                    JsonValueKind.Number => prop.Value.GetRawText(),
                    JsonValueKind.Null or JsonValueKind.Undefined => string.Empty,
                    _ => prop.Value.GetRawText()
                };

                if (!string.IsNullOrWhiteSpace(valueText))
                {
                    result[prop.Name] = valueText.Trim();
                }
            }
        }
        catch (JsonException)
        {
            // Ignore malformed survey JSON safely
        }

        return result;
    }

    private static string GenerateVerificationCode()
    {
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(5));
        return $"DNU-CERT-{DateTimeOffset.UtcNow:yyyy}-{token}";
    }
}
