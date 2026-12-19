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
        DynamicQrCheckType checkType,
        CancellationToken cancellationToken = default);

    Task<CheckInActionResultDto> ScanDynamicQrAsync(
        Guid studentId,
        ScanDynamicQrRequest request,
        CancellationToken cancellationToken = default);

    Task<CheckInActionResultDto> ScanTicketOrManualAsync(
        Guid staffUserId,
        ScanTicketRequest request,
        CancellationToken cancellationToken = default);

    Task<EventAttendanceSummaryDto> GetEventAttendanceAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);
}

public class CheckInService : ICheckInService
{
    private readonly IEventRepository _eventRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly ICheckInRepository _checkInRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IQrSecurityService _qrSecurityService;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<ScanDynamicQrRequest> _scanDynamicValidator;
    private readonly IValidator<ScanTicketRequest> _scanTicketValidator;

    public CheckInService(
        IEventRepository eventRepository,
        IRegistrationRepository registrationRepository,
        ICheckInRepository checkInRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IQrSecurityService qrSecurityService,
        IDateTimeProvider clock,
        IValidator<ScanDynamicQrRequest> scanDynamicValidator,
        IValidator<ScanTicketRequest> scanTicketValidator)
    {
        _eventRepository = eventRepository;
        _registrationRepository = registrationRepository;
        _checkInRepository = checkInRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _qrSecurityService = qrSecurityService;
        _clock = clock;
        _scanDynamicValidator = scanDynamicValidator;
        _scanTicketValidator = scanTicketValidator;
    }

