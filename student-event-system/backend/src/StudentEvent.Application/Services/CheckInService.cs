using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface ICheckInService
{
    Task<DynamicQrResponseDto> GetDynamicQrAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        DynamicQrCheckType checkType,
        CancellationToken cancellationToken = default);

    Task<CheckInActionResultDto> ScanDynamicQrAsync(
        Guid studentId,
        ScanDynamicQrRequest request,
        CancellationToken cancellationToken = default);

    Task<TicketInspectionDto> InspectTicketAsync(
        Guid staffUserId,
        UserRole staffRole,
        Guid eventId,
        string query,
        CancellationToken cancellationToken = default);

    Task<CheckInActionResultDto> ConfirmScanAsync(
        Guid staffUserId,
        UserRole staffRole,
        ConfirmScanRequest request,
        CancellationToken cancellationToken = default);

    Task<CheckInActionResultDto> ScanTicketOrManualAsync(
        Guid staffUserId,
        UserRole staffRole,
        ScanTicketRequest request,
        CancellationToken cancellationToken = default);

    Task<EventAttendanceSummaryDto> GetEventAttendanceAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<SuspiciousCheckInLogDto>> GetSuspiciousCheckInsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);
}

public class CheckInService : ICheckInService
{
    private const int AttendedReputationBonus = 5;
    private const int MaxReputationScore = 100;
    private const int UnlockReputationThreshold = 55;
    private const double MaxAllowedGpsAccuracyMeters = 250.0;

    private readonly IEventRepository _eventRepository;
    private readonly IEventScannerAssignmentRepository _scannerAssignmentRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly ICheckInRepository _checkInRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IReputationLogRepository _reputationLogRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IQrSecurityService _qrSecurityService;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<ScanDynamicQrRequest> _scanDynamicValidator;
    private readonly IValidator<ScanTicketRequest> _scanTicketValidator;
    private readonly IValidator<ConfirmScanRequest> _confirmScanValidator;
    private readonly IRealtimeNotifier _realtimeNotifier;
    private readonly ISuspiciousCheckInLogRepository? _suspiciousLogRepository;
    private readonly IEventPermissionService? _permissionService;
    private readonly IEventVipGuestRepository? _vipGuestRepository;

    public CheckInService(
        IEventRepository eventRepository,
        IEventScannerAssignmentRepository scannerAssignmentRepository,
        IRegistrationRepository registrationRepository,
        ICheckInRepository checkInRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IReputationLogRepository reputationLogRepository,
        IUnitOfWork unitOfWork,
        IQrSecurityService qrSecurityService,
        IDateTimeProvider clock,
        IValidator<ScanDynamicQrRequest> scanDynamicValidator,
        IValidator<ScanTicketRequest> scanTicketValidator,
        IValidator<ConfirmScanRequest> confirmScanValidator,
        IRealtimeNotifier? realtimeNotifier = null,
        ISuspiciousCheckInLogRepository? suspiciousLogRepository = null,
        IEventPermissionService? permissionService = null,
        IEventVipGuestRepository? vipGuestRepository = null)
    {
        _eventRepository = eventRepository;
        _scannerAssignmentRepository = scannerAssignmentRepository;
        _registrationRepository = registrationRepository;
        _checkInRepository = checkInRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _reputationLogRepository = reputationLogRepository;
        _unitOfWork = unitOfWork;
        _qrSecurityService = qrSecurityService;
        _clock = clock;
        _scanDynamicValidator = scanDynamicValidator;
        _scanTicketValidator = scanTicketValidator;
        _confirmScanValidator = confirmScanValidator;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
        _suspiciousLogRepository = suspiciousLogRepository;
        _permissionService = permissionService;
        _vipGuestRepository = vipGuestRepository;
    }

    public async Task<DynamicQrResponseDto> GetDynamicQrAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        DynamicQrCheckType checkType,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsureLiveQrPermissionAsync(ev, actorUserId, actorRole, cancellationToken);

        if (ev.Status != EventStatus.Approved && ev.Status != EventStatus.Completed)
        {
            throw new ConflictException("Chỉ có thể tạo mã QR điểm danh cho sự kiện đã được phê duyệt.", "EVENT_NOT_APPROVED");
        }

        var (token, expiresIn) = _qrSecurityService.GenerateDynamicQrToken(
            ev.Id,
            ev.HmacSecretKey,
            checkType,
            _clock.UtcNow);

        var regs = await _registrationRepository.GetByEventIdAsync(eventId, null, cancellationToken);
        var eligible = regs.Where(r => r.Status is RegistrationStatus.Confirmed or RegistrationStatus.Attended).ToList();
        var checkedInCount = eligible.Count(r => r.CheckIn is not null);
        var completedCount = eligible.Count(r => r.Status == RegistrationStatus.Attended);

