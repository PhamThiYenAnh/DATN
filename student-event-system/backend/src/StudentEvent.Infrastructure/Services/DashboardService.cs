using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.DTOs.Dashboard;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;

namespace StudentEvent.Infrastructure.Services;

public class DashboardService : IDashboardService
{
    private readonly StudentEventDbContext _dbContext;

    public DashboardService(StudentEventDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<AdminDashboardDto> GetAdminDashboardAsync(CancellationToken cancellationToken = default)
    {
        var events = await _dbContext.Events
            .AsNoTracking()
            .Include(e => e.Organization)
            .ToListAsync(cancellationToken);

        var registrations = await _dbContext.Registrations
            .AsNoTracking()
            .Include(r => r.Student)
                .ThenInclude(s => s.Faculty)
            .ToListAsync(cancellationToken);

        var eventsByStatus = Enum.GetValues<EventStatus>()
            .Select(status => new StatusCountDto(status, events.Count(e => e.Status == status)))
            .ToList();

        var totalConfirmed = registrations.Count(r => r.Status == RegistrationStatus.Confirmed);
        var totalAttended = registrations.Count(r => r.Status == RegistrationStatus.Attended);
        var totalNoShow = registrations.Count(r => r.Status == RegistrationStatus.NoShow);
        var attendanceDenominator = totalConfirmed + totalAttended + totalNoShow;
        var attendanceRate = attendanceDenominator > 0
            ? Math.Round((double)totalAttended / attendanceDenominator * 100.0, 1)
            : 0.0;

        // Last 6 months trend (including current month)
        var now = DateTimeOffset.UtcNow;
        var monthStarts = Enumerable.Range(0, 6)
            .Select(i => new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero).AddMonths(-5 + i))
            .ToList();

        var regByEventId = registrations.GroupBy(r => r.EventId).ToDictionary(g => g.Key, g => g.ToList());
        var monthlyStats = monthStarts.Select(m =>
        {
            var next = m.AddMonths(1);
            var monthEvents = events.Where(e => e.StartTime >= m && e.StartTime < next).ToList();
            var monthRegs = monthEvents.SelectMany(e => regByEventId.GetValueOrDefault(e.Id) ?? new()).ToList();
            return new MonthlyEventStatDto(
                m.ToString("MM/yyyy"),
                monthEvents.Count,
                monthRegs.Count(r => r.Status != RegistrationStatus.Cancelled),
                monthRegs.Count(r => r.Status == RegistrationStatus.Attended));
        }).ToList();

        // Top 5 active clubs / organizations
        var topOrganizations = events
            .GroupBy(e => new { e.OrganizationId, Name = e.Organization?.Name ?? "N/A" })
            .Select(g => new TopOrganizationDto(
                g.Key.OrganizationId,
                g.Key.Name,
                g.Count(),
                g.Sum(e => (regByEventId.GetValueOrDefault(e.Id)?.Count(r => r.Status != RegistrationStatus.Cancelled)) ?? 0)))
            .OrderByDescending(x => x.EventCount)
            .ThenByDescending(x => x.TotalRegistrations)
            .Take(5)
            .ToList();

        // Students with NoShow warnings or low reputation
        var noShowCountsByStudent = registrations
            .Where(r => r.Status == RegistrationStatus.NoShow)
            .GroupBy(r => r.StudentId)
            .ToDictionary(g => g.Key, g => g.Count());

        var flaggedStudents = await _dbContext.Users
            .AsNoTracking()
            .Include(u => u.Faculty)
            .Where(u => u.Role == UserRole.Student && (u.ReputationScore < 100 || u.LockedUntil != null))
            .OrderBy(u => u.ReputationScore)
            .Take(10)
            .ToListAsync(cancellationToken);

        var noShowWarnings = flaggedStudents
            .Select(s => new NoShowWarningDto(
                s.Id,
                s.StudentCode,
                s.FullName,
                s.Faculty?.Name,
                noShowCountsByStudent.GetValueOrDefault(s.Id, 0),
                s.ReputationScore,
                s.LockedUntil))
            .ToList();

        return new AdminDashboardDto(
            TotalEvents: events.Count,
            PendingApprovalCount: events.Count(e => e.Status == EventStatus.Pending),
            TotalRegistrations: registrations.Count(r => r.Status != RegistrationStatus.Cancelled),
            TotalConfirmed: totalConfirmed,
            TotalAttended: totalAttended,
            TotalNoShow: totalNoShow,
            ActualAttendanceRate: attendanceRate,
            EventsByStatus: eventsByStatus,
            MonthlyStats: monthlyStats,
            TopOrganizations: topOrganizations,
            NoShowWarnings: noShowWarnings);
    }

