using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Appeals;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IAbsenceAppealService
{
    Task<AbsenceAppealDto> SubmitAppealAsync(
        Guid studentId,
        Guid registrationId,
        CreateAbsenceAppealRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<AbsenceAppealDto>> GetAppealsAsync(
        Guid actorUserId,
        UserRole actorRole,
        AppealStatus? status = null,
        Guid? eventId = null,
        CancellationToken cancellationToken = default);

    Task<AbsenceAppealDto> ApproveAppealAsync(
        Guid appealId,
        Guid actorUserId,
        UserRole actorRole,
        ApproveAppealRequest request,
        CancellationToken cancellationToken = default);

    Task<AbsenceAppealDto> RejectAppealAsync(
        Guid appealId,
        Guid actorUserId,
        UserRole actorRole,
        RejectAppealRequest request,
        CancellationToken cancellationToken = default);
}

public class AbsenceAppealService : IAbsenceAppealService
{
    private static readonly TimeSpan AppealSubmissionWindow = TimeSpan.FromHours(72);
    private const int UnlockReputationThreshold = 55;
    private const int DefaultNoShowPoints = 15;
    private const int MissingCheckOutPoints = 10;

    private readonly IAbsenceAppealRepository _appealRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IReputationLogRepository _reputationLogRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IEmailService _emailService;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<CreateAbsenceAppealRequest> _createValidator;
    private readonly IValidator<ApproveAppealRequest> _approveValidator;
    private readonly IValidator<RejectAppealRequest> _rejectValidator;
    private readonly IRealtimeNotifier _realtimeNotifier;
    private readonly IEventRepository? _eventRepository;
    private readonly IEventPermissionService? _permissionService;

    public AbsenceAppealService(
        IAbsenceAppealRepository appealRepository,
        IRegistrationRepository registrationRepository,
        IReputationLogRepository reputationLogRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IEmailService emailService,
        IUnitOfWork unitOfWork,
        IDateTimeProvider clock,
        IValidator<CreateAbsenceAppealRequest> createValidator,
        IValidator<ApproveAppealRequest> approveValidator,
        IValidator<RejectAppealRequest> rejectValidator,
        IRealtimeNotifier? realtimeNotifier = null,
        IEventRepository? eventRepository = null,
        IEventPermissionService? permissionService = null)
    {
        _appealRepository = appealRepository;
        _registrationRepository = registrationRepository;
        _reputationLogRepository = reputationLogRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _emailService = emailService;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _createValidator = createValidator;
        _approveValidator = approveValidator;
        _rejectValidator = rejectValidator;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
        _eventRepository = eventRepository;
        _permissionService = permissionService;
    }

    public async Task<AbsenceAppealDto> SubmitAppealAsync(
        Guid studentId,
        Guid registrationId,
        CreateAbsenceAppealRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, cancellationToken);

        var registration = await _registrationRepository.GetByIdWithDetailsAsync(registrationId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy lượt đăng ký sự kiện.", "REGISTRATION_NOT_FOUND");

        if (registration.StudentId != studentId)
        {
            throw new ForbiddenException("Bạn không có quyền gửi đơn giải trình cho lượt đăng ký của sinh viên khác.", "FORBIDDEN_REGISTRATION");
        }

        if (registration.Status != RegistrationStatus.NoShow)
        {
            throw new ConflictException(
                "Chỉ có thể gửi đơn giải trình xin vắng có phép đối với lượt đăng ký bị đánh dấu vắng mặt (No-Show).",
                "INVALID_REGISTRATION_STATE");
        }

        var existingAppeal = await _appealRepository.GetByRegistrationIdAsync(registrationId, cancellationToken);
        if (existingAppeal is not null)
        {
            throw new ConflictException(
                "Bạn đã gửi đơn giải trình cho lượt đăng ký này trước đó.",
                "APPEAL_ALREADY_EXISTS");
        }

        var penaltyLog = await _reputationLogRepository.GetPenaltyLogForRegistrationAsync(registrationId, cancellationToken);
        var now = _clock.UtcNow;
        var referenceTime = penaltyLog?.CreatedAt ?? registration.UpdatedAt ?? registration.Event.EndTime;
        if (now - referenceTime > AppealSubmissionWindow)
        {
            throw new ConflictException(
                "Đã quá thời hạn 72 giờ kể từ khi bị đánh dấu vắng mặt (No-Show) để gửi đơn giải trình.",
                "APPEAL_WINDOW_EXPIRED");
        }

        var pointsToRefund = penaltyLog is not null
            ? Math.Abs(penaltyLog.Delta)
            : (registration.Event.RequireCheckOut &&
               registration.CheckIn is not null &&
               !registration.CheckIn.CheckOutTime.HasValue
                ? MissingCheckOutPoints
                : DefaultNoShowPoints);

        var appeal = new AbsenceAppeal
        {
            RegistrationId = registration.Id,
            StudentId = studentId,
            Reason = request.Reason.Trim(),
            EvidenceUrl = request.EvidenceUrl.Trim(),
            Status = AppealStatus.Pending,
            DeductedPointsToRefund = pointsToRefund,
            CreatedAt = now
        };

        await _appealRepository.AddAsync(appeal, cancellationToken);

        var notifyTargetId = registration.Event.ManagerUserId != Guid.Empty
            ? registration.Event.ManagerUserId
            : registration.Event.CreatedByUserId;

        var submitNotif = new Notification
        {
            UserId = notifyTargetId,
            Title = "Có đơn giải trình xin vắng có phép mới",
            Content = $"Sinh viên {registration.Student?.FullName} ({registration.Student?.StudentCode}) vừa gửi minh chứng xin vắng có phép cho sự kiện \"{registration.Event.Title}\".",
            Type = NotificationType.System,
            ReferenceUrl = "/manager/appeals",
            CreatedAt = now
        };
        await _notificationRepository.AddAsync(submitNotif, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyUserAsync(
            submitNotif.UserId,
            new RealtimeNotificationPayload(
                submitNotif.Id,
                submitNotif.Title,
                submitNotif.Content,
                submitNotif.Type,
                submitNotif.ReferenceUrl,
                submitNotif.CreatedAt),
            cancellationToken);

        var loaded = await _appealRepository.GetByIdWithDetailsAsync(appeal.Id, cancellationToken) ?? appeal;
        return MapDto(loaded);
    }

    public async Task<IReadOnlyList<AbsenceAppealDto>> GetAppealsAsync(
        Guid actorUserId,
        UserRole actorRole,
        AppealStatus? status = null,
        Guid? eventId = null,
        CancellationToken cancellationToken = default)
    {
        Guid? restrictManagerId = null;
        IReadOnlyCollection<Guid>? allowedEventIds = null;

        if (actorRole != UserRole.Admin)
        {
            if (_permissionService is not null)
            {
                if (eventId.HasValue)
                {
                    await _permissionService.EnsurePermissionAsync(
                        eventId.Value,
                        actorUserId,
                        actorRole,
                        EventPermission.ManageRegistrationsAndAppeals,
                        "Bạn không có quyền xem đơn giải trình của sự kiện này.",
                        "FORBIDDEN_APPEAL",
                        cancellationToken);
                }
                else
                {
                    allowedEventIds = await _permissionService.GetAuthorizedEventIdsAsync(
                        actorUserId,
                        actorRole,
                        EventPermission.ManageRegistrationsAndAppeals,
                        cancellationToken);
                }
            }
            else
            {
                if (eventId.HasValue && _eventRepository is not null)
                {
                    var targetEvent = await _eventRepository.GetByIdAsync(eventId.Value, cancellationToken);
                    if (targetEvent is not null)
                    {
                        await EventOwnershipHelper.EnsureCanManageEventAsync(
                            targetEvent,
                            actorUserId,
                            actorRole,
                            _userRepository,
                            "Bạn không có quyền xem đơn giải trình của sự kiện thuộc Chủ nhiệm khác.",
                            "FORBIDDEN_APPEAL",
                            cancellationToken);
                    }
                }

                restrictManagerId = actorUserId;
            }
        }

        var items = await _appealRepository.GetFilteredAsync(
            status,
            eventId,
            restrictManagerId,
            cancellationToken,
            allowedEventIds);

        return items.Select(MapDto).ToList();
    }

    public async Task<AbsenceAppealDto> ApproveAppealAsync(
        Guid appealId,
        Guid actorUserId,
        UserRole actorRole,
        ApproveAppealRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_approveValidator, request, cancellationToken);

        var (approvedDto, studentEmail, studentName, eventTitle, refundedPoints, scoreAfter, unlocked, approvedNotif) =
            await _unitOfWork.ExecuteInTransactionAsync(async ct =>
            {
                var appeal = await _appealRepository.GetByIdForUpdateWithDetailsAsync(appealId, ct)
                    ?? throw new NotFoundException("Không tìm thấy đơn giải trình.", "APPEAL_NOT_FOUND");

                if (_permissionService is not null)
                {
                    await _permissionService.EnsurePermissionAsync(
                        appeal.Registration.Event,
                        actorUserId,
                        actorRole,
                        EventPermission.ManageRegistrationsAndAppeals,
                        "Bạn không có quyền xét duyệt đơn giải trình của sự kiện này.",
                        "FORBIDDEN_APPEAL",
                        ct);
                }
                else
                {
                    await EventOwnershipHelper.EnsureCanManageEventAsync(
                        appeal.Registration.Event,
                        actorUserId,
                        actorRole,
                        _userRepository,
                        "Bạn không có quyền xét duyệt đơn giải trình của sự kiện thuộc Chủ nhiệm khác.",
                        "FORBIDDEN_APPEAL",
                        ct);
                }

                if (appeal.Status != AppealStatus.Pending)
                {
                    throw new ConflictException("Đơn giải trình này đã được xét duyệt trước đó.", "APPEAL_ALREADY_REVIEWED");
                }

                var now = _clock.UtcNow;
                appeal.Status = AppealStatus.Approved;
                appeal.ReviewedByUserId = actorUserId;
                appeal.ReviewNote = string.IsNullOrWhiteSpace(request.ReviewNote) ? null : request.ReviewNote.Trim();
                appeal.ReviewedAt = now;
                appeal.UpdatedAt = now;
                _appealRepository.Update(appeal);

                var registration = appeal.Registration;
                registration.Status = RegistrationStatus.Excused;
                registration.UpdatedAt = now;
                _registrationRepository.Update(registration);

                var student = appeal.Student;
                student.ReputationScore = Math.Clamp(student.ReputationScore + appeal.DeductedPointsToRefund, 0, 100);
                var wasUnlocked = false;
                if (student.ReputationScore >= UnlockReputationThreshold && student.LockedUntil.HasValue)
                {
                    wasUnlocked = student.LockedUntil.Value > now;
                    student.LockedUntil = null;
                }

                student.UpdatedAt = now;
                _userRepository.Update(student);

                await _reputationLogRepository.AddAsync(new ReputationLog
                {
                    UserId = student.Id,
                    EventId = registration.EventId,
                    RegistrationId = registration.Id,
                    Delta = appeal.DeductedPointsToRefund,
                    ScoreAfter = student.ReputationScore,
                    ReasonType = ReputationReasonType.AppealRefund,
                    Note = $"Chấp thuận đơn giải trình vắng có phép sự kiện \"{registration.Event.Title}\".",
                    CreatedAt = now
                }, ct);

                var unlockMsg = wasUnlocked ? " Tài khoản của bạn đã được tự động gỡ khóa đăng ký." : string.Empty;
                var notif = new Notification
                {
                    UserId = student.Id,
                    Title = "Đơn giải trình vắng có phép đã được chấp thuận",
                    Content = $"Đơn giải trình cho sự kiện \"{registration.Event.Title}\" đã được duyệt. Hệ thống đã hoàn +{appeal.DeductedPointsToRefund} điểm uy tín (hiện tại: {student.ReputationScore}/100).{unlockMsg}",
                    Type = NotificationType.ReputationUpdated,
                    ReferenceUrl = "/student/profile",
                    CreatedAt = now
                };
                await _notificationRepository.AddAsync(notif, ct);

                await _unitOfWork.SaveChangesAsync(ct);

                var reloaded = await _appealRepository.GetByIdWithDetailsAsync(appeal.Id, ct) ?? appeal;
                return (
                    MapDto(reloaded),
                    student.Email,
                    student.FullName,
                    registration.Event.Title,
                    appeal.DeductedPointsToRefund,
                    student.ReputationScore,
                    wasUnlocked,
                    notif);
            }, cancellationToken);

        await _realtimeNotifier.NotifyUserAsync(
            approvedNotif.UserId,
            new RealtimeNotificationPayload(
                approvedNotif.Id,
                approvedNotif.Title,
                approvedNotif.Content,
                approvedNotif.Type,
                approvedNotif.ReferenceUrl,
                approvedNotif.CreatedAt),
            cancellationToken);

        if (!string.IsNullOrWhiteSpace(studentEmail))
        {
            var unlockHtml = unlocked
                ? "<p>Tài khoản của bạn đã được <strong>tự động gỡ khóa quyền đăng ký sự kiện</strong>.</p>"
                : string.Empty;

            await _emailService.SendAsync(
                studentEmail,
                $"[DNU UniEvent] Chấp thuận đơn giải trình vắng có phép: {eventTitle}",
                $"<p>Xin chào <strong>{studentName}</strong>,</p>" +
                $"<p>Đơn giải trình xin vắng có phép cho sự kiện <strong>{eventTitle}</strong> đã được Ban tổ chức chấp thuận.</p>" +
                $"<p>Hệ thống đã chuyển trạng thái tham dự sang <strong>Vắng có phép (Excused)</strong> và hoàn lại <strong>+{refundedPoints} điểm uy tín</strong> (điểm hiện tại: {scoreAfter}/100).</p>" +
                unlockHtml,
                cancellationToken);
        }

        return approvedDto;
    }

    public async Task<AbsenceAppealDto> RejectAppealAsync(
        Guid appealId,
        Guid actorUserId,
        UserRole actorRole,
        RejectAppealRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_rejectValidator, request, cancellationToken);

        var (rejectedDto, rejectNotif) = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            var appeal = await _appealRepository.GetByIdForUpdateWithDetailsAsync(appealId, ct)
                ?? throw new NotFoundException("Không tìm thấy đơn giải trình.", "APPEAL_NOT_FOUND");

            if (_permissionService is not null)
            {
                await _permissionService.EnsurePermissionAsync(
                    appeal.Registration.Event,
                    actorUserId,
                    actorRole,
                    EventPermission.ManageRegistrationsAndAppeals,
                    "Bạn không có quyền xét duyệt đơn giải trình của sự kiện này.",
                    "FORBIDDEN_APPEAL",
                    ct);
            }
            else
            {
                await EventOwnershipHelper.EnsureCanManageEventAsync(
                    appeal.Registration.Event,
                    actorUserId,
                    actorRole,
                    _userRepository,
                    "Bạn không có quyền xét duyệt đơn giải trình của sự kiện thuộc Chủ nhiệm khác.",
                    "FORBIDDEN_APPEAL",
                    ct);
            }

            if (appeal.Status != AppealStatus.Pending)
            {
                throw new ConflictException("Đơn giải trình này đã được xét duyệt trước đó.", "APPEAL_ALREADY_REVIEWED");
            }

            var now = _clock.UtcNow;
            var reviewNote = request.ReviewNote.Trim();
            appeal.Status = AppealStatus.Rejected;
            appeal.ReviewedByUserId = actorUserId;
            appeal.ReviewNote = reviewNote;
            appeal.ReviewedAt = now;
            appeal.UpdatedAt = now;
            _appealRepository.Update(appeal);

            var notif = new Notification
            {
                UserId = appeal.StudentId,
                Title = "Đơn giải trình vắng có phép chưa được chấp thuận",
                Content = $"Đơn giải trình cho sự kiện \"{appeal.Registration.Event.Title}\" bị từ chối với lý do: {reviewNote}",
                Type = NotificationType.EventStatusChanged,
                ReferenceUrl = "/student/registrations",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(notif, ct);

            await _unitOfWork.SaveChangesAsync(ct);

            var reloaded = await _appealRepository.GetByIdWithDetailsAsync(appeal.Id, ct) ?? appeal;
            return (MapDto(reloaded), notif);
        }, cancellationToken);

        await _realtimeNotifier.NotifyUserAsync(
            rejectNotif.UserId,
            new RealtimeNotificationPayload(
                rejectNotif.Id,
                rejectNotif.Title,
                rejectNotif.Content,
                rejectNotif.Type,
                rejectNotif.ReferenceUrl,
                rejectNotif.CreatedAt),
            cancellationToken);

        return rejectedDto;
    }

    private static AbsenceAppealDto MapDto(AbsenceAppeal a) => new(
        a.Id,
        a.RegistrationId,
        a.Registration.EventId,
        a.Registration.Event?.Title ?? string.Empty,
        a.Registration.Event?.StartTime ?? default,
        a.Registration.Event?.EndTime ?? default,
        a.Registration.Event?.Faculty?.Name ?? string.Empty,
        a.StudentId,
        a.Student?.StudentCode,
        a.Student?.FullName ?? string.Empty,
        a.Student?.Email ?? string.Empty,
        a.Student?.Faculty?.Name,
        a.Reason,
        a.EvidenceUrl,
        a.Status,
        a.DeductedPointsToRefund,
        a.ReviewedByUserId,
        a.ReviewedByUser?.FullName,
        a.ReviewNote,
        a.ReviewedAt,
        a.CreatedAt);
}