    public async Task<DynamicQrResponseDto> GetDynamicQrAsync(
        Guid eventId,
        DynamicQrCheckType checkType,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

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

        double? distanceMeters = null;
        if (ev.Latitude.HasValue && ev.Longitude.HasValue)
        {
            if (!request.Latitude.HasValue || !request.Longitude.HasValue)
            {
                throw new Domain.Exceptions.ValidationException(
                    "Location",
                    "Sự kiện yêu cầu xác thực vị trí GPS. Vui lòng bật định vị trên điện thoại.");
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
                throw new ForbiddenException(
                    $"Bạn đang ở cách địa điểm sự kiện {distanceMeters:F0}m (vượt quá bán kính cho phép {ev.CheckInRadiusMeters}m).",
                    "OUT_OF_GPS_RADIUS");
            }
        }

        var registration = await _registrationRepository.GetActiveByEventAndStudentAsync(ev.Id, studentId, cancellationToken)
            ?? throw new NotFoundException("Bạn chưa đăng ký sự kiện này.", "REGISTRATION_NOT_FOUND");

        var student = await _userRepository.GetByIdAsync(studentId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sinh viên.", "USER_NOT_FOUND");

        return await ApplyCheckInOrOutAsync(
            ev,
            registration,
            student,
            checkType,
            CheckInMethod.DynamicQR,
            request.Latitude,
            request.Longitude,
            verifiedByUserId: null,
            distanceMeters,
            cancellationToken);
    }

    public async Task<CheckInActionResultDto> ScanTicketOrManualAsync(
        Guid staffUserId,
        ScanTicketRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_scanTicketValidator, request, cancellationToken);

        Registration? registration;
        CheckInMethod method;

        if (!string.IsNullOrWhiteSpace(request.TicketCode))
        {
            registration = await _registrationRepository.GetByTicketCodeAsync(request.TicketCode.Trim(), cancellationToken)
                ?? throw new NotFoundException($"Không tìm thấy vé với mã '{request.TicketCode}'.", "TICKET_NOT_FOUND");

            if (request.EventId.HasValue && registration.EventId != request.EventId.Value)
            {
                throw new ConflictException("Mã vé này thuộc về một sự kiện khác.", "EVENT_MISMATCH");
            }

            method = CheckInMethod.DynamicQR;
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

        var participant = await _userRepository.GetByIdAsync(registration.StudentId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sinh viên.", "USER_NOT_FOUND");

        return await ApplyCheckInOrOutAsync(
            ev,
            registration,
            participant,
            request.CheckType,
            method,
            latitude: null,
            longitude: null,
            verifiedByUserId: staffUserId,
            distanceMeters: null,
            cancellationToken);
    }

    public async Task<EventAttendanceSummaryDto> GetEventAttendanceAsync(
        Guid eventId,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        var regs = await _registrationRepository.GetByEventIdAsync(eventId, null, cancellationToken);
        var eligible = regs
            .Where(r => r.Status is RegistrationStatus.Confirmed or RegistrationStatus.Attended or RegistrationStatus.NoShow)
            .ToList();

        var items = eligible.Select(r =>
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
                r.CheckIn?.CheckInMethod);
        }).ToList();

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

    private async Task<CheckInActionResultDto> ApplyCheckInOrOutAsync(
        Event ev,
        Registration registration,
        User student,
        DynamicQrCheckType checkType,
        CheckInMethod method,
        double? latitude,
        double? longitude,
        Guid? verifiedByUserId,
        double? distanceMeters,
        CancellationToken cancellationToken)
    {
        if (registration.Status == RegistrationStatus.Waitlisted)
        {
            throw new ConflictException("Sinh viên đang ở danh sách chờ (Waitlist), chưa có suất chính thức.", "WAITLISTED_CANNOT_CHECKIN");
        }

        if (registration.Status == RegistrationStatus.Cancelled)
        {
            throw new ConflictException("Lượt đăng ký này đã bị hủy.", "REGISTRATION_CANCELLED");
        }

        var now = _clock.UtcNow;
        var existingCheckIn = await _checkInRepository.GetByRegistrationIdAsync(registration.Id, cancellationToken);

        if (checkType == DynamicQrCheckType.CheckIn)
        {
            if (existingCheckIn is not null)
            {
                throw new ConflictException(
                    $"Sinh viên đã Check-in trước đó lúc {existingCheckIn.CheckInTime:HH:mm dd/MM/yyyy}.",
                    "ALREADY_CHECKED_IN");
            }

            existingCheckIn = new CheckIn
            {
                RegistrationId = registration.Id,
                CheckInTime = now,
                Latitude = latitude,
                Longitude = longitude,
                CheckInMethod = method,
                VerifiedByUserId = verifiedByUserId
            };

            await _checkInRepository.AddAsync(existingCheckIn, cancellationToken);

            if (!ev.RequireCheckOut)
            {
                registration.Status = RegistrationStatus.Attended;
                registration.UpdatedAt = now;
                _registrationRepository.Update(registration);

                await _notificationRepository.AddAsync(new Notification
                {
                    UserId = student.Id,
                    Title = "Điểm danh hoàn thành!",
                    Content = $"Bạn đã hoàn thành tham dự sự kiện \"{ev.Title}\" (+{ev.DrlPoints} điểm rèn luyện).",
                    Type = NotificationType.CheckInConfirmed,
                    ReferenceUrl = "/student/drl"
                }, cancellationToken);
            }
        }
        else
        {
            if (existingCheckIn is null)
            {
                throw new ConflictException("Sinh viên chưa Check-in nên không thể thực hiện Check-out.", "NOT_CHECKED_IN");
            }

            if (existingCheckIn.CheckOutTime.HasValue)
            {
                throw new ConflictException(
                    $"Sinh viên đã Check-out trước đó lúc {existingCheckIn.CheckOutTime:HH:mm dd/MM/yyyy}.",
                    "ALREADY_CHECKED_OUT");
            }

            existingCheckIn.CheckOutTime = now;
            existingCheckIn.CheckOutLatitude = latitude;
            existingCheckIn.CheckOutLongitude = longitude;
            existingCheckIn.UpdatedAt = now;
            _checkInRepository.Update(existingCheckIn);

            registration.Status = RegistrationStatus.Attended;
            registration.UpdatedAt = now;
            _registrationRepository.Update(registration);

            await _notificationRepository.AddAsync(new Notification
            {
                UserId = student.Id,
                Title = "Check-out hoàn thành!",
                Content = $"Bạn đã hoàn tất Check-in & Check-out sự kiện \"{ev.Title}\" (+{ev.DrlPoints} điểm rèn luyện).",
                Type = NotificationType.CheckInConfirmed,
                ReferenceUrl = "/student/drl"
            }, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);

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
            distanceMeters);
    }
}