    public async Task<OrganizerDashboardDto> GetOrganizerDashboardAsync(
        Guid actorUserId,
        bool isAdmin,
        CancellationToken cancellationToken = default)
    {
        var actor = await _dbContext.Users
            .AsNoTracking()
            .Include(u => u.Organization)
            .FirstOrDefaultAsync(u => u.Id == actorUserId, cancellationToken);

        var query = _dbContext.Events
            .AsNoTracking()
            .Include(e => e.Registrations)
                .ThenInclude(r => r.Feedback)
            .AsQueryable();

        if (!isAdmin)
        {
            var orgId = actor?.OrganizationId;
            query = query.Where(e =>
                e.CreatedByUserId == actorUserId ||
                (orgId.HasValue && e.OrganizationId == orgId.Value));
        }

        var events = await query
            .OrderByDescending(e => e.StartTime)
            .ToListAsync(cancellationToken);

        var eventAnalytics = events.Select(ev =>
        {
            var confirmedOrAttended = ev.Registrations
                .Where(r => r.Status is RegistrationStatus.Confirmed or RegistrationStatus.Attended or RegistrationStatus.NoShow)
                .ToList();
            var attendedCount = confirmedOrAttended.Count(r => r.Status == RegistrationStatus.Attended);
            var checkInRate = confirmedOrAttended.Count > 0
                ? Math.Round((double)attendedCount / confirmedOrAttended.Count * 100.0, 1)
                : 0.0;

            var feedbacks = ev.Registrations
                .Where(r => r.Feedback is not null)
                .Select(r => r.Feedback!)
                .ToList();

            var avgRating = feedbacks.Count > 0
                ? Math.Round(feedbacks.Average(f => f.Rating), 2)
                : 0.0;

            var distribution = Enumerable.Range(1, 5)
                .Select(star => new RatingBucketDto(star, feedbacks.Count(f => f.Rating == star)))
                .ToList();

            return new OrganizerEventAnalyticsDto(
                ev.Id,
                ev.Title,
                ev.Status,
                ev.StartTime,
                ev.MaxCapacity,
                confirmedOrAttended.Count,
                attendedCount,
                checkInRate,
                avgRating,
                feedbacks.Count,
                distribution);
        }).ToList();

        var totalEligible = eventAnalytics.Sum(e => e.ConfirmedCount);
        var totalAttended = eventAnalytics.Sum(e => e.AttendedCount);
        var overallAttendanceRate = totalEligible > 0
            ? Math.Round((double)totalAttended / totalEligible * 100.0, 1)
            : 0.0;

        var allFeedbacks = events
            .SelectMany(e => e.Registrations)
            .Where(r => r.Feedback is not null)
            .Select(r => r.Feedback!)
            .ToList();

        var overallAvgRating = allFeedbacks.Count > 0
            ? Math.Round(allFeedbacks.Average(f => f.Rating), 2)
            : 0.0;

        var overallDistribution = Enumerable.Range(1, 5)
            .Select(star => new RatingBucketDto(star, allFeedbacks.Count(f => f.Rating == star)))
            .ToList();

        return new OrganizerDashboardDto(
            OrganizationName: actor?.Organization?.Name ?? (isAdmin ? "Toàn trường" : "Đơn vị tổ chức"),
            TotalEvents: events.Count,
            ApprovedEvents: events.Count(e => e.Status == EventStatus.Approved),
            PendingEvents: events.Count(e => e.Status == EventStatus.Pending),
            OverallAttendanceRate: overallAttendanceRate,
            OverallAverageRating: overallAvgRating,
            OverallRatingDistribution: overallDistribution,
            Events: eventAnalytics);
    }
}
