using System.Security.Cryptography;
using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public class RegistrationService : IRegistrationService
{
    private const int MaxConcurrencyRetries = 3;
    private static readonly TimeSpan MinimumCancelLeadTime = TimeSpan.FromHours(2);

    private readonly IEventRepository _eventRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<RegisterEventRequest> _registerValidator;

    public RegistrationService(
        IEventRepository eventRepository,
        IRegistrationRepository registrationRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IDateTimeProvider clock,
        IValidator<RegisterEventRequest> registerValidator)
    {
        _eventRepository = eventRepository;
        _registrationRepository = registrationRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _registerValidator = registerValidator;
    }

    public async Task<RegistrationDto> RegisterAsync(
        Guid studentId,
        RegisterEventRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_registerValidator, request, cancellationToken);

        for (var attempt = 1; attempt <= MaxConcurrencyRetries; attempt++)
        {
            try
            {
                return await _unitOfWork.ExecuteInTransactionAsync(async ct =>
                {
                    var student = await _userRepository.GetByIdAsync(studentId, ct)
                        ?? throw new NotFoundException("Không tìm thấy tài khoản sinh viên.", "USER_NOT_FOUND");

                    if (student.IsLocked(_clock.UtcNow))
                    {
                        throw new ForbiddenException(
                            $"Tài khoản đang bị khóa đăng ký sự kiện đến {student.LockedUntil:dd/MM/yyyy HH:mm} UTC.",
                            "STUDENT_LOCKED");
                    }

                    // PostgreSQL row-level lock (FOR UPDATE) + xmin optimistic concurrency token
                    var ev = await _eventRepository.GetByIdForUpdateAsync(request.EventId, ct)
                        ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

                    if (ev.Status != EventStatus.Approved)
                    {
                        throw new ConflictException("Sự kiện hiện không mở đăng ký.", "EVENT_NOT_OPEN");
                    }

                    if (_clock.UtcNow > ev.RegistrationDeadline)
                    {
                        throw new ConflictException("Đã quá hạn đăng ký sự kiện.", "REGISTRATION_CLOSED");
                    }

                    var existingActive = await _registrationRepository.GetActiveByEventAndStudentAsync(ev.Id, studentId, ct);
                    if (existingActive is not null)
                    {
                        throw new ConflictException("Bạn đã đăng ký sự kiện này trước đó.", "ALREADY_REGISTERED");
                    }

                    var hasTimeConflict = await _registrationRepository.HasOverlappingConfirmedEventAsync(
                        studentId,
                        ev.StartTime,
                        ev.EndTime,
                        ev.Id,
                        ct);

                    if (hasTimeConflict)
                    {
                        throw new ConflictException(
                            "Khung giờ sự kiện này bị trùng với một sự kiện khác mà bạn đã được xác nhận (Confirmed).",
                            "SCHEDULE_CONFLICT");
                    }

                    var hasSlot = ev.HasAvailableSlot();
                    var status = hasSlot ? RegistrationStatus.Confirmed : RegistrationStatus.Waitlisted;
                    string? ticketCode = null;

                    if (hasSlot)
                    {
                        ev.IncrementRegisteredCount();
                        _eventRepository.Update(ev);
                        ticketCode = GenerateTicketCode();
                    }

                    var registration = new Registration
                    {
                        EventId = ev.Id,
                        StudentId = studentId,
                        RoleType = request.RoleType,
                        Status = status,
                        TicketCode = ticketCode,
                        RegisteredAt = _clock.UtcNow
                    };

                    await _registrationRepository.AddAsync(registration, ct);

                    if (status == RegistrationStatus.Confirmed)
                    {
                        await _notificationRepository.AddAsync(new Notification
                        {
                            UserId = studentId,
                            Title = "Đăng ký sự kiện thành công",
                            Content = $"Bạn đã có suất chính thức cho sự kiện \"{ev.Title}\". Mã vé: {ticketCode}.",
                            Type = NotificationType.RegistrationConfirmed,
                            ReferenceUrl = "/student/registrations"
                        }, ct);
                    }

                    await _unitOfWork.SaveChangesAsync(ct);

                    return MapDto(registration, ev);
                }, cancellationToken);
            }
            catch (ConflictException ex) when (ex.ErrorCode == "CONCURRENCY_CONFLICT" && attempt < MaxConcurrencyRetries)
            {
                await Task.Delay(TimeSpan.FromMilliseconds(25 * attempt), cancellationToken);
            }
        }

        throw new ConflictException("Hệ thống đang bận xử lý đăng ký đồng thời. Vui lòng thử lại.", "CONCURRENCY_CONFLICT");
    }

    public async Task<RegistrationDto> CancelByEventAsync(
        Guid studentId,
        Guid eventId,
        CancellationToken cancellationToken = default)
    {
        return await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            var ev = await _eventRepository.GetByIdForUpdateAsync(eventId, ct)
                ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

            var registration = await _registrationRepository.GetActiveByEventAndStudentAsync(eventId, studentId, ct)
                ?? throw new NotFoundException("Bạn chưa có lượt đăng ký hoạt động nào cho sự kiện này.", "REGISTRATION_NOT_FOUND");

            if (registration.Status is RegistrationStatus.Attended or RegistrationStatus.NoShow)
            {
                throw new ConflictException("Không thể hủy lượt đăng ký đã điểm danh hoặc đã kết thúc.", "INVALID_REGISTRATION_STATE");
            }

            // Must cancel at least 2 hours before event start time
            if (ev.StartTime - _clock.UtcNow < MinimumCancelLeadTime)
            {
                throw new ConflictException(
                    "Chỉ được phép hủy đăng ký trước giờ diễn ra sự kiện ít nhất 2 giờ.",
                    "CANCEL_WINDOW_CLOSED");
            }

            var wasConfirmed = registration.Status == RegistrationStatus.Confirmed;
            registration.Status = RegistrationStatus.Cancelled;
            registration.CancelledAt = _clock.UtcNow;
            registration.UpdatedAt = _clock.UtcNow;
            _registrationRepository.Update(registration);

            if (wasConfirmed)
            {
                var nextWaitlisted = await _registrationRepository.GetNextWaitlistedAsync(ev.Id, ct);
                if (nextWaitlisted is not null)
                {
                    nextWaitlisted.Status = RegistrationStatus.Confirmed;
                    nextWaitlisted.TicketCode ??= GenerateTicketCode();
                    nextWaitlisted.UpdatedAt = _clock.UtcNow;
                    _registrationRepository.Update(nextWaitlisted);

                    await _notificationRepository.AddAsync(new Notification
                    {
                        UserId = nextWaitlisted.StudentId,
                        Title = "Bạn đã được đôn từ danh sách chờ!",
                        Content = $"Bạn đã có suất chính thức tham gia sự kiện \"{ev.Title}\". Mã vé: {nextWaitlisted.TicketCode}.",
                        Type = NotificationType.WaitlistPromoted,
                        ReferenceUrl = "/student/registrations"
                    }, ct);
                }
                else
                {
                    ev.DecrementRegisteredCount();
                    _eventRepository.Update(ev);
                }
            }

            await _unitOfWork.SaveChangesAsync(ct);
            return MapDto(registration, ev);
        }, cancellationToken);
    }

    public async Task<IReadOnlyList<RegistrationDto>> GetMyRegistrationsAsync(
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        var items = await _registrationRepository.GetByStudentIdAsync(studentId, cancellationToken);
        return items.Select(r => MapDto(r, r.Event)).ToList();
    }

    public async Task<EventRegistrationsSummaryDto> GetEventRegistrationsAsync(
        Guid eventId,
        string? studentCodeSearch = null,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        var allRegs = await _registrationRepository.GetByEventIdAsync(eventId, null, cancellationToken);
        var filtered = string.IsNullOrWhiteSpace(studentCodeSearch)
            ? allRegs
            : await _registrationRepository.GetByEventIdAsync(eventId, studentCodeSearch, cancellationToken);

        return new EventRegistrationsSummaryDto(
            ev.Id,
            ev.Title,
            ev.MaxCapacity,
            ConfirmedCount: allRegs.Count(r => r.Status == RegistrationStatus.Confirmed),
            WaitlistedCount: allRegs.Count(r => r.Status == RegistrationStatus.Waitlisted),
            AttendedCount: allRegs.Count(r => r.Status == RegistrationStatus.Attended),
            NoShowCount: allRegs.Count(r => r.Status == RegistrationStatus.NoShow),
            CancelledCount: allRegs.Count(r => r.Status == RegistrationStatus.Cancelled),
            Participants: filtered.Select(r => new EventParticipantDto(
                r.Id,
                r.StudentId,
                r.Student?.StudentCode,
                r.Student?.FullName ?? string.Empty,
                r.Student?.Email ?? string.Empty,
                r.Student?.Faculty?.Name,
                r.RoleType,
                r.Status,
                r.TicketCode,
                r.RegisteredAt,
                r.CheckIn?.CheckInTime,
                r.CheckIn?.CheckOutTime)).ToList());
    }

    private static string GenerateTicketCode()
    {
        var hex = Convert.ToHexString(RandomNumberGenerator.GetBytes(5));
        return $"EVT-{DateTimeOffset.UtcNow:yyMMdd}-{hex}";
    }

    private static RegistrationDto MapDto(Registration r, Event? ev) => new(
        r.Id,
        r.EventId,
        ev?.Title ?? string.Empty,
        ev?.LocationName ?? string.Empty,
        ev?.StartTime ?? default,
        ev?.EndTime ?? default,
        ev?.DrlPoints ?? 0,
        ev?.RequireCheckOut ?? false,
        r.StudentId,
        r.RoleType,
        r.Status,
        r.TicketCode,
        r.RegisteredAt,
        r.CancelledAt,
        r.CheckIn?.CheckInTime,
        r.CheckIn?.CheckOutTime,
        r.Feedback is not null,
        r.Certificate?.Id,
        r.Certificate?.VerificationCode);
}
