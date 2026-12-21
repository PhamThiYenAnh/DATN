using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Dashboard;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;

namespace StudentEvent.Infrastructure.Services;

public class DashboardService : IDashboardService
{
    private readonly StudentEventDbContext _dbContext;
    private readonly IDateTimeProvider _clock;

    public DashboardService(StudentEventDbContext dbContext, IDateTimeProvider? clock = null)
    {
        _dbContext = dbContext;
        _clock = clock ?? new SystemDateTimeProvider();
    }

    public async Task<AdminDashboardDto> GetAdminDashboardAsync(CancellationToken cancellationToken = default)
    {
        var statusCountsRaw = await _dbContext.Events
            .AsNoTracking()
            .GroupBy(e => e.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        var statusLookup = statusCountsRaw.ToDictionary(x => x.Status, x => x.Count);
        var eventsByStatus = Enum.GetValues<EventStatus>()
            .Select(status => new StatusCountDto(status, statusLookup.GetValueOrDefault(status, 0)))
            .ToList();

        var totalEvents = statusCountsRaw.Sum(x => x.Count);
        var pendingApprovalCount = statusLookup.GetValueOrDefault(EventStatus.Pending, 0);

        var regStatusCountsRaw = await _dbContext.Registrations
            .AsNoTracking()
            .GroupBy(r => r.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        var regLookup = regStatusCountsRaw.ToDictionary(x => x.Status, x => x.Count);
        var totalConfirmed = regLookup.GetValueOrDefault(RegistrationStatus.Confirmed, 0);
        var totalAttended = regLookup.GetValueOrDefault(RegistrationStatus.Attended, 0);
        var totalNoShow = regLookup.GetValueOrDefault(RegistrationStatus.NoShow, 0);
        var totalRegistrations = regStatusCountsRaw
            .Where(x => x.Status != RegistrationStatus.Cancelled)
            .Sum(x => x.Count);

        var attendanceDenominator = totalConfirmed + totalAttended + totalNoShow;
        var attendanceRate = attendanceDenominator > 0
            ? Math.Round((double)totalAttended / attendanceDenominator * 100.0, 1)
            : 0.0;

        var now = _clock.UtcNow;
        var currentMonthStart = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero);
        var firstMonthStart = currentMonthStart.AddMonths(-5);
        var afterLastMonth = currentMonthStart.AddMonths(1);
        var monthStarts = Enumerable.Range(0, 6)
            .Select(i => firstMonthStart.AddMonths(i))
            .ToList();

        var monthlyEventCounts = await _dbContext.Events
            .AsNoTracking()
            .Where(e => e.StartTime >= firstMonthStart && e.StartTime < afterLastMonth)
            .GroupBy(e => new { e.StartTime.UtcDateTime.Year, e.StartTime.UtcDateTime.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, EventCount = g.Count() })
            .ToListAsync(cancellationToken);

        var monthlyRegCounts = await _dbContext.Registrations
            .AsNoTracking()
            .Where(r =>
                r.Event.StartTime >= firstMonthStart &&
                r.Event.StartTime < afterLastMonth &&
                r.Status != RegistrationStatus.Cancelled)
            .GroupBy(r => new { r.Event.StartTime.UtcDateTime.Year, r.Event.StartTime.UtcDateTime.Month })
            .Select(g => new
            {
                g.Key.Year,
                g.Key.Month,
                RegistrationCount = g.Count(),
                AttendedCount = g.Count(r => r.Status == RegistrationStatus.Attended)
            })
            .ToListAsync(cancellationToken);

        var eventByMonth = monthlyEventCounts.ToDictionary(x => (x.Year, x.Month), x => x.EventCount);
        var regByMonth = monthlyRegCounts.ToDictionary(x => (x.Year, x.Month), x => (x.RegistrationCount, x.AttendedCount));

        var monthlyStats = monthStarts.Select(m =>
        {
            var key = (m.Year, m.Month);
            var evCount = eventByMonth.GetValueOrDefault(key, 0);
            var (regCount, attendedCount) = regByMonth.GetValueOrDefault(key, (0, 0));
            return new MonthlyEventStatDto(m.ToString("MM/yyyy"), evCount, regCount, attendedCount);
        }).ToList();

        var topFacultiesRaw = await _dbContext.Faculties
            .AsNoTracking()
            .Where(f => f.Events.Any())
            .Select(f => new
            {
                f.Id,
                f.Name,
                EventCount = f.Events.Count(),
                TotalRegistrations = f.Events
                    .SelectMany(e => e.Registrations)
                    .Count(r => r.Status != RegistrationStatus.Cancelled)
            })
            .OrderByDescending(x => x.EventCount)
            .ThenByDescending(x => x.TotalRegistrations)
            .Take(5)
            .ToListAsync(cancellationToken);

        var topFaculties = topFacultiesRaw
            .Select(x => new TopFacultyDto(x.Id, x.Name, x.EventCount, x.TotalRegistrations))
            .ToList();

        var noShowWarnings = await _dbContext.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Student && (u.ReputationScore < 100 || u.LockedUntil != null))
            .OrderBy(u => u.ReputationScore)
            .Take(10)
            .Select(u => new NoShowWarningDto(
                u.Id,
                u.StudentCode,
                u.FullName,
                u.Faculty != null ? u.Faculty.Name : null,
                u.Registrations.Count(r => r.Status == RegistrationStatus.NoShow),
                u.ReputationScore,
                u.LockedUntil))
            .ToListAsync(cancellationToken);

        return new AdminDashboardDto(
            TotalEvents: totalEvents,
            PendingApprovalCount: pendingApprovalCount,
            TotalRegistrations: totalRegistrations,
            TotalConfirmed: totalConfirmed,
            TotalAttended: totalAttended,
            TotalNoShow: totalNoShow,
            ActualAttendanceRate: attendanceRate,
            EventsByStatus: eventsByStatus,
            MonthlyStats: monthlyStats,
            TopFaculties: topFaculties,
            NoShowWarnings: noShowWarnings);
    }

