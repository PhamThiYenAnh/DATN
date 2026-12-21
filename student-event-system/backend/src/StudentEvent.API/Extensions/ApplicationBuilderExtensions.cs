using System.Security.Claims;
using Hangfire;
using Hangfire.Dashboard;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Jobs;
using StudentEvent.Infrastructure.Persistence;

namespace StudentEvent.API.Extensions;

public static class ApplicationBuilderExtensions
{
    public static async Task InitializeDatabaseAsync(this WebApplication app)
    {
        using var scope = app.Services.CreateScope();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DbInitializer");
        var dbContext = scope.ServiceProvider.GetRequiredService<StudentEventDbContext>();
        var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

        await DbInitializer.SeedAsync(dbContext, passwordHasher, logger);
    }

    public static Task InitializeDatabaseInDevelopmentAsync(this WebApplication app) =>
        app.InitializeDatabaseAsync();

    public static void ConfigureHangfirePipeline(this WebApplication app)
    {
        var dashboardEnabled = app.Configuration.GetValue<bool>("Hangfire:DashboardEnabled", app.Environment.IsDevelopment());
        if (dashboardEnabled)
        {
            app.UseHangfireDashboard("/hangfire", new DashboardOptions
            {
                Authorization = app.Environment.IsDevelopment()
                    ? new IDashboardAuthorizationFilter[] { new DevelopmentDashboardAuthFilter() }
                    : new IDashboardAuthorizationFilter[] { new AdminRoleDashboardAuthFilter() }
            });
        }

        var recurringJobs = app.Services.GetRequiredService<IRecurringJobManager>();

        // Every 15 minutes: 24h & 1h event reminder emails + in-app notifications
        recurringJobs.AddOrUpdate<EventReminderJob>(
            "event-reminders-24h-1h",
            job => job.ProcessUpcomingRemindersAsync(CancellationToken.None),
            "*/15 * * * *");

        // Every 30 minutes: mark No-Show, deduct 15 ReputationScore, lock 14 days if < 55
        recurringJobs.AddOrUpdate<NoShowPenaltyJob>(
            "process-ended-events-noshow",
            job => job.ProcessEndedEventsAsync(CancellationToken.None),
            "*/30 * * * *");
    }

    public static Guid GetRequiredUserId(this ClaimsPrincipal user)
    {
        var rawId = user.FindFirstValue(ClaimTypes.NameIdentifier)
                    ?? user.FindFirstValue("sub");

        if (!Guid.TryParse(rawId, out var userId))
        {
            throw new UnauthorizedException("Token người dùng không hợp lệ.", "INVALID_TOKEN");
        }

        return userId;
    }

    public static Guid? TryGetUserId(this ClaimsPrincipal user)
    {
        var rawId = user.FindFirstValue(ClaimTypes.NameIdentifier)
                    ?? user.FindFirstValue("sub");

        return Guid.TryParse(rawId, out var userId) ? userId : null;
    }

    public static Domain.Enums.UserRole GetRequiredRole(this ClaimsPrincipal user)
    {
        var rawRole = user.FindFirstValue(ClaimTypes.Role);
        if (Enum.TryParse<Domain.Enums.UserRole>(rawRole, ignoreCase: true, out var role))
        {
            return role;
        }

        throw new UnauthorizedException("Quyền người dùng không hợp lệ.", "INVALID_ROLE");
    }

    public static Domain.Enums.UserRole? TryGetRole(this ClaimsPrincipal user)
    {
        var rawRole = user.FindFirstValue(ClaimTypes.Role);
        return Enum.TryParse<Domain.Enums.UserRole>(rawRole, ignoreCase: true, out var role)
            ? role
            : null;
    }

    private sealed class DevelopmentDashboardAuthFilter : IDashboardAuthorizationFilter
    {
        public bool Authorize(DashboardContext context) => true;
    }

    private sealed class AdminRoleDashboardAuthFilter : IDashboardAuthorizationFilter
    {
        public bool Authorize(DashboardContext context)
        {
            var httpContext = context.GetHttpContext();
            return httpContext.User.Identity?.IsAuthenticated == true
                   && httpContext.User.IsInRole("Admin");
        }
    }
}
