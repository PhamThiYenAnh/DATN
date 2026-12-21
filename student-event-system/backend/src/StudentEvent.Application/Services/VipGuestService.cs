using System.Security.Cryptography;
using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.DTOs.VipGuests;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IVipGuestService
{
    Task<EventVipGuestListDto> GetEventVipGuestsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<EventVipGuestDto> CreateVipGuestAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CreateVipGuestRequest request,
        string? publicBaseUrl = null,
        CancellationToken cancellationToken = default);

    Task<EventVipGuestDto> UpdateVipGuestAsync(
        Guid eventId,
        Guid vipGuestId,
        Guid actorUserId,
        UserRole actorRole,
        UpdateVipGuestRequest request,
        CancellationToken cancellationToken = default);

    Task<EventVipGuestDto> CancelVipGuestAsync(
        Guid eventId,
        Guid vipGuestId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<EventParticipantDto> UpdateRegistrationTierAsync(
        Guid registrationId,
        Guid actorUserId,
        UserRole actorRole,
        UpdateRegistrationTierRequest request,
        CancellationToken cancellationToken = default);

    Task<PublicVipTicketDto> GetPublicVipTicketAsync(
        string ticketCode,
        CancellationToken cancellationToken = default);
}

public class VipGuestService : IVipGuestService
{
    private const string TicketAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    private readonly IEventRepository _eventRepository;
    private readonly IEventVipGuestRepository _vipGuestRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IEventPermissionService _permissionService;
    private readonly IEmailService _emailService;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<CreateVipGuestRequest> _createValidator;
    private readonly IValidator<UpdateVipGuestRequest> _updateValidator;
    private readonly IValidator<UpdateRegistrationTierRequest> _tierValidator;
    private readonly IRealtimeNotifier _realtimeNotifier;

    public VipGuestService(
        IEventRepository eventRepository,
        IEventVipGuestRepository vipGuestRepository,
        IRegistrationRepository registrationRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IEventPermissionService permissionService,
        IEmailService emailService,
        IUnitOfWork unitOfWork,
        IDateTimeProvider clock,
        IValidator<CreateVipGuestRequest> createValidator,
        IValidator<UpdateVipGuestRequest> updateValidator,
        IValidator<UpdateRegistrationTierRequest> tierValidator,
        IRealtimeNotifier? realtimeNotifier = null)
    {
        _eventRepository = eventRepository;
        _vipGuestRepository = vipGuestRepository;
        _registrationRepository = registrationRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _permissionService = permissionService;
        _emailService = emailService;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _tierValidator = tierValidator;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
    }