        return new DynamicQrResponseDto(
            ev.Id,
            ev.Title,
            checkType,
            ev.RequireCheckOut,
            token,
            expiresIn,
            _qrSecurityService.WindowSeconds,
            checkedInCount,
            completedCount,
            eligible.Count);
    }

    public async Task<CheckInActionResultDto> ScanDynamicQrAsync(
        Guid studentId,
        ScanDynamicQrRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_scanDynamicValidator, request, cancellationToken);

        if (!_qrSecurityService.TryParseToken(request.QrToken, out var parsed) || parsed is null)
        {
            throw new Domain.Exceptions.ValidationException("QrToken", "Định dạng mã QR điểm danh không hợp lệ.");
        }

        var ev = await _eventRepository.GetByIdAsync(parsed.EventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện tương ứng với mã QR.", "EVENT_NOT_FOUND");

        if (!_qrSecurityService.ValidateDynamicQrToken(
                request.QrToken,
                ev.Id,
                ev.HmacSecretKey,
                _clock.UtcNow,
                out var checkType,
                out var failureReason))
        {
            throw new ConflictException(failureReason ?? "Mã QR động không hợp lệ.", "INVALID_DYNAMIC_QR");
        }

        var normalizedFingerprint = string.IsNullOrWhiteSpace(request.DeviceFingerprintHash)
            ? null
            : request.DeviceFingerprintHash.Trim();

        double? distanceMeters = null;
        if (ev.Latitude.HasValue && ev.Longitude.HasValue)
        {
            if (!request.Latitude.HasValue || !request.Longitude.HasValue)
            {
                throw new Domain.Exceptions.ValidationException(
                    "Location",
                    "Sự kiện yêu cầu xác thực vị trí GPS. Vui lòng bật định vị trên điện thoại.");
            }

            if (request.GpsAccuracyMeters.HasValue && request.GpsAccuracyMeters.Value > MaxAllowedGpsAccuracyMeters)
            {
                var lowAccuracyMsg =
                    $"Độ chính xác GPS quá thấp (sai số ±{request.GpsAccuracyMeters.Value:F0}m > {MaxAllowedGpsAccuracyMeters:F0}m). Vui lòng bật định vị chính xác cao (High Accuracy) hoặc tới cổng soát vé để nhân sự hỗ trợ.";
                await RecordSuspiciousAttemptAsync(
                    ev.Id,
                    studentId,
                    SuspiciousCheckInAttemptType.LowGpsAccuracy,
                    normalizedFingerprint,
                    request.Latitude,
                    request.Longitude,
                    distanceMeters: null,
                    accuracyMeters: request.GpsAccuracyMeters,
                    detailMessage: lowAccuracyMsg,
                    cancellationToken);

                throw new ForbiddenException(lowAccuracyMsg, "GPS_ACCURACY_TOO_LOW");
            }

            var isWithin = GpsDistanceCalculator.IsWithinRadius(
                request.Latitude.Value,
                request.Longitude.Value,
                ev.Latitude.Value,
                ev.Longitude.Value,
                ev.CheckInRadiusMeters,
                out var computedDistance);

            distanceMeters = Math.Round(computedDistance, 1);

            if (!isWithin)
            {
                var outOfRadiusMsg =
                    $"Bạn đang ở cách địa điểm sự kiện {distanceMeters:F0}m (vượt quá bán kính cho phép {ev.CheckInRadiusMeters}m).";
                await RecordSuspiciousAttemptAsync(
                    ev.Id,
                    studentId,
                    SuspiciousCheckInAttemptType.OutOfGpsRadius,
                    normalizedFingerprint,
                    request.Latitude,
                    request.Longitude,
                    distanceMeters: distanceMeters,
                    accuracyMeters: request.GpsAccuracyMeters,
                    detailMessage: outOfRadiusMsg,
                    cancellationToken);

                throw new ForbiddenException(outOfRadiusMsg, "OUT_OF_GPS_RADIUS");
            }
        }

        // Anti-Buddy-CheckIn: 1 physical device can only check in 1 student per event
        if (normalizedFingerprint is not null)
        {
            var existingOtherStudentCheckIn = await _checkInRepository.FindByEventAndDeviceOtherStudentAsync(
                ev.Id,
                normalizedFingerprint,
                studentId,
                cancellationToken);

            if (existingOtherStudentCheckIn is not null)
            {
                const string sharedDeviceMsg =
                    "Thiết bị này đã được dùng để điểm danh cho một sinh viên khác tại sự kiện này. Vui lòng tới cổng soát vé để Người Soát Vé kiểm tra mã vé trực tiếp.";

                await RecordSuspiciousAttemptAsync(
                    ev.Id,
                    studentId,
                    SuspiciousCheckInAttemptType.DeviceSharedAttempt,
                    normalizedFingerprint,
                    request.Latitude,
                    request.Longitude,
                    distanceMeters: distanceMeters,
                    accuracyMeters: request.GpsAccuracyMeters,
                    detailMessage: sharedDeviceMsg,
                    cancellationToken);

                throw new ForbiddenException(sharedDeviceMsg, "DEVICE_ALREADY_USED_FOR_EVENT");
            }
        }

        var registration = await _registrationRepository.GetActiveByEventAndStudentAsync(ev.Id, studentId, cancellationToken)
            ?? throw new NotFoundException("Bạn chưa đăng ký sự kiện này.", "REGISTRATION_NOT_FOUND");

        var student = await _userRepository.GetByIdAsync(studentId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sinh viên.", "USER_NOT_FOUND");

        if (!student.IsActive)
        {
            throw new ForbiddenException("Tài khoản sinh viên đang bị vô hiệu hóa.", "ACCOUNT_INACTIVE");
        }

        try
        {
            return await ApplyCheckInOrOutAsync(
                ev,
                registration,
                student,
                checkType,
                CheckInMethod.DynamicQR,
                request.Latitude,
                request.Longitude,
                verifiedByUserId: null,
                verifiedByName: null,
                distanceMeters,
                normalizedFingerprint,
                request.GpsAccuracyMeters,
                cancellationToken);
        }
        catch (ForbiddenException ex) when (ex.ErrorCode == "DEVICE_ALREADY_USED_FOR_EVENT" && normalizedFingerprint is not null)
        {
            await RecordSuspiciousAttemptAsync(
                ev.Id,
                studentId,
                SuspiciousCheckInAttemptType.DeviceSharedAttempt,
                normalizedFingerprint,
                request.Latitude,
                request.Longitude,
                distanceMeters: distanceMeters,
                accuracyMeters: request.GpsAccuracyMeters,
                detailMessage: ex.Message,
                cancellationToken);

            throw;
        }
    }

    public async Task<TicketInspectionDto> InspectTicketAsync(
        Guid staffUserId,
        UserRole staffRole,
        Guid eventId,
        string query,
        CancellationToken cancellationToken = default)
    {
        if (eventId == Guid.Empty)
        {
            throw new Domain.Exceptions.ValidationException("EventId", "Vui lòng chọn sự kiện cần soát vé.");
        }

        var trimmedQuery = query?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(trimmedQuery))
        {
            throw new Domain.Exceptions.ValidationException("Query", "Vui lòng quét mã QR vé hoặc nhập MSSV cần kiểm tra.");
        }

        var requestedEvent = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsureScannerPermissionAsync(requestedEvent, staffUserId, staffRole, cancellationToken);

        EventVipGuest? vipGuest = null;
        if (_vipGuestRepository is not null && trimmedQuery.StartsWith("DNU-VIP-", StringComparison.OrdinalIgnoreCase))
        {
            vipGuest = await _vipGuestRepository.FindMatchForCheckInAsync(eventId, trimmedQuery, cancellationToken);
            if (vipGuest is not null)
            {
                return await BuildVipInspectionDtoAsync(vipGuest, requestedEvent, cancellationToken);
            }
        }

        var registration = await _registrationRepository.GetByTicketCodeAsync(trimmedQuery, cancellationToken)
            ?? await _registrationRepository.GetByEventAndStudentCodeAsync(eventId, trimmedQuery.ToUpperInvariant(), cancellationToken);

        if (registration is null && _vipGuestRepository is not null)
        {
            vipGuest = await _vipGuestRepository.FindMatchForCheckInAsync(eventId, trimmedQuery, cancellationToken);
            if (vipGuest is not null)
            {
                return await BuildVipInspectionDtoAsync(vipGuest, requestedEvent, cancellationToken);
            }
        }

        if (registration is null)
        {
            throw new NotFoundException($"Không tìm thấy vé hoặc lượt đăng ký khớp với mã '{trimmedQuery}'.", "TICKET_NOT_FOUND");
        }

        var student = registration.Student
            ?? await _userRepository.GetByIdWithDetailsAsync(registration.StudentId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy thông tin sinh viên sở hữu vé.", "USER_NOT_FOUND");

        var ticketEvent = registration.Event
            ?? await _eventRepository.GetByIdAsync(registration.EventId, cancellationToken)
            ?? requestedEvent;

        var existingCheckIn = registration.CheckIn
            ?? await _checkInRepository.GetByRegistrationIdAsync(registration.Id, cancellationToken);

        string? verifiedByName = existingCheckIn?.VerifiedByUser?.FullName;
        if (verifiedByName is null && existingCheckIn?.VerifiedByUserId.HasValue == true)
        {
            var verifier = await _userRepository.GetByIdAsync(existingCheckIn.VerifiedByUserId.Value, cancellationToken);
            verifiedByName = verifier?.FullName;
        }

        var isAssignedEventMatch = registration.EventId == requestedEvent.Id;
        var now = _clock.UtcNow;

        TicketVerificationVerdict verdict;
        string verdictMessage;
        bool canConfirmCheckIn = false;
        bool canConfirmCheckOut = false;

        if (!isAssignedEventMatch)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = $"SAI SỰ KIỆN: Vé này thuộc sự kiện \"{ticketEvent.Title}\", không khớp sự kiện đang kiểm soát.";
        }
        else if (!student.IsActive)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = "Tài khoản sinh viên hiện đang bị vô hiệu hóa.";
        }
        else if (registration.Status == RegistrationStatus.Waitlisted)
        {
            verdict = TicketVerificationVerdict.InWaitlist;
            verdictMessage = "Sinh viên đang ở danh sách chờ (Waitlist), chưa có suất chính thức vào hội trường.";
        }
        else if (registration.Status == RegistrationStatus.Cancelled)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = "Vé này đã bị hủy đăng ký trước đó.";
        }
        else if (registration.Status == RegistrationStatus.NoShow)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = "Lượt đăng ký này đã bị chốt vắng mặt (No-Show).";
        }
        else if (registration.Status == RegistrationStatus.Excused)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = "Lượt đăng ký này đã được duyệt vắng có phép (Excused).";
        }
        else if (requestedEvent.Status != EventStatus.Approved)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = "Sự kiện hiện không ở trạng thái mở cổng điểm danh.";
        }
        else if (existingCheckIn is null)
        {
            var checkInOpenAt = requestedEvent.StartTime.AddMinutes(-60);
            var checkInCloseAt = requestedEvent.EndTime.AddMinutes(30);

            if (now < checkInOpenAt)
            {
                verdict = TicketVerificationVerdict.CancelledOrInvalid;
                verdictMessage = $"Chưa đến giờ mở cổng Check-in (mở từ {checkInOpenAt.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}).";
            }
            else if (now > checkInCloseAt)
            {
                verdict = TicketVerificationVerdict.CancelledOrInvalid;
                verdictMessage = "Đã quá khung giờ cho phép Check-in của sự kiện này.";
            }
            else
            {
                verdict = TicketVerificationVerdict.EligibleForCheckIn;
                verdictMessage = "VÉ HỢP LỆ — Đủ điều kiện xác nhận Check-in cho sinh viên qua cổng.";
                canConfirmCheckIn = true;
            }
        }
        else if (!requestedEvent.RequireCheckOut || existingCheckIn.CheckOutTime.HasValue || registration.Status == RegistrationStatus.Attended)
        {
            verdict = TicketVerificationVerdict.AlreadyCompleted;
            verdictMessage = existingCheckIn.CheckOutTime.HasValue
                ? $"Đã hoàn tất Check-in ({existingCheckIn.CheckInTime.ToOffset(TimeSpan.FromHours(7)):HH:mm}) & Check-out ({existingCheckIn.CheckOutTime.Value.ToOffset(TimeSpan.FromHours(7)):HH:mm})."
                : $"Sinh viên đã hoàn tất điểm danh lúc {existingCheckIn.CheckInTime.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}.";
        }
        else
        {
            var checkOutCloseAt = requestedEvent.EndTime.AddMinutes(60);
            var eventDuration = requestedEvent.EndTime - requestedEvent.StartTime;
            var requiredDuration = TimeSpan.FromTicks(eventDuration.Ticks / 2);
            var effectiveStart = existingCheckIn.CheckInTime > requestedEvent.StartTime
                ? existingCheckIn.CheckInTime
                : requestedEvent.StartTime;
            var meetsDuration = (now - effectiveStart) >= requiredDuration;
            var isFinalWindow = now >= requestedEvent.EndTime.AddMinutes(-30);

            if (now > checkOutCloseAt)
            {
                verdict = TicketVerificationVerdict.AlreadyCheckedIn;
                verdictMessage = "Đã Check-in nhưng đã quá thời hạn 60 phút sau sự kiện để Check-out.";
            }
            else if (meetsDuration || isFinalWindow)
            {
                verdict = TicketVerificationVerdict.EligibleForCheckOut;
                verdictMessage = $"ĐÃ CHECK-IN LÚC {existingCheckIn.CheckInTime.ToOffset(TimeSpan.FromHours(7)):HH:mm} — Đủ điều kiện xác nhận Check-out ra về.";
                canConfirmCheckOut = true;
            }
            else
            {
                verdict = TicketVerificationVerdict.AlreadyCheckedIn;
                verdictMessage = $"Đã Check-in lúc {existingCheckIn.CheckInTime.ToOffset(TimeSpan.FromHours(7)):HH:mm}. Chưa đến thời điểm mở cổng Check-out.";
            }
        }

        return new TicketInspectionDto(
            student.Id,
            student.StudentCode,
            student.FullName,
            student.Email,
            student.PhoneNumber,
            student.AvatarUrl,
            student.Faculty?.Name,
            student.ReputationScore,
            student.IsActive,
            registration.Id,
            registration.TicketCode,
            registration.EventId,
            ticketEvent.Title,
            requestedEvent.Id,
            isAssignedEventMatch,
            registration.Status,
            requestedEvent.RequireCheckOut,
            existingCheckIn?.CheckInTime,
            existingCheckIn?.CheckOutTime,
            verifiedByName,
            verdict,
            verdictMessage,
            canConfirmCheckIn,
            canConfirmCheckOut,
            TicketTier: registration.Tier,
            IsExternalVipGuest: false,
            VipTitleOrOrganization: null,
            SeatLabel: registration.SeatLabel,
            ReceptionNote: null);
    }

    public async Task<CheckInActionResultDto> ConfirmScanAsync(
        Guid staffUserId,
        UserRole staffRole,
        ConfirmScanRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_confirmScanValidator, request, cancellationToken);

        var requestedEvent = await _eventRepository.GetByIdAsync(request.EventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsureScannerPermissionAsync(requestedEvent, staffUserId, staffRole, cancellationToken);

        var query = request.TicketCodeOrStudentCode.Trim();
        var staffUser = await _userRepository.GetByIdAsync(staffUserId, cancellationToken);

        if (_vipGuestRepository is not null && query.StartsWith("DNU-VIP-", StringComparison.OrdinalIgnoreCase))
        {
            var matchedVip = await _vipGuestRepository.FindMatchForCheckInAsync(request.EventId, query, cancellationToken);
            if (matchedVip is not null)
            {
                return await ApplyVipGuestCheckInOrOutAsync(
                    requestedEvent,
                    matchedVip,
                    request.CheckType,
                    staffUserId,
                    staffUser?.FullName,
                    cancellationToken);
            }
        }

        var registration = await _registrationRepository.GetByTicketCodeAsync(query, cancellationToken);
        var method = CheckInMethod.TicketScan;

        if (registration is null)
        {
            registration = await _registrationRepository.GetByEventAndStudentCodeAsync(
                request.EventId,
                query.ToUpperInvariant(),
                cancellationToken);
            method = CheckInMethod.Manual;
        }

        if (registration is null && _vipGuestRepository is not null)
        {
            var matchedVip = await _vipGuestRepository.FindMatchForCheckInAsync(request.EventId, query, cancellationToken);
            if (matchedVip is not null)
            {
                return await ApplyVipGuestCheckInOrOutAsync(
                    requestedEvent,
                    matchedVip,
                    request.CheckType,
                    staffUserId,
                    staffUser?.FullName,
                    cancellationToken);
            }
        }

        if (registration is null)
        {
            throw new NotFoundException($"Không tìm thấy vé hoặc sinh viên khớp với '{query}' trong sự kiện này.", "TICKET_NOT_FOUND");
        }

        if (registration.EventId != requestedEvent.Id)
        {
            throw new ConflictException("Mã vé này thuộc về một sự kiện khác, không khớp sự kiện đang kiểm soát.", "EVENT_MISMATCH");
        }

        var participant = await _userRepository.GetByIdAsync(registration.StudentId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sinh viên.", "USER_NOT_FOUND");

        if (!participant.IsActive)
        {
            throw new ForbiddenException("Tài khoản sinh viên đang bị vô hiệu hóa.", "ACCOUNT_INACTIVE");
        }

        return await ApplyCheckInOrOutAsync(
            requestedEvent,
            registration,
            participant,
            request.CheckType,
            method,
            latitude: null,
            longitude: null,
            verifiedByUserId: staffUserId,
            verifiedByName: staffUser?.FullName,
            distanceMeters: null,
            deviceFingerprintHash: null,
            gpsAccuracyMeters: null,
            cancellationToken);
    }

    public async Task<CheckInActionResultDto> ScanTicketOrManualAsync(
        Guid staffUserId,
        UserRole staffRole,
        ScanTicketRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_scanTicketValidator, request, cancellationToken);

        Event? preloadedRequestedEvent = null;
        if (request.EventId.HasValue)
        {
            preloadedRequestedEvent = await _eventRepository.GetByIdAsync(request.EventId.Value, cancellationToken)
                ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

            await EnsureScannerPermissionAsync(preloadedRequestedEvent, staffUserId, staffRole, cancellationToken);
        }

        var staffUser = await _userRepository.GetByIdAsync(staffUserId, cancellationToken);

        if (!string.IsNullOrWhiteSpace(request.TicketCode) && _vipGuestRepository is not null)
        {
            var trimmedCode = request.TicketCode.Trim();
            var matchedVip = await _vipGuestRepository.GetByTicketCodeAsync(trimmedCode, cancellationToken);
            if (matchedVip is not null)
            {
                var vipEvent = preloadedRequestedEvent ?? await _eventRepository.GetByIdAsync(matchedVip.EventId, cancellationToken)
                    ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

                await EnsureScannerPermissionAsync(vipEvent, staffUserId, staffRole, cancellationToken);
                if (request.EventId.HasValue && matchedVip.EventId != request.EventId.Value)
                {
                    throw new ConflictException("Mã vé VIP này thuộc về một sự kiện khác.", "EVENT_MISMATCH");
                }

                return await ApplyVipGuestCheckInOrOutAsync(
                    vipEvent,
                    matchedVip,
                    request.CheckType,
                    staffUserId,
                    staffUser?.FullName,
                    cancellationToken);
            }
        }

        Registration? registration;
        CheckInMethod method;

        if (!string.IsNullOrWhiteSpace(request.TicketCode))
        {
            registration = await _registrationRepository.GetByTicketCodeAsync(request.TicketCode.Trim(), cancellationToken)
                ?? throw new NotFoundException($"Không tìm thấy vé với mã '{request.TicketCode}'.", "TICKET_NOT_FOUND");

            method = CheckInMethod.TicketScan;
        }
        else
        {
            var student = await _userRepository.GetByStudentCodeAsync(request.StudentCode!.Trim().ToUpperInvariant(), cancellationToken)
                ?? throw new NotFoundException($"Không tìm thấy sinh viên có MSSV '{request.StudentCode}'.", "STUDENT_NOT_FOUND");

            registration = await _registrationRepository.GetActiveByEventAndStudentAsync(
                request.EventId!.Value,
                student.Id,
                cancellationToken)
                ?? throw new NotFoundException("Sinh viên chưa đăng ký sự kiện này.", "REGISTRATION_NOT_FOUND");

            method = CheckInMethod.Manual;
        }

        var ev = await _eventRepository.GetByIdAsync(registration.EventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsureScannerPermissionAsync(ev, staffUserId, staffRole, cancellationToken);

        if (request.EventId.HasValue && registration.EventId != request.EventId.Value)
        {
            throw new ConflictException("Mã vé này thuộc về một sự kiện khác.", "EVENT_MISMATCH");
        }

        var participant = await _userRepository.GetByIdAsync(registration.StudentId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sinh viên.", "USER_NOT_FOUND");

        if (!participant.IsActive)
        {
            throw new ForbiddenException("Tài khoản sinh viên đang bị vô hiệu hóa.", "ACCOUNT_INACTIVE");
        }

        return await ApplyCheckInOrOutAsync(
            ev,
            registration,
            participant,
            request.CheckType,
            method,
            latitude: null,
            longitude: null,
            verifiedByUserId: staffUserId,
            verifiedByName: staffUser?.FullName,
            distanceMeters: null,
            deviceFingerprintHash: null,
            gpsAccuracyMeters: null,
            cancellationToken);
    }

    public async Task<EventAttendanceSummaryDto> GetEventAttendanceAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsureScannerPermissionAsync(ev, actorUserId, actorRole, cancellationToken);

        var regs = await _registrationRepository.GetByEventIdAsync(eventId, null, cancellationToken);
        var eligible = regs
            .Where(r => r.Status is RegistrationStatus.Confirmed or RegistrationStatus.Attended or RegistrationStatus.NoShow)
            .ToList();

        var items = new List<AttendanceItemDto>();

        if (_vipGuestRepository is not null)
        {
            var vipGuests = await _vipGuestRepository.GetByEventIdAsync(eventId, cancellationToken);
            foreach (var v in vipGuests.Where(x => x.Status != VipGuestStatus.Cancelled))
            {
                var stage = v.CheckInTime is null
                    ? "Chưa đến"
                    : (ev.RequireCheckOut && !v.CheckOutTime.HasValue ? "Đã Check-in" : "Hoàn thành");

                items.Add(new AttendanceItemDto(
                    v.Id,
                    v.Id,
                    "VIP",
                    v.FullName,
                    v.TitleOrOrganization,
                    v.TicketCode,
                    MapVipStatusToRegistrationStatus(v.Status),
                    stage,
                    v.CheckInTime,
                    v.CheckOutTime,
                    v.CheckInTime.HasValue ? CheckInMethod.TicketScan : null,
                    v.VerifiedByUser?.FullName,
                    TicketTier.Vip,
                    IsExternalVipGuest: true,
                    VipTitleOrOrganization: v.TitleOrOrganization,
                    SeatLabel: v.SeatLabel,
                    ReceptionNote: v.ReceptionNote));
            }
        }

        items.AddRange(eligible.Select(r =>
        {
            string stage;
            if (r.CheckIn is null)
            {
                stage = "Chưa đến";
            }
            else if (ev.RequireCheckOut && !r.CheckIn.CheckOutTime.HasValue)
            {
                stage = "Đã Check-in";
            }
            else
            {
                stage = "Hoàn thành";
            }

            return new AttendanceItemDto(
                r.Id,
                r.StudentId,
                r.Student?.StudentCode,
                r.Student?.FullName ?? string.Empty,
                r.Student?.Faculty?.Name,
                r.TicketCode,
                r.Status,
                stage,
                r.CheckIn?.CheckInTime,
                r.CheckIn?.CheckOutTime,
                r.CheckIn?.CheckInMethod,
                r.CheckIn?.VerifiedByUser?.FullName,
                r.Tier,
                IsExternalVipGuest: false,
                VipTitleOrOrganization: null,
                SeatLabel: r.SeatLabel,
                ReceptionNote: null);
        }));

        return new EventAttendanceSummaryDto(
            ev.Id,
            ev.Title,
            ev.RequireCheckOut,
            TotalEligible: items.Count,
            NotArrivedCount: items.Count(x => x.AttendanceStage == "Chưa đến"),
            CheckedInOnlyCount: items.Count(x => x.AttendanceStage == "Đã Check-in"),
            CompletedCount: items.Count(x => x.AttendanceStage == "Hoàn thành"),
            Items: items);
    }

    public async Task<IReadOnlyList<SuspiciousCheckInLogDto>> GetSuspiciousCheckInsAsync(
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
                "Bạn không có quyền xem nhật ký cảnh báo gian lận điểm danh của sự kiện này.",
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
                "Bạn không có quyền xem nhật ký cảnh báo gian lận điểm danh của sự kiện thuộc Chủ nhiệm khác.",
                "FORBIDDEN_EVENT",
                cancellationToken);
        }

        if (_suspiciousLogRepository is null)
        {
            return Array.Empty<SuspiciousCheckInLogDto>();
        }

        var logs = await _suspiciousLogRepository.GetByEventIdWithStudentsAsync(eventId, cancellationToken);
        return logs.Select(l => new SuspiciousCheckInLogDto(
            l.Id,
            l.EventId,
            l.StudentId,
            l.Student?.StudentCode,
            l.Student?.FullName ?? string.Empty,
            l.Student?.Faculty?.Name,
            l.AttemptType,
            l.DeviceFingerprintHash,
            l.Latitude,
            l.Longitude,
            l.DistanceMeters,
            l.AccuracyMeters,
            l.DetailMessage,
            l.CreatedAt)).ToList();
    }

    private async Task<CheckInActionResultDto> ApplyCheckInOrOutAsync(
        Event ev,
        Registration registration,
        User student,
        DynamicQrCheckType checkType,
        CheckInMethod method,
        double? latitude,
        double? longitude,
        Guid? verifiedByUserId,
        string? verifiedByName,
        double? distanceMeters,
        string? deviceFingerprintHash,
        double? gpsAccuracyMeters,
        CancellationToken cancellationToken)
    {
        if (ev.Status != EventStatus.Approved)
        {
            throw new ConflictException("Sự kiện hiện không ở trạng thái mở điểm danh.", "EVENT_NOT_APPROVED");
        }

        if (registration.Status == RegistrationStatus.Waitlisted)
        {
            throw new ConflictException("Sinh viên đang ở danh sách chờ (Waitlist), chưa có suất chính thức.", "WAITLISTED_CANNOT_CHECKIN");
        }

        if (registration.Status == RegistrationStatus.Cancelled)
        {
            throw new ConflictException("Lượt đăng ký này đã bị hủy.", "REGISTRATION_CANCELLED");
        }

        if (registration.Status == RegistrationStatus.NoShow)
        {
            throw new ConflictException("Lượt đăng ký này đã bị đánh dấu vắng mặt (No-Show).", "REGISTRATION_NOSHOW");
        }

        if (registration.Status == RegistrationStatus.Excused)
        {
            throw new ConflictException("Lượt đăng ký này đã được duyệt vắng có phép (Excused).", "REGISTRATION_EXCUSED");
        }

        var now = _clock.UtcNow;
        var existingCheckIn = await _checkInRepository.GetByRegistrationIdAsync(registration.Id, cancellationToken);
        Notification? completionNotif = null;
        Notification? vipAlertNotif = null;

        if (checkType == DynamicQrCheckType.CheckIn)
        {
            var checkInOpenAt = ev.StartTime.AddMinutes(-60);
            var isReceptionDesk = verifiedByUserId.HasValue || method is CheckInMethod.Manual or CheckInMethod.TicketScan;
            var checkInCloseAt = isReceptionDesk ? ev.EndTime.AddMinutes(30) : ev.EndTime;

            if (now < checkInOpenAt)
            {
                throw new ConflictException(
                    $"Chưa đến khung giờ Check-in. Cổng điểm danh mở trước giờ bắt đầu 60 phút (từ {checkInOpenAt.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}).",
                    "CHECKIN_TOO_EARLY");
            }

            if (now > checkInCloseAt)
            {
                throw new ConflictException(
                    "Đã quá khung giờ cho phép Check-in của sự kiện này.",
                    "CHECKIN_WINDOW_CLOSED");
            }

            if (existingCheckIn is not null)
            {
                throw new ConflictException(
                    $"Sinh viên đã Check-in trước đó lúc {existingCheckIn.CheckInTime.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}.",
                    "ALREADY_CHECKED_IN");
            }

            existingCheckIn = new CheckIn
            {
                RegistrationId = registration.Id,
                EventId = ev.Id,
                CheckInTime = now,
                Latitude = latitude,
                Longitude = longitude,
                CheckInMethod = method,
                VerifiedByUserId = verifiedByUserId,
                DeviceFingerprintHash = deviceFingerprintHash,
                GpsAccuracyMeters = gpsAccuracyMeters
            };

            await _checkInRepository.AddAsync(existingCheckIn, cancellationToken);

            if (registration.Tier == TicketTier.Vip && ev.ManagerUserId != Guid.Empty)
            {
                vipAlertNotif = new Notification
                {
                    UserId = ev.ManagerUserId,
                    Title = "★ Đón tiếp Khách VIP tại cổng",
                    Content = $"★ Đón tiếp VIP: {student.FullName} - {student.StudentCode ?? "SV"} vừa Check-in tại cổng (Ghế {registration.SeatLabel ?? "VIP"}).",
                    Type = NotificationType.CheckInConfirmed,
                    ReferenceUrl = $"/manager/events/{ev.Id}/registrations",
                    CreatedAt = now
                };
                await _notificationRepository.AddAsync(vipAlertNotif, cancellationToken);
            }

            if (!ev.RequireCheckOut)
            {
                registration.Status = RegistrationStatus.Attended;
                registration.UpdatedAt = now;
                _registrationRepository.Update(registration);

                await AwardAttendedReputationBonusAsync(student, ev, registration.Id, now, cancellationToken);

                completionNotif = new Notification
                {
                    UserId = student.Id,
                    Title = "Điểm danh hoàn thành!",
                    Content = $"Bạn đã hoàn thành tham dự sự kiện \"{ev.Title}\" (+{ev.DrlPoints} điểm rèn luyện).",
                    Type = NotificationType.CheckInConfirmed,
                    ReferenceUrl = "/student/drl",
                    CreatedAt = now
                };
                await _notificationRepository.AddAsync(completionNotif, cancellationToken);
            }
        }
        else
        {
            if (!ev.RequireCheckOut)
            {
                throw new ConflictException("Sự kiện này không yêu cầu Check-out.", "CHECKOUT_NOT_REQUIRED");
            }

            if (existingCheckIn is null)
            {
                throw new ConflictException("Sinh viên chưa Check-in nên không thể thực hiện Check-out.", "NOT_CHECKED_IN");
            }

            if (existingCheckIn.CheckOutTime.HasValue)
            {
                throw new ConflictException(
                    $"Sinh viên đã Check-out trước đó lúc {existingCheckIn.CheckOutTime.Value.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}.",
                    "ALREADY_CHECKED_OUT");
            }

            var checkOutCloseAt = ev.EndTime.AddMinutes(60);
            if (now > checkOutCloseAt)
            {
                throw new ConflictException(
                    "Đã quá thời hạn 60 phút sau khi kết thúc sự kiện để thực hiện Check-out.",
                    "CHECKOUT_WINDOW_CLOSED");
            }

            var eventDuration = ev.EndTime - ev.StartTime;
            var requiredDuration = TimeSpan.FromTicks(eventDuration.Ticks / 2);
            var effectiveAttendanceStart = existingCheckIn.CheckInTime > ev.StartTime
                ? existingCheckIn.CheckInTime
                : ev.StartTime;
            var attendedDuration = now - effectiveAttendanceStart;
            var meetsMinimumDuration = attendedDuration >= requiredDuration;
            var isWithinFinalWindow = now >= ev.EndTime.AddMinutes(-30);

            if (!meetsMinimumDuration && !isWithinFinalWindow)
            {
                throw new ConflictException(
                    $"Chưa đủ điều kiện Check-out. Sinh viên cần tham dự tối thiểu 50% thời lượng sự kiện ({Math.Ceiling(requiredDuration.TotalMinutes)} phút) hoặc thực hiện trong 30 phút cuối trước khi kết thúc.",
                    "CHECKOUT_TOO_EARLY");
            }

            existingCheckIn.CheckOutTime = now;
            existingCheckIn.CheckOutLatitude = latitude;
            existingCheckIn.CheckOutLongitude = longitude;
            if (verifiedByUserId.HasValue)
            {
                existingCheckIn.VerifiedByUserId = verifiedByUserId;
            }
            if (string.IsNullOrWhiteSpace(existingCheckIn.DeviceFingerprintHash) && !string.IsNullOrWhiteSpace(deviceFingerprintHash))
            {
                existingCheckIn.DeviceFingerprintHash = deviceFingerprintHash;
            }
            if (!existingCheckIn.GpsAccuracyMeters.HasValue && gpsAccuracyMeters.HasValue)
            {
                existingCheckIn.GpsAccuracyMeters = gpsAccuracyMeters;
            }
            existingCheckIn.UpdatedAt = now;
            _checkInRepository.Update(existingCheckIn);

            registration.Status = RegistrationStatus.Attended;
            registration.UpdatedAt = now;
            _registrationRepository.Update(registration);

            await AwardAttendedReputationBonusAsync(student, ev, registration.Id, now, cancellationToken);

            completionNotif = new Notification
            {
                UserId = student.Id,
                Title = "Check-out hoàn thành!",
                Content = $"Bạn đã hoàn tất Check-in & Check-out sự kiện \"{ev.Title}\" (+{ev.DrlPoints} điểm rèn luyện).",
                Type = NotificationType.CheckInConfirmed,
                ReferenceUrl = "/student/drl",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(completionNotif, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        if (completionNotif is not null)
        {
            await _realtimeNotifier.NotifyUserAsync(
                completionNotif.UserId,
                new RealtimeNotificationPayload(
                    completionNotif.Id,
                    completionNotif.Title,
                    completionNotif.Content,
                    completionNotif.Type,
                    completionNotif.ReferenceUrl,
                    completionNotif.CreatedAt),
                cancellationToken);
        }

        if (vipAlertNotif is not null)
        {
            await _realtimeNotifier.NotifyUserAsync(
                vipAlertNotif.UserId,
                new RealtimeNotificationPayload(
                    vipAlertNotif.Id,
                    vipAlertNotif.Title,
                    vipAlertNotif.Content,
                    vipAlertNotif.Type,
                    vipAlertNotif.ReferenceUrl,
                    vipAlertNotif.CreatedAt),
                cancellationToken);
        }

        // Broadcast live attendance counts + welcome banner to auditorium screen (event-room:{eventId})
        var allRegs = await _registrationRepository.GetByEventIdAsync(ev.Id, null, cancellationToken);
        var eligible = allRegs
            .Where(r => r.Status is RegistrationStatus.Confirmed or RegistrationStatus.Attended or RegistrationStatus.NoShow)
            .ToList();
        var checkedInCount = eligible.Count(r => r.CheckIn is not null);
        var completedCount = eligible.Count(r =>
            r.CheckIn is not null && (!ev.RequireCheckOut || r.CheckIn.CheckOutTime.HasValue));

        await _realtimeNotifier.BroadcastEventAttendanceAsync(
            ev.Id,
            new RealtimeAttendancePayload(
                ev.Id,
                checkedInCount,
                completedCount,
                eligible.Count,
                student.FullName,
                student.StudentCode,
                checkType.ToString(),
                now),
            cancellationToken);

        return new CheckInActionResultDto(
            registration.Id,
            ev.Id,
            ev.Title,
            student.FullName,
            student.StudentCode,
            checkType,
            registration.Status,
            method,
            existingCheckIn.CheckInTime,
            existingCheckIn.CheckOutTime,
            distanceMeters,
            verifiedByName,
            TicketTier: registration.Tier,
            IsExternalVipGuest: false,
            VipTitleOrOrganization: null,
            SeatLabel: registration.SeatLabel,
            ReceptionNote: null);
    }

    private async Task EnsureLiveQrPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken)
    {
        if (_permissionService is not null)
        {
            await _permissionService.EnsurePermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.ProjectLiveQr,
                "Bạn không có quyền chiếu mã QR động cho sự kiện này.",
                "FORBIDDEN_EVENT",
                cancellationToken);
            return;
        }

        await EventOwnershipHelper.EnsureCanManageEventAsync(
            ev,
            actorUserId,
            actorRole,
            _userRepository,
            "Bạn không phải Chủ nhiệm phụ trách sự kiện này để chiếu mã QR động.",
            "FORBIDDEN_EVENT",
            cancellationToken);
    }

    private async Task EnsureScannerPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken)
    {
        if (_permissionService is not null)
        {
            var errorCode = actorRole == UserRole.TicketScanner ? "FORBIDDEN_SCANNER_EVENT" : "FORBIDDEN_EVENT";
            var msg = actorRole == UserRole.TicketScanner
                ? "Bạn chưa được phân công soát vé cho sự kiện này."
                : "Bạn không có quyền điểm danh cho sự kiện này.";

            await _permissionService.EnsurePermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.OperateScanner,
                msg,
                errorCode,
                cancellationToken);
            return;
        }

        await EventOwnershipHelper.EnsureCanOperateCheckInDeskAsync(
            ev,
            actorUserId,
            actorRole,
            _userRepository,
            _scannerAssignmentRepository,
            cancellationToken: cancellationToken);
    }

    private async Task<TicketInspectionDto> BuildVipInspectionDtoAsync(
        EventVipGuest vipGuest,
        Event requestedEvent,
        CancellationToken cancellationToken)
    {
        var ticketEvent = vipGuest.Event
            ?? await _eventRepository.GetByIdAsync(vipGuest.EventId, cancellationToken)
            ?? requestedEvent;

        string? verifiedByName = vipGuest.VerifiedByUser?.FullName;
        if (verifiedByName is null && vipGuest.VerifiedByUserId.HasValue)
        {
            var verifier = await _userRepository.GetByIdAsync(vipGuest.VerifiedByUserId.Value, cancellationToken);
            verifiedByName = verifier?.FullName;
        }

        var isAssignedEventMatch = vipGuest.EventId == requestedEvent.Id;
        var now = _clock.UtcNow;

        TicketVerificationVerdict verdict;
        string verdictMessage;
        var canConfirmCheckIn = false;
        var canConfirmCheckOut = false;

        if (!isAssignedEventMatch)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = $"SAI SỰ KIỆN: Thiệp mời VIP này thuộc sự kiện \"{ticketEvent.Title}\", không khớp sự kiện đang kiểm soát.";
        }
        else if (vipGuest.Status == VipGuestStatus.Cancelled)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = "Thiệp mời VIP này đã bị hủy trước đó.";
        }
        else if (requestedEvent.Status != EventStatus.Approved)
        {
            verdict = TicketVerificationVerdict.CancelledOrInvalid;
            verdictMessage = "Sự kiện hiện không ở trạng thái mở cổng đón tiếp.";
        }
        else if (!vipGuest.CheckInTime.HasValue)
        {
            var checkInOpenAt = requestedEvent.StartTime.AddMinutes(-60);
            var checkInCloseAt = requestedEvent.EndTime.AddMinutes(30);

            if (now < checkInOpenAt)
            {
                verdict = TicketVerificationVerdict.CancelledOrInvalid;
                verdictMessage = $"Chưa đến khung giờ mở cổng đón tiếp (mở từ {checkInOpenAt.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}).";
            }
            else if (now > checkInCloseAt)
            {
                verdict = TicketVerificationVerdict.CancelledOrInvalid;
                verdictMessage = "Đã quá khung giờ đón tiếp Check-in của sự kiện này.";
            }
            else
            {
                verdict = TicketVerificationVerdict.EligibleForCheckIn;
                verdictMessage = $"★ THIỆP MỜI ĐẠI BIỂU VIP HỢP LỆ — Mời Quý Đại biểu qua cổng VIP (Ghế {vipGuest.SeatLabel}).";
                canConfirmCheckIn = true;
            }
        }
        else if (!requestedEvent.RequireCheckOut || vipGuest.CheckOutTime.HasValue || vipGuest.Status == VipGuestStatus.CheckedOut)
        {
            verdict = TicketVerificationVerdict.AlreadyCompleted;
            verdictMessage = vipGuest.CheckOutTime.HasValue
                ? $"Đại biểu VIP đã hoàn tất Check-in ({vipGuest.CheckInTime.Value.ToOffset(TimeSpan.FromHours(7)):HH:mm}) & Check-out ({vipGuest.CheckOutTime.Value.ToOffset(TimeSpan.FromHours(7)):HH:mm})."
                : $"Đại biểu VIP đã Check-in vào hội trường lúc {vipGuest.CheckInTime.Value.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}.";
        }
        else
        {
            verdict = TicketVerificationVerdict.EligibleForCheckOut;
            verdictMessage = $"ĐẠI BIỂU VIP ĐÃ CHECK-IN LÚC {vipGuest.CheckInTime.Value.ToOffset(TimeSpan.FromHours(7)):HH:mm} — Có thể xác nhận Check-out khi ra về.";
            canConfirmCheckOut = true;
        }

        return new TicketInspectionDto(
            vipGuest.Id,
            "KHÁCH VIP",
            vipGuest.FullName,
            vipGuest.Email ?? string.Empty,
            vipGuest.PhoneNumber,
            AvatarUrl: null,
            vipGuest.TitleOrOrganization,
            ReputationScore: 100,
            StudentIsActive: true,
            vipGuest.Id,
            vipGuest.TicketCode,
            vipGuest.EventId,
            ticketEvent.Title,
            requestedEvent.Id,
            isAssignedEventMatch,
            MapVipStatusToRegistrationStatus(vipGuest.Status),
            requestedEvent.RequireCheckOut,
            vipGuest.CheckInTime,
            vipGuest.CheckOutTime,
            verifiedByName,
            verdict,
            verdictMessage,
            canConfirmCheckIn,
            canConfirmCheckOut,
            TicketTier: TicketTier.Vip,
            IsExternalVipGuest: true,
            VipTitleOrOrganization: vipGuest.TitleOrOrganization,
            SeatLabel: vipGuest.SeatLabel,
            ReceptionNote: vipGuest.ReceptionNote);
    }

    private async Task<CheckInActionResultDto> ApplyVipGuestCheckInOrOutAsync(
        Event ev,
        EventVipGuest vipGuest,
        DynamicQrCheckType checkType,
        Guid staffUserId,
        string? verifiedByName,
        CancellationToken cancellationToken)
    {
        if (vipGuest.EventId != ev.Id)
        {
            throw new ConflictException("Mã vé VIP này thuộc về một sự kiện khác, không khớp sự kiện đang kiểm soát.", "EVENT_MISMATCH");
        }

        if (ev.Status != EventStatus.Approved)
        {
            throw new ConflictException("Sự kiện hiện không ở trạng thái mở cổng đón tiếp.", "EVENT_NOT_APPROVED");
        }

        if (vipGuest.Status == VipGuestStatus.Cancelled)
        {
            throw new ConflictException("Thiệp mời VIP này đã bị hủy.", "VIP_TICKET_CANCELLED");
        }

        var now = _clock.UtcNow;
        Notification? vipAlertNotif = null;

        if (checkType == DynamicQrCheckType.CheckIn)
        {
            var checkInOpenAt = ev.StartTime.AddMinutes(-60);
            var checkInCloseAt = ev.EndTime.AddMinutes(30);

            if (now < checkInOpenAt)
            {
                throw new ConflictException(
                    $"Chưa đến khung giờ mở cổng đón tiếp (mở từ {checkInOpenAt.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}).",
                    "CHECKIN_TOO_EARLY");
            }

            if (now > checkInCloseAt)
            {
                throw new ConflictException("Đã quá khung giờ đón tiếp Check-in của sự kiện này.", "CHECKIN_WINDOW_CLOSED");
            }

            if (vipGuest.CheckInTime.HasValue)
            {
                throw new ConflictException(
                    $"Đại biểu VIP đã Check-in trước đó lúc {vipGuest.CheckInTime.Value.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy}.",
                    "ALREADY_CHECKED_IN");
            }

            vipGuest.CheckInTime = now;
            vipGuest.Status = VipGuestStatus.CheckedIn;
            vipGuest.VerifiedByUserId = staffUserId;
            vipGuest.UpdatedAt = now;
            _vipGuestRepository!.Update(vipGuest);

            if (ev.ManagerUserId != Guid.Empty)
            {
                vipAlertNotif = new Notification
                {
                    UserId = ev.ManagerUserId,
                    Title = "★ Đón tiếp Khách VIP tại cổng",
                    Content = $"★ Đón tiếp VIP: {vipGuest.FullName} - {vipGuest.TitleOrOrganization} vừa Check-in tại cổng (Ghế {vipGuest.SeatLabel}).",
                    Type = NotificationType.CheckInConfirmed,
                    ReferenceUrl = $"/manager/events/{ev.Id}/registrations",
                    CreatedAt = now
                };
                await _notificationRepository.AddAsync(vipAlertNotif, cancellationToken);
            }
        }
        else
        {
            if (!ev.RequireCheckOut)
            {
                throw new ConflictException("Sự kiện này không yêu cầu Check-out.", "CHECKOUT_NOT_REQUIRED");
            }

            if (!vipGuest.CheckInTime.HasValue)
            {
                throw new ConflictException("Đại biểu VIP chưa Check-in nên không thể Check-out.", "NOT_CHECKED_IN");
            }

            if (vipGuest.CheckOutTime.HasValue)
            {
                throw new ConflictException("Đại biểu VIP đã Check-out trước đó.", "ALREADY_CHECKED_OUT");
            }

            vipGuest.CheckOutTime = now;
            vipGuest.Status = VipGuestStatus.CheckedOut;
            vipGuest.VerifiedByUserId = staffUserId;
            vipGuest.UpdatedAt = now;
            _vipGuestRepository!.Update(vipGuest);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        if (vipAlertNotif is not null)
        {
            await _realtimeNotifier.NotifyUserAsync(
                vipAlertNotif.UserId,
                new RealtimeNotificationPayload(
                    vipAlertNotif.Id,
                    vipAlertNotif.Title,
                    vipAlertNotif.Content,
                    vipAlertNotif.Type,
                    vipAlertNotif.ReferenceUrl,
                    vipAlertNotif.CreatedAt),
                cancellationToken);
        }

        // Broadcast updated attendance count including VIP guests
        var allRegs = await _registrationRepository.GetByEventIdAsync(ev.Id, null, cancellationToken);
        var eligible = allRegs
            .Where(r => r.Status is RegistrationStatus.Confirmed or RegistrationStatus.Attended or RegistrationStatus.NoShow)
            .ToList();
        var activeVips = (await _vipGuestRepository!.GetByEventIdAsync(ev.Id, cancellationToken))
            .Where(v => v.Status != VipGuestStatus.Cancelled)
            .ToList();

        var checkedInCount = eligible.Count(r => r.CheckIn is not null) + activeVips.Count(v => v.CheckInTime.HasValue);
        var completedCount = eligible.Count(r => r.CheckIn is not null && (!ev.RequireCheckOut || r.CheckIn.CheckOutTime.HasValue))
            + activeVips.Count(v => v.CheckInTime.HasValue && (!ev.RequireCheckOut || v.CheckOutTime.HasValue));

        await _realtimeNotifier.BroadcastEventAttendanceAsync(
            ev.Id,
            new RealtimeAttendancePayload(
                ev.Id,
                checkedInCount,
                completedCount,
                eligible.Count + activeVips.Count,
                $"★ VIP: {vipGuest.FullName}",
                vipGuest.SeatLabel,
                checkType.ToString(),
                now),
            cancellationToken);

        return new CheckInActionResultDto(
            vipGuest.Id,
            ev.Id,
            ev.Title,
            vipGuest.FullName,
            "KHÁCH VIP",
            checkType,
            MapVipStatusToRegistrationStatus(vipGuest.Status),
            CheckInMethod.TicketScan,
            vipGuest.CheckInTime!.Value,
            vipGuest.CheckOutTime,
            DistanceMeters: null,
            VerifiedByName: verifiedByName,
            TicketTier: TicketTier.Vip,
            IsExternalVipGuest: true,
            VipTitleOrOrganization: vipGuest.TitleOrOrganization,
            SeatLabel: vipGuest.SeatLabel,
            ReceptionNote: vipGuest.ReceptionNote);
    }

    private static RegistrationStatus MapVipStatusToRegistrationStatus(VipGuestStatus status) => status switch
    {
        VipGuestStatus.Invited => RegistrationStatus.Confirmed,
        VipGuestStatus.CheckedIn => RegistrationStatus.Attended,
        VipGuestStatus.CheckedOut => RegistrationStatus.Attended,
        VipGuestStatus.Cancelled => RegistrationStatus.Cancelled,
        _ => RegistrationStatus.Confirmed
    };

    private async Task AwardAttendedReputationBonusAsync(
        User student,
        Event ev,
        Guid registrationId,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        if (await _reputationLogRepository.ExistsAttendedBonusForRegistrationAsync(registrationId, cancellationToken))
        {
            return;
        }

        student.ReputationScore = Math.Clamp(student.ReputationScore + AttendedReputationBonus, 0, MaxReputationScore);
        if (student.ReputationScore >= UnlockReputationThreshold &&
            student.LockedUntil.HasValue &&
            student.LockedUntil.Value <= now)
        {
            student.LockedUntil = null;
        }

        student.UpdatedAt = now;
        _userRepository.Update(student);

        await _reputationLogRepository.AddAsync(new ReputationLog
        {
            UserId = student.Id,
            EventId = ev.Id,
            RegistrationId = registrationId,
            Delta = AttendedReputationBonus,
            ScoreAfter = student.ReputationScore,
            ReasonType = ReputationReasonType.AttendedBonus,
            Note = $"Hoàn thành tham dự đầy đủ sự kiện \"{ev.Title}\".",
            CreatedAt = now
        }, cancellationToken);
    }

    private async Task RecordSuspiciousAttemptAsync(
        Guid eventId,
        Guid studentId,
        SuspiciousCheckInAttemptType attemptType,
        string? deviceFingerprintHash,
        double? latitude,
        double? longitude,
        double? distanceMeters,
        double? accuracyMeters,
        string detailMessage,
        CancellationToken cancellationToken)
    {
        if (_suspiciousLogRepository is null)
        {
            return;
        }

        await _suspiciousLogRepository.AddAsync(new SuspiciousCheckInLog
        {
            EventId = eventId,
            StudentId = studentId,
            AttemptType = attemptType,
            DeviceFingerprintHash = deviceFingerprintHash,
            Latitude = latitude,
            Longitude = longitude,
            DistanceMeters = distanceMeters,
            AccuracyMeters = accuracyMeters,
            DetailMessage = detailMessage,
            CreatedAt = _clock.UtcNow
        }, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }
}