    public async Task<ManagerDashboardDto> GetManagerDashboardAsync(
        Guid actorUserId,
        bool isAdmin,
        CancellationToken cancellationToken = default)
    {
        var actorInfo = await _dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == actorUserId)
            .Select(u => new
            {
                u.FullName,
                FacultyName = u.Faculty != null ? u.Faculty.Name : null
            })
            .FirstOrDefaultAsync(cancellationToken);

        var eventsQuery = _dbContext.Events
            .AsNoTracking()
            .AsQueryable();

        if (!isAdmin)
        {
            eventsQuery = eventsQuery.Where(e => e.ManagerUserId == actorUserId);
        }

        var perEventRaw = await eventsQuery
            .OrderByDescending(e => e.StartTime)
            .Select(e => new
            {
                e.Id,
                e.Title,
                e.Status,
                e.StartTime,
                e.MaxCapacity,
                ConfirmedCount = e.Registrations.Count(r =>
                    r.Status == RegistrationStatus.Confirmed ||
                    r.Status == RegistrationStatus.Attended ||
                    r.Status == RegistrationStatus.NoShow),
                AttendedCount = e.Registrations.Count(r => r.Status == RegistrationStatus.Attended),
                FeedbackCount = e.Registrations.Count(r => r.Feedback != null),
                RatingSum = e.Registrations
                    .Where(r => r.Feedback != null)
                    .Sum(r => (int?)r.Feedback!.Rating) ?? 0,
                AssignedScannerCount = e.ScannerAssignments.Count()
            })
            .ToListAsync(cancellationToken);

        var feedbackQuery = _dbContext.Feedbacks
            .AsNoTracking()
            .AsQueryable();

        if (!isAdmin)
        {
            feedbackQuery = feedbackQuery.Where(f => f.Registration.Event.ManagerUserId == actorUserId);
        }

