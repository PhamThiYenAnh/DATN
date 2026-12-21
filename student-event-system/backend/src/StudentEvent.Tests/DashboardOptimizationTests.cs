using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.DTOs.Dashboard;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class DashboardOptimizationTests
{
    [Fact]
    public async Task DashboardService_Queries_ShouldAggregateAccurately_ForAdminAndEventManager()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"DashboardOptTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        // Clear seeded sample registrations so numbers are exact
        context.Registrations.RemoveRange(context.Registrations);
        await context.SaveChangesAsync();

        var manager = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var ev1 = await context.Events.FirstAsync(e => e.ManagerUserId == manager.Id);

        var regAttended = new Registration
        {
            EventId = ev1.Id,
            StudentId = students[0].Id,
            Status = RegistrationStatus.Attended,
            TicketCode = "DNU-DB-01"
        };
        var regNoShow = new Registration
        {
            EventId = ev1.Id,
            StudentId = students[1].Id,
            Status = RegistrationStatus.NoShow,
            TicketCode = "DNU-DB-02"
        };
        context.Registrations.AddRange(regAttended, regNoShow);
        context.Feedbacks.Add(new Feedback
        {
            RegistrationId = regAttended.Id,
            Rating = 5,
            Comment = "Tuyệt vời"
        });
        students[1].ReputationScore = 85;
        await context.SaveChangesAsync();

        var service = new DashboardService(context);

        var adminDash = await service.GetAdminDashboardAsync();
        adminDash.TotalEvents.Should().Be(8);
        adminDash.TotalRegistrations.Should().Be(2);
        adminDash.TotalAttended.Should().Be(1);
        adminDash.TotalNoShow.Should().Be(1);
        adminDash.ActualAttendanceRate.Should().Be(50.0);
        adminDash.MonthlyStats.Should().HaveCount(6);
        adminDash.TopFaculties.Should().NotBeEmpty();
        adminDash.NoShowWarnings.Should().ContainSingle(w => w.StudentId == students[1].Id && w.NoShowCount == 1 && w.ReputationScore == 85);

        var mgrDash = await service.GetManagerDashboardAsync(manager.Id, isAdmin: false);
        mgrDash.TotalEvents.Should().Be(2);
        mgrDash.TotalAssignedScanners.Should().Be(2);
        mgrDash.OverallAttendanceRate.Should().Be(50.0);
        mgrDash.OverallAverageRating.Should().Be(5.0);
        mgrDash.OverallRatingDistribution.Single(b => b.Stars == 5).Count.Should().Be(1);
    }

    [Fact]
    public void DashboardService_LinqAggregations_ShouldTranslateCleanlyToPostgreSql()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseNpgsql("Host=localhost;Database=dashboard_sql_test;Username=postgres;Password=test")
            .Options;

        using var context = new StudentEventDbContext(options);
        var now = DateTimeOffset.UtcNow;
        var firstMonthStart = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero).AddMonths(-5);
        var afterLastMonth = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero).AddMonths(1);

        var sqlStatus = context.Events.AsNoTracking()
            .GroupBy(e => e.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToQueryString();
        sqlStatus.Should().Contain("GROUP BY");

        var sqlMonthlyEvents = context.Events.AsNoTracking()
            .Where(e => e.StartTime >= firstMonthStart && e.StartTime < afterLastMonth)
            .GroupBy(e => new { e.StartTime.UtcDateTime.Year, e.StartTime.UtcDateTime.Month })
            .Select(g => new { g.Key.Year, g.Key.Month, EventCount = g.Count() })
            .ToQueryString();
        sqlMonthlyEvents.Should().Contain("GROUP BY");

        var sqlTopFaculties = context.Faculties.AsNoTracking()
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
            .ToQueryString();
        sqlTopFaculties.Should().Contain("LIMIT");

        var sqlNoShowWarnings = context.Users.AsNoTracking()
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
            .ToQueryString();
        sqlNoShowWarnings.Should().Contain("LIMIT");

        var sqlMgrAnalytics = context.Events.AsNoTracking()
            .OrderByDescending(e => e.StartTime)
            .Select(e => new
            {
                e.Id,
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
            .ToQueryString();
        sqlMgrAnalytics.Should().Contain("SELECT");
    }
}
