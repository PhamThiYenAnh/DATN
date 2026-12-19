using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;

namespace StudentEvent.Infrastructure.Jobs;

public class EventReminderJob
{
    private readonly StudentEventDbContext _dbContext;
    private readonly IEmailService _emailService;
    private readonly ILogger<EventReminderJob> _logger;

    public EventReminderJob(
        StudentEventDbContext dbContext,
        IEmailService emailService,
        ILogger<EventReminderJob> logger)
    {
        _dbContext = dbContext;
        _emailService = emailService;
        _logger = logger;
    }

    /// <summary>
    /// Recurring job (every 15 minutes): detects Approved events starting within 24h or 1h
    /// and dispatches reminder emails + in-app notifications without duplicating sends.
    /// </summary>
    public async Task ProcessUpcomingRemindersAsync(CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        var in24Hours = now.AddHours(24);
        var in1Hour = now.AddHours(1);

        var eventsFor24h = await _dbContext.Events
            .Where(e =>
                e.Status == EventStatus.Approved &&
                !e.Reminder24hSent &&
                e.StartTime > now.AddHours(1) &&
                e.StartTime <= in24Hours)
            .ToListAsync(cancellationToken);

        foreach (var ev in eventsFor24h)
        {
            await SendReminderForEventAsync(ev, "còn 24 giờ nữa", cancellationToken);
            ev.Reminder24hSent = true;
        }

        var eventsFor1h = await _dbContext.Events
            .Where(e =>
                e.Status == EventStatus.Approved &&
                !e.Reminder1hSent &&
                e.StartTime > now &&
                e.StartTime <= in1Hour)
            .ToListAsync(cancellationToken);

        foreach (var ev in eventsFor1h)
        {
            await SendReminderForEventAsync(ev, "sắp diễn ra trong 1 giờ tới", cancellationToken);
            ev.Reminder1hSent = true;
        }

        if (eventsFor24h.Count > 0 || eventsFor1h.Count > 0)
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task SendReminderAsync(Guid eventId, CancellationToken cancellationToken = default)
    {
        var ev = await _dbContext.Events
            .FirstOrDefaultAsync(e => e.Id == eventId && e.Status == EventStatus.Approved, cancellationToken);

        if (ev is null)
        {
            return;
        }

        await SendReminderForEventAsync(ev, "sắp diễn ra", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task SendReminderForEventAsync(Event ev, string timeLabel, CancellationToken cancellationToken)
    {
        var confirmedRegs = await _dbContext.Registrations
            .AsNoTracking()
            .Include(r => r.Student)
            .Where(r => r.EventId == ev.Id && r.Status == RegistrationStatus.Confirmed)
            .ToListAsync(cancellationToken);

        foreach (var reg in confirmedRegs)
        {
            var title = $"Nhắc lịch sự kiện ({timeLabel}): {ev.Title}";
            var content = $"Sự kiện \"{ev.Title}\" sẽ bắt đầu lúc {ev.StartTime.ToOffset(TimeSpan.FromHours(7)):HH:mm dd/MM/yyyy} tại {ev.LocationName}. Mã vé của bạn: {reg.TicketCode}.";

            _dbContext.Notifications.Add(new Notification
            {
                UserId = reg.StudentId,
                Title = title,
                Content = content,
                Type = NotificationType.EventReminder,
                ReferenceUrl = $"/events/{ev.Id}"
            });

            await _emailService.SendAsync(
                reg.Student.Email,
                title,
                $"<p>Xin chào <strong>{reg.Student.FullName}</strong>,</p><p>{content}</p>",
                cancellationToken);
        }

        _logger.LogInformation("Dispatched {Count} reminders ({Label}) for Event {EventId}.", confirmedRegs.Count, timeLabel, ev.Id);
    }
}
