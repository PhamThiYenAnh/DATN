using System.Security.Cryptography;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public record PromotedRegistrationInfo(
    Guid RegistrationId,
    Guid StudentId,
    string StudentEmail,
    string StudentFullName,
    string TicketCode,
    Guid NotificationId = default);

public interface IWaitlistPromotionService
{
    /// <summary>
    /// Promotes eligible waitlisted registrations in FIFO order (RegisteredAt ascending)
    /// while the event has available slots. Must run inside a transaction holding FOR UPDATE on ev.
    /// Does not call SaveChangesAsync.
    /// </summary>
    Task<IReadOnlyList<PromotedRegistrationInfo>> PromoteEligibleAsync(
        Event ev,
        CancellationToken cancellationToken = default);

    Task SendPromotionEmailsAsync(
        Event ev,
        IReadOnlyList<PromotedRegistrationInfo> promoted,
        CancellationToken cancellationToken = default);
}

public class WaitlistPromotionService : IWaitlistPromotionService
{
    private readonly IEventRepository _eventRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IEmailService _emailService;
    private readonly IDateTimeProvider _clock;
    private readonly IRealtimeNotifier _realtimeNotifier;

    public WaitlistPromotionService(
        IEventRepository eventRepository,
        IRegistrationRepository registrationRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IEmailService emailService,
        IDateTimeProvider clock,
        IRealtimeNotifier? realtimeNotifier = null)
    {
        _eventRepository = eventRepository;
        _registrationRepository = registrationRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _emailService = emailService;
        _clock = clock;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
    }

    public async Task<IReadOnlyList<PromotedRegistrationInfo>> PromoteEligibleAsync(
        Event ev,
        CancellationToken cancellationToken = default)
    {
        var promoted = new List<PromotedRegistrationInfo>();
        if (ev.Status != EventStatus.Approved || !ev.HasAvailableSlot())
        {
            return promoted;
        }

        var now = _clock.UtcNow;
        var waitlistedCandidates = await _registrationRepository.GetWaitlistedFifoWithStudentsAsync(ev.Id, cancellationToken);

        foreach (var candidate in waitlistedCandidates)
        {
            if (!ev.HasAvailableSlot())
            {
                break;
            }

            var student = candidate.Student ?? await _userRepository.GetByIdAsync(candidate.StudentId, cancellationToken);
            if (student is null || !student.IsActive || student.IsLocked(now))
            {
                continue;
            }

            var hasOverlap = await _registrationRepository.HasOverlappingConfirmedEventAsync(
                candidate.StudentId,
                ev.StartTime,
                ev.EndTime,
                ev.Id,
                cancellationToken);

            if (hasOverlap)
            {
                continue;
            }

            ev.IncrementRegisteredCount();
            _eventRepository.Update(ev);

            candidate.Status = RegistrationStatus.Confirmed;
            candidate.TicketCode ??= GenerateTicketCode(now);
            candidate.UpdatedAt = now;
            _registrationRepository.Update(candidate);

            var notif = new Notification
            {
                UserId = candidate.StudentId,
                Title = "Bạn đã được đôn từ danh sách chờ!",
                Content = $"Bạn đã có suất chính thức tham gia sự kiện \"{ev.Title}\". Mã vé: {candidate.TicketCode}.",
                Type = NotificationType.WaitlistPromoted,
                ReferenceUrl = "/student/registrations",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(notif, cancellationToken);

            promoted.Add(new PromotedRegistrationInfo(
                candidate.Id,
                candidate.StudentId,
                student.Email,
                student.FullName,
                candidate.TicketCode,
                notif.Id));
        }

        return promoted;
    }

    public async Task SendPromotionEmailsAsync(
        Event ev,
        IReadOnlyList<PromotedRegistrationInfo> promoted,
        CancellationToken cancellationToken = default)
    {
        var now = _clock.UtcNow;
        foreach (var item in promoted)
        {
            await _realtimeNotifier.NotifyUserAsync(
                item.StudentId,
                new RealtimeNotificationPayload(
                    item.NotificationId != Guid.Empty ? item.NotificationId : Guid.NewGuid(),
                    "Bạn đã được đôn từ danh sách chờ!",
                    $"Bạn đã có suất chính thức tham gia sự kiện \"{ev.Title}\". Mã vé: {item.TicketCode}.",
                    NotificationType.WaitlistPromoted,
                    "/student/registrations",
                    now),
                cancellationToken);

            if (string.IsNullOrWhiteSpace(item.StudentEmail))
            {
                continue;
            }

            var startLocal = ev.StartTime.ToOffset(TimeSpan.FromHours(7)).ToString("HH:mm dd/MM/yyyy");
            var subject = $"[DNU UniEvent] Bạn đã có suất chính thức tham gia sự kiện: {ev.Title}";
            var htmlBody =
                $"<p>Xin chào <strong>{item.StudentFullName}</strong>,</p>" +
                $"<p>Chúc mừng bạn đã được hệ thống tự động đôn từ danh sách chờ (Waitlist) lên suất chính thức cho sự kiện <strong>{ev.Title}</strong>.</p>" +
                $"<ul>" +
                $"<li><strong>Mã vé điện tử:</strong> {item.TicketCode}</li>" +
                $"<li><strong>Thời gian:</strong> {startLocal} (GMT+7)</li>" +
                $"<li><strong>Địa điểm:</strong> {ev.LocationName}</li>" +
                $"</ul>" +
                $"<p>Vui lòng có mặt đúng giờ để điểm danh.</p>";

            await _emailService.SendAsync(item.StudentEmail, subject, htmlBody, cancellationToken);
        }
    }

    private static string GenerateTicketCode(DateTimeOffset utcNow)
    {
        var hex = Convert.ToHexString(RandomNumberGenerator.GetBytes(5));
        return $"DNU-{utcNow:yyMMdd}-{hex}";
    }
}
