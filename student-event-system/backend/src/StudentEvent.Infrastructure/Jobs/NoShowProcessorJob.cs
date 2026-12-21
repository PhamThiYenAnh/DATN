using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;

namespace StudentEvent.Infrastructure.Jobs;

public class NoShowPenaltyJob
{
    private const int NoShowPenaltyPoints = 15;
    private const int MissingCheckOutPenaltyPoints = 10;
    private const int CheckOutGraceMinutes = 60;
    private const int LockReputationThreshold = 55;
    private const int LockDurationDays = 14;

    private readonly StudentEventDbContext _dbContext;
    private readonly IDateTimeProvider _clock;
    private readonly ILogger<NoShowPenaltyJob> _logger;

    public NoShowPenaltyJob(
        StudentEventDbContext dbContext,
        IDateTimeProvider clock,
        ILogger<NoShowPenaltyJob> logger)
    {
        _dbContext = dbContext;
        _clock = clock;
        _logger = logger;
    }

    /// <summary>
    /// Recurring job (every 30 minutes): processes Approved events past their 60-minute check-out grace period:
    /// 1) Confirmed without CheckIn -> NoShow (-15 ReputationScore, 14-day lock if < 55).
    /// 2) Confirmed on RequireCheckOut events with CheckIn != null && CheckOutTime == null -> NoShow (-10 ReputationScore, 14-day lock if < 55).
    /// 3) Remaining Waitlisted registrations -> Cancelled (no reputation penalty).
    /// 4) Transitions Event.Status from Approved -> Completed.
    /// </summary>
    public async Task ProcessEndedEventsAsync(CancellationToken cancellationToken = default)
    {
        var now = _clock.UtcNow;
        var graceCutoff = now.AddMinutes(-CheckOutGraceMinutes);

        var endedEvents = await _dbContext.Events
            .Include(e => e.Registrations)
                .ThenInclude(r => r.Student)
            .Include(e => e.Registrations)
                .ThenInclude(r => r.CheckIn)
            .Where(e => e.Status == EventStatus.Approved && e.EndTime < graceCutoff)
            .ToListAsync(cancellationToken);

        if (endedEvents.Count == 0)
        {
            return;
        }

        var noShowCount = 0;
        var missingCheckOutCount = 0;
        var cancelledWaitlistCount = 0;

        foreach (var ev in endedEvents)
        {
            foreach (var reg in ev.Registrations)
            {
                if (reg.Status == RegistrationStatus.Confirmed && reg.CheckIn is null)
                {
                    reg.Status = RegistrationStatus.NoShow;
                    reg.UpdatedAt = now;
                    noShowCount++;

                    var lockMessage = ApplyReputationPenalty(reg.Student, NoShowPenaltyPoints, now);

                    _dbContext.ReputationLogs.Add(new ReputationLog
                    {
                        UserId = reg.StudentId,
                        EventId = ev.Id,
                        RegistrationId = reg.Id,
                        Delta = -NoShowPenaltyPoints,
                        ScoreAfter = reg.Student.ReputationScore,
                        ReasonType = ReputationReasonType.NoShowPenalty,
                        Note = $"Vắng mặt không phép (No-Show) tại sự kiện \"{ev.Title}\".",
                        CreatedAt = now
                    });

                    _dbContext.Notifications.Add(new Notification
                    {
                        UserId = reg.StudentId,
                        Title = "Cảnh báo vắng mặt không phép (No-Show)",
                        Content = $"Bạn đã vắng mặt tại sự kiện \"{ev.Title}\" và bị trừ {NoShowPenaltyPoints} điểm uy tín (còn {reg.Student.ReputationScore}/100).{lockMessage}",
                        Type = NotificationType.ReputationUpdated,
                        ReferenceUrl = "/student/profile",
                        CreatedAt = now
                    });
                }
                else if (reg.Status == RegistrationStatus.Confirmed &&
                         ev.RequireCheckOut &&
                         reg.CheckIn is not null &&
                         reg.CheckIn.CheckOutTime is null)
                {
                    reg.Status = RegistrationStatus.NoShow;
                    reg.UpdatedAt = now;
                    missingCheckOutCount++;

                    var lockMessage = ApplyReputationPenalty(reg.Student, MissingCheckOutPenaltyPoints, now);

                    _dbContext.ReputationLogs.Add(new ReputationLog
                    {
                        UserId = reg.StudentId,
                        EventId = ev.Id,
                        RegistrationId = reg.Id,
                        Delta = -MissingCheckOutPenaltyPoints,
                        ScoreAfter = reg.Student.ReputationScore,
                        ReasonType = ReputationReasonType.IncompleteCheckOutPenalty,
                        Note = $"Đã Check-in nhưng không thực hiện Check-out cuối giờ tại sự kiện \"{ev.Title}\".",
                        CreatedAt = now
                    });

                    _dbContext.Notifications.Add(new Notification
                    {
                        UserId = reg.StudentId,
                        Title = "Cảnh báo vắng Check-out cuối giờ (No-Show)",
                        Content = $"Bạn đã Check-in nhưng không thực hiện Check-out cuối giờ tại sự kiện \"{ev.Title}\" và bị trừ {MissingCheckOutPenaltyPoints} điểm uy tín (còn {reg.Student.ReputationScore}/100).{lockMessage}",
                        Type = NotificationType.ReputationUpdated,
                        ReferenceUrl = "/student/profile",
                        CreatedAt = now
                    });
                }
                else if (reg.Status == RegistrationStatus.Confirmed &&
                         !ev.RequireCheckOut &&
                         reg.CheckIn is not null)
                {
                    reg.Status = RegistrationStatus.Attended;
                    reg.UpdatedAt = now;
                }
                else if (reg.Status == RegistrationStatus.Waitlisted)
                {
                    reg.Status = RegistrationStatus.Cancelled;
                    reg.CancelledAt = now;
                    reg.UpdatedAt = now;
                    cancelledWaitlistCount++;
                }
            }

            ev.Status = EventStatus.Completed;
            ev.UpdatedAt = now;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        _logger.LogInformation(
            "Closed {EventCount} ended events: {NoShowCount} NoShow (-15), {MissingCheckOutCount} missing Check-out (-10), {WaitlistCount} expired waitlist/pending cancelled.",
            endedEvents.Count,
            noShowCount,
            missingCheckOutCount,
            cancelledWaitlistCount);
    }

    private static string ApplyReputationPenalty(User student, int penaltyPoints, DateTimeOffset now)
    {
        student.ReputationScore = Math.Max(0, student.ReputationScore - penaltyPoints);
        student.UpdatedAt = now;

        if (student.ReputationScore < LockReputationThreshold)
        {
            var newLockUntil = now.AddDays(LockDurationDays);
            if (!student.LockedUntil.HasValue || student.LockedUntil.Value < newLockUntil)
            {
                student.LockedUntil = newLockUntil;
            }

            return $" Tài khoản của bạn đã bị tạm khóa quyền đăng ký sự kiện trong {LockDurationDays} ngày (đến {student.LockedUntil:dd/MM/yyyy}).";
        }

        return string.Empty;
    }
}
