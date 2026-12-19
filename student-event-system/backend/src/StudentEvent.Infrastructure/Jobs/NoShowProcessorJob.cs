using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;

namespace StudentEvent.Infrastructure.Jobs;

public class NoShowPenaltyJob
{
    private const int NoShowPenaltyPoints = 15;
    private const int LockReputationThreshold = 55;
    private const int LockDurationDays = 14;

    private readonly StudentEventDbContext _dbContext;
    private readonly ILogger<NoShowPenaltyJob> _logger;

    public NoShowPenaltyJob(StudentEventDbContext dbContext, ILogger<NoShowPenaltyJob> logger)
    {
        _dbContext = dbContext;
        _logger = logger;
    }

    /// <summary>
    /// Recurring job (every 30 minutes): marks Confirmed registrations without check-in
    /// after Event.EndTime as NoShow, deducts 15 ReputationScore, locks registration for 14 days
    /// if score falls below 55, and creates a Notification.
    /// </summary>
    public async Task ProcessEndedEventsAsync(CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;

        var pendingNoShows = await _dbContext.Registrations
            .Include(r => r.Event)
            .Include(r => r.Student)
            .Include(r => r.CheckIn)
            .Where(r =>
                r.Status == RegistrationStatus.Confirmed &&
                r.CheckIn == null &&
                r.Event.EndTime < now &&
                (r.Event.Status == EventStatus.Approved || r.Event.Status == EventStatus.Completed))
            .ToListAsync(cancellationToken);

        if (pendingNoShows.Count == 0)
        {
            return;
        }

        foreach (var reg in pendingNoShows)
        {
            reg.Status = RegistrationStatus.NoShow;
            reg.UpdatedAt = now;

            reg.Student.ReputationScore = Math.Max(0, reg.Student.ReputationScore - NoShowPenaltyPoints);

            var lockMessage = string.Empty;
            if (reg.Student.ReputationScore < LockReputationThreshold)
            {
                reg.Student.LockedUntil = now.AddDays(LockDurationDays);
                lockMessage = $" Tài khoản của bạn đã bị tạm khóa quyền đăng ký sự kiện trong {LockDurationDays} ngày (đến {reg.Student.LockedUntil:dd/MM/yyyy}).";
            }

            _dbContext.Notifications.Add(new Notification
            {
                UserId = reg.StudentId,
                Title = "Cảnh báo vắng mặt không phép (No-Show)",
                Content = $"Bạn đã vắng mặt tại sự kiện \"{reg.Event.Title}\" và bị trừ {NoShowPenaltyPoints} điểm uy tín (còn {reg.Student.ReputationScore}/100).{lockMessage}",
                Type = NotificationType.ReputationUpdated,
                ReferenceUrl = "/student/profile"
            });
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("Processed {Count} NoShow penalties.", pendingNoShows.Count);
    }
}