    public async Task<EventVipGuestListDto> GetEventVipGuestsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await _permissionService.EnsurePermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.ManageVip,
            "Bạn không có quyền quản lý Khách VIP cho sự kiện này.",
            "FORBIDDEN_MANAGE_VIP",
            cancellationToken);

        var guests = await _vipGuestRepository.GetByEventIdAsync(eventId, cancellationToken);
        var externalActive = guests.Count(g => g.Status != VipGuestStatus.Cancelled);
        var upgradedStudents = await _registrationRepository.CountActiveVipByEventIdAsync(eventId, cancellationToken);
        var occupied = externalActive + upgradedStudents;
        var remaining = Math.Max(0, ev.VipCapacity - occupied);

        return new EventVipGuestListDto(
            ev.Id,
            ev.Title,
            ev.VipCapacity,
            externalActive,
            upgradedStudents,
            occupied,
            remaining,
            guests.Select(MapDto).ToList());
    }

    public async Task<EventVipGuestDto> CreateVipGuestAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CreateVipGuestRequest request,
        string? publicBaseUrl = null,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, cancellationToken);

        var (guest, evTitle, evLocation, evStart) = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            var ev = await _eventRepository.GetByIdForUpdateAsync(eventId, ct)
                ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

            await _permissionService.EnsurePermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.ManageVip,
                "Bạn không có quyền tạo Thiệp mời Khách VIP cho sự kiện này.",
                "FORBIDDEN_MANAGE_VIP",
                ct);

            if (ev.Status is EventStatus.Completed or EventStatus.Cancelled)
            {
                throw new ConflictException(
                    "Không thể phát hành thiệp mời VIP cho sự kiện đã kết thúc hoặc đã hủy.",
                    "INVALID_EVENT_STATUS");
            }

            if (ev.VipCapacity <= 0)
            {
                throw new ConflictException(
                    "Sự kiện chưa cấu hình quỹ ghế Khách VIP (VipCapacity = 0). Vui lòng bật quỹ ghế VIP trong phần Chỉnh sửa sự kiện trước.",
                    "VIP_CAPACITY_DISABLED");
            }

            var existingGuests = await _vipGuestRepository.GetByEventIdAsync(eventId, ct);
            var activeExternal = existingGuests.Count(g => g.Status != VipGuestStatus.Cancelled);
            var activeUpgradedStudents = await _registrationRepository.CountActiveVipByEventIdAsync(eventId, ct);

            if (activeExternal + activeUpgradedStudents >= ev.VipCapacity)
            {
                throw new ConflictException(
                    $"Quỹ ghế Khách VIP / Đại biểu đã đầy ({activeExternal + activeUpgradedStudents}/{ev.VipCapacity} ghế).",
                    "VIP_CAPACITY_FULL");
            }

            var seatLabel = string.IsNullOrWhiteSpace(request.SeatLabel)
                ? SuggestNextSeatLabel(existingGuests)
                : request.SeatLabel.Trim();

            var now = _clock.UtcNow;
            var ticketCode = GenerateVipTicketCode(now);

            var entity = new EventVipGuest
            {
                EventId = ev.Id,
                FullName = request.FullName.Trim(),
                TitleOrOrganization = request.TitleOrOrganization.Trim(),
                Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant(),
                PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
                SeatLabel = seatLabel,
                ReceptionNote = string.IsNullOrWhiteSpace(request.ReceptionNote) ? null : request.ReceptionNote.Trim(),
                TicketCode = ticketCode,
                Status = VipGuestStatus.Invited,
                CreatedByUserId = actorUserId,
                CreatedAt = now
            };

            await _vipGuestRepository.AddAsync(entity, ct);
            await _unitOfWork.SaveChangesAsync(ct);

            return (entity, ev.Title, ev.LocationName, ev.StartTime);
        }, cancellationToken);

        // Best-effort VIP invitation email (never fails creation if dev SMTP is unconfigured)
        if (!string.IsNullOrWhiteSpace(guest.Email))
        {
            try
            {
                var baseUrl = string.IsNullOrWhiteSpace(publicBaseUrl) ? string.Empty : publicBaseUrl.TrimEnd('/');
                var passLink = string.IsNullOrEmpty(baseUrl)
                    ? $"/vip-ticket/{Uri.EscapeDataString(guest.TicketCode)}"
                    : $"{baseUrl}/vip-ticket/{Uri.EscapeDataString(guest.TicketCode)}";
                var startLocal = evStart.ToOffset(TimeSpan.FromHours(7)).ToString("HH:mm dd/MM/yyyy");

                var html =
                    $"<p>Trân trọng kính mời <strong>{guest.FullName}</strong> ({guest.TitleOrOrganization}),</p>" +
                    $"<p>Trường Đại học Đại Nam trân trọng kính mời Quý Đại biểu tham dự sự kiện <strong>{evTitle}</strong>.</p>" +
                    $"<ul>" +
                    $"<li><strong>Thời gian:</strong> {startLocal} (GMT+7)</li>" +
                    $"<li><strong>Địa điểm:</strong> {evLocation}</li>" +
                    $"<li><strong>Khu vực ghế Đại biểu:</strong> {guest.SeatLabel}</li>" +
                    $"<li><strong>Mã Thiệp mời VIP:</strong> <code>{guest.TicketCode}</code></li>" +
                    $"</ul>" +
                    $"<p>Quý vị vui lòng mở Thiệp mời Điện tử QR tại: <a href=\"{passLink}\">{passLink}</a></p>";

                await _emailService.SendAsync(
                    guest.Email,
                    $"[DNU UniEvent] Trân trọng kính mời Đại biểu VIP: {evTitle}",
                    html,
                    cancellationToken);
            }
            catch
            {
                // Ignore SMTP transport failures in dev/offline environments
            }
        }

        var loaded = await _vipGuestRepository.GetByIdWithDetailsAsync(guest.Id, cancellationToken) ?? guest;
        return MapDto(loaded);
    }

    public async Task<EventVipGuestDto> UpdateVipGuestAsync(
        Guid eventId,
        Guid vipGuestId,
        Guid actorUserId,
        UserRole actorRole,
        UpdateVipGuestRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, cancellationToken);

        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await _permissionService.EnsurePermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.ManageVip,
            "Bạn không có quyền chỉnh sửa Khách VIP của sự kiện này.",
            "FORBIDDEN_MANAGE_VIP",
            cancellationToken);

        var guest = await _vipGuestRepository.GetByIdWithDetailsAsync(vipGuestId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy thông tin Khách VIP.", "VIP_GUEST_NOT_FOUND");

        if (guest.EventId != eventId)
        {
            throw new NotFoundException("Khách VIP không thuộc sự kiện này.", "VIP_GUEST_NOT_FOUND");
        }

        if (guest.Status == VipGuestStatus.Cancelled)
        {
            throw new ConflictException("Không thể chỉnh sửa thiệp mời VIP đã bị hủy.", "VIP_GUEST_CANCELLED");
        }

        guest.FullName = request.FullName.Trim();
        guest.TitleOrOrganization = request.TitleOrOrganization.Trim();
        guest.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant();
        guest.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        guest.SeatLabel = request.SeatLabel.Trim();
        guest.ReceptionNote = string.IsNullOrWhiteSpace(request.ReceptionNote) ? null : request.ReceptionNote.Trim();
        guest.UpdatedAt = _clock.UtcNow;

        _vipGuestRepository.Update(guest);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var reloaded = await _vipGuestRepository.GetByIdWithDetailsAsync(guest.Id, cancellationToken) ?? guest;
        return MapDto(reloaded);
    }

    public async Task<EventVipGuestDto> CancelVipGuestAsync(
        Guid eventId,
        Guid vipGuestId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await _permissionService.EnsurePermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.ManageVip,
            "Bạn không có quyền hủy thiệp mời Khách VIP của sự kiện này.",
            "FORBIDDEN_MANAGE_VIP",
            cancellationToken);

        var guest = await _vipGuestRepository.GetByIdWithDetailsAsync(vipGuestId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy thông tin Khách VIP.", "VIP_GUEST_NOT_FOUND");

        if (guest.EventId != eventId)
        {
            throw new NotFoundException("Khách VIP không thuộc sự kiện này.", "VIP_GUEST_NOT_FOUND");
        }

        if (guest.Status == VipGuestStatus.Cancelled)
        {
            return MapDto(guest);
        }

        if (guest.Status is VipGuestStatus.CheckedIn or VipGuestStatus.CheckedOut)
        {
            throw new ConflictException("Không thể hủy thiệp mời VIP đã Check-in tại cổng.", "VIP_GUEST_ALREADY_CHECKED_IN");
        }

        guest.Status = VipGuestStatus.Cancelled;
        guest.UpdatedAt = _clock.UtcNow;
        _vipGuestRepository.Update(guest);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        return MapDto(guest);
    }

    public async Task<EventParticipantDto> UpdateRegistrationTierAsync(
        Guid registrationId,
        Guid actorUserId,
        UserRole actorRole,
        UpdateRegistrationTierRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_tierValidator, request, cancellationToken);

        var (participantDto, upgradeNotif) = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            var reg = await _registrationRepository.GetByIdWithDetailsAsync(registrationId, ct)
                ?? throw new NotFoundException("Không tìm thấy lượt đăng ký sinh viên.", "REGISTRATION_NOT_FOUND");

            var ev = await _eventRepository.GetByIdForUpdateAsync(reg.EventId, ct)
                ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

            await _permissionService.EnsurePermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.ManageVip,
                "Bạn không có quyền nâng/hạ hạng vé VIP cho sự kiện này.",
                "FORBIDDEN_MANAGE_VIP",
                ct);

            if (reg.Status is not (RegistrationStatus.Confirmed or RegistrationStatus.Attended))
            {
                throw new ConflictException(
                    "Chỉ có thể nâng hoặc hạ hạng vé đối với sinh viên đang ở trạng thái Chính thức (Confirmed) hoặc Đã tham dự (Attended).",
                    "INVALID_REGISTRATION_STATE");
            }

            var now = _clock.UtcNow;
            Notification? notif = null;

            if (request.Tier == TicketTier.Vip)
            {
                var isUpgradingFromStandard = reg.Tier != TicketTier.Vip;
                if (isUpgradingFromStandard && ev.VipCapacity > 0)
                {
                    var activeExternal = await _vipGuestRepository.CountActiveByEventIdAsync(ev.Id, ct);
                    var activeUpgradedStudents = await _registrationRepository.CountActiveVipByEventIdAsync(ev.Id, ct);
                    if (activeExternal + activeUpgradedStudents >= ev.VipCapacity)
                    {
                        throw new ConflictException(
                            $"Quỹ ghế Khách VIP của sự kiện đã đầy ({activeExternal + activeUpgradedStudents}/{ev.VipCapacity} ghế).",
                            "VIP_CAPACITY_FULL");
                    }
                }

                var seat = string.IsNullOrWhiteSpace(request.SeatLabel)
                    ? (string.IsNullOrWhiteSpace(reg.SeatLabel) ? "VIP-SV" : reg.SeatLabel)
                    : request.SeatLabel.Trim();

                reg.Tier = TicketTier.Vip;
                reg.SeatLabel = seat;
                reg.UpdatedAt = now;
                _registrationRepository.Update(reg);

                if (isUpgradingFromStandard)
                {
                    notif = new Notification
                    {
                        UserId = reg.StudentId,
                        Title = "★ Vé của bạn đã được nâng hạng VIP!",
                        Content = $"Ban tổ chức sự kiện \"{ev.Title}\" đã nâng hạng vé của bạn lên Hạng VIP (Vị trí ghế: {seat}).",
                        Type = NotificationType.RegistrationConfirmed,
                        ReferenceUrl = "/student/registrations",
                        CreatedAt = now
                    };
                    await _notificationRepository.AddAsync(notif, ct);
                }
            }
            else
            {
                reg.Tier = TicketTier.Standard;
                reg.SeatLabel = null;
                reg.UpdatedAt = now;
                _registrationRepository.Update(reg);
            }

            await _unitOfWork.SaveChangesAsync(ct);

            var dto = new EventParticipantDto(
                reg.Id,
                reg.StudentId,
                reg.Student?.StudentCode,
                reg.Student?.FullName ?? string.Empty,
                reg.Student?.Email ?? string.Empty,
                reg.Student?.Faculty?.Name,
                reg.Status,
                reg.TicketCode,
                reg.RegisteredAt,
                reg.CheckIn?.CheckInTime,
                reg.CheckIn?.CheckOutTime,
                reg.Tier,
                reg.SeatLabel);

            return (dto, notif);
        }, cancellationToken);

        if (upgradeNotif is not null)
        {
            await _realtimeNotifier.NotifyUserAsync(
                upgradeNotif.UserId,
                new RealtimeNotificationPayload(
                    upgradeNotif.Id,
                    upgradeNotif.Title,
                    upgradeNotif.Content,
                    upgradeNotif.Type,
                    upgradeNotif.ReferenceUrl,
                    upgradeNotif.CreatedAt),
                cancellationToken);
        }

        return participantDto;
    }

    public async Task<PublicVipTicketDto> GetPublicVipTicketAsync(
        string ticketCode,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(ticketCode))
        {
            throw new NotFoundException("Mã thiệp mời VIP không hợp lệ.", "VIP_TICKET_NOT_FOUND");
        }

        var guest = await _vipGuestRepository.GetByTicketCodeAsync(ticketCode.Trim(), cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy thiệp mời VIP với mã này.", "VIP_TICKET_NOT_FOUND");

        var ev = guest.Event
            ?? await _eventRepository.GetByIdWithDetailsAsync(guest.EventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện của thiệp mời VIP.", "EVENT_NOT_FOUND");

        return new PublicVipTicketDto(
            guest.TicketCode,
            guest.FullName,
            guest.TitleOrOrganization,
            guest.SeatLabel,
            guest.ReceptionNote,
            guest.Status,
            guest.CheckInTime,
            guest.CheckOutTime,
            ev.Id,
            ev.Title,
            ev.Description,
            ev.Faculty?.Name ?? "Trường Đại học Đại Nam",
            ev.StartTime,
            ev.EndTime,
            ev.LocationName,
            ev.Latitude,
            ev.Longitude,
            ev.CheckInRadiusMeters,
            ev.PosterUrl,
            ev.Status);
    }

    private static string SuggestNextSeatLabel(IReadOnlyList<EventVipGuest> existingGuests)
    {
        var used = existingGuests
            .Where(g => g.Status != VipGuestStatus.Cancelled)
            .Select(g => g.SeatLabel.Trim().ToUpperInvariant())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        for (var i = 1; i <= 500; i++)
        {
            var candidate = $"VIP-A{i:D2}";
            if (!used.Contains(candidate))
            {
                return candidate;
            }
        }

        return $"VIP-{existingGuests.Count + 1:D3}";
    }

    private static string GenerateVipTicketCode(DateTimeOffset utcNow)
    {
        Span<byte> randomBytes = stackalloc byte[6];
        RandomNumberGenerator.Fill(randomBytes);
        Span<char> suffix = stackalloc char[6];
        for (var i = 0; i < 6; i++)
        {
            suffix[i] = TicketAlphabet[randomBytes[i] % TicketAlphabet.Length];
        }

        return $"DNU-VIP-{utcNow:yyMMdd}-{new string(suffix)}";
    }

    private static EventVipGuestDto MapDto(EventVipGuest v) => new(
        v.Id,
        v.EventId,
        v.FullName,
        v.TitleOrOrganization,
        v.Email,
        v.PhoneNumber,
        v.SeatLabel,
        v.ReceptionNote,
        v.TicketCode,
        v.Status,
        v.CheckInTime,
        v.CheckOutTime,
        v.VerifiedByUser?.FullName,
        v.CreatedByUser?.FullName ?? "Ban tổ chức",
        v.CreatedAt);
}