        var ratingBucketsRaw = await feedbackQuery
            .GroupBy(f => new { f.Registration.EventId, f.Rating })
            .Select(g => new
            {
                g.Key.EventId,
                g.Key.Rating,
                Count = g.Count()
            })
            .ToListAsync(cancellationToken);

        var ratingByEvent = ratingBucketsRaw
            .GroupBy(x => x.EventId)
            .ToDictionary(
                g => g.Key,
                g => g.ToDictionary(x => x.Rating, x => x.Count));

        var eventAnalytics = perEventRaw.Select(ev =>
        {
            var checkInRate = ev.ConfirmedCount > 0
                ? Math.Round((double)ev.AttendedCount / ev.ConfirmedCount * 100.0, 1)
                : 0.0;

            var avgRating = ev.FeedbackCount > 0
                ? Math.Round((double)ev.RatingSum / ev.FeedbackCount, 2)
                : 0.0;

            var eventRatingLookup = ratingByEvent.GetValueOrDefault(ev.Id);
            var distribution = Enumerable.Range(1, 5)
                .Select(star => new RatingBucketDto(star, eventRatingLookup?.GetValueOrDefault(star, 0) ?? 0))
                .ToList();

            return new ManagerEventAnalyticsDto(
                ev.Id,
                ev.Title,
                ev.Status,
                ev.StartTime,
                ev.MaxCapacity,
                ev.ConfirmedCount,
                ev.AttendedCount,
                checkInRate,
                avgRating,
                ev.FeedbackCount,
                ev.AssignedScannerCount,
                distribution);
        }).ToList();

        var totalEligible = eventAnalytics.Sum(e => e.ConfirmedCount);
        var totalAttended = eventAnalytics.Sum(e => e.AttendedCount);
        var overallAttendanceRate = totalEligible > 0
            ? Math.Round((double)totalAttended / totalEligible * 100.0, 1)
            : 0.0;

        var totalFeedbackCount = perEventRaw.Sum(e => e.FeedbackCount);
        var totalRatingSum = perEventRaw.Sum(e => e.RatingSum);
        var overallAvgRating = totalFeedbackCount > 0
            ? Math.Round((double)totalRatingSum / totalFeedbackCount, 2)
            : 0.0;

        var overallRatingLookup = ratingBucketsRaw
            .GroupBy(x => x.Rating)
            .ToDictionary(g => g.Key, g => g.Sum(x => x.Count));

        var overallDistribution = Enumerable.Range(1, 5)
            .Select(star => new RatingBucketDto(star, overallRatingLookup.GetValueOrDefault(star, 0)))
            .ToList();

        var assignedScannersQuery = _dbContext.EventScannerAssignments.AsNoTracking().AsQueryable();
        if (!isAdmin)
        {
            assignedScannersQuery = assignedScannersQuery.Where(a => a.Event.ManagerUserId == actorUserId);
        }

        var distinctScannerCount = await assignedScannersQuery
            .Select(a => a.ScannerUserId)
            .Distinct()
            .CountAsync(cancellationToken);

        return new ManagerDashboardDto(
            ManagerName: actorInfo?.FullName ?? (isAdmin ? "Quản trị viên Phòng CTSV" : "Chủ nhiệm Sự kiện"),
            FacultyName: actorInfo?.FacultyName ?? (isAdmin ? "Trường Đại học Đại Nam" : null),
            TotalEvents: perEventRaw.Count,
            ApprovedEvents: perEventRaw.Count(e => e.Status == EventStatus.Approved),
            PendingEvents: perEventRaw.Count(e => e.Status == EventStatus.Pending),
            TotalAssignedScanners: distinctScannerCount,
            OverallAttendanceRate: overallAttendanceRate,
            OverallAverageRating: overallAvgRating,
            OverallRatingDistribution: overallDistribution,
            Events: eventAnalytics);
    }
}
