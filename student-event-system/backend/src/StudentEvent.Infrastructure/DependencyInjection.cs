using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StudentEvent.Application.Common;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Interfaces;
using StudentEvent.Infrastructure.Jobs;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' is not configured.");

        services.AddDbContext<StudentEventDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
            {
                npgsql.MigrationsAssembly(typeof(StudentEventDbContext).Assembly.FullName);
                npgsql.EnableRetryOnFailure(maxRetryCount: 3);
            }));

        // Repositories & UnitOfWork
        services.AddScoped(typeof(IRepository<>), typeof(Repository<>));
        services.AddScoped<ISemesterRepository, SemesterRepository>();
        services.AddScoped<IFacultyRepository, FacultyRepository>();
        services.AddScoped<IFacultyFollowerRepository, FacultyFollowerRepository>();
        services.AddScoped<IDrlCategoryRepository, DrlCategoryRepository>();
        services.AddScoped<IEventRepository, EventRepository>();
        services.AddScoped<IEventApprovalLogRepository, EventApprovalLogRepository>();
        services.AddScoped<IEventScannerAssignmentRepository, EventScannerAssignmentRepository>();
        services.AddScoped<IEventStaffAssignmentRepository, EventStaffAssignmentRepository>();
        services.AddScoped<IEventVipGuestRepository, EventVipGuestRepository>();
        services.AddScoped<IRegistrationRepository, RegistrationRepository>();
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
        services.AddScoped<INotificationRepository, NotificationRepository>();
        services.AddScoped<ICheckInRepository, CheckInRepository>();
        services.AddScoped<IDrlQueryRepository, DrlQueryRepository>();
        services.AddScoped<ICertificateRepository, CertificateRepository>();
        services.AddScoped<IFeedbackRepository, FeedbackRepository>();
        services.AddScoped<IReputationLogRepository, ReputationLogRepository>();
        services.AddScoped<IAbsenceAppealRepository, AbsenceAppealRepository>();
        services.AddScoped<ISuspiciousCheckInLogRepository, SuspiciousCheckInLogRepository>();
        services.AddScoped<IUnitOfWork, UnitOfWork>();

        // Core Infrastructure Services
        services.Configure<JwtOptions>(configuration.GetSection(JwtOptions.SectionName));
        services.Configure<SmtpOptions>(configuration.GetSection(SmtpOptions.SectionName));

        services.AddSingleton<IDateTimeProvider, SystemDateTimeProvider>();
        services.AddSingleton<IPasswordHasher, BcryptPasswordHasher>();
        services.AddSingleton<IFileStorageService, LocalFileStorageService>();
        services.AddSingleton<IExcelExportService, ClosedXmlExcelExportService>();
        services.AddScoped<ICertificatePdfService, QuestPdfCertificateService>();
        services.AddScoped<IEmailService, MailKitEmailService>();
        services.AddScoped<IJwtTokenGenerator, JwtTokenGenerator>();
        services.AddScoped<IDashboardService, DashboardService>();

        // Hangfire backed by PostgreSQL (dedicated 'hangfire' schema, NO Redis)
        services.AddHangfire(config => config
            .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
            .UseSimpleAssemblyNameTypeSerializer()
            .UseRecommendedSerializerSettings()
            .UsePostgreSqlStorage(
                options => options.UseNpgsqlConnection(connectionString),
                new PostgreSqlStorageOptions
                {
                    SchemaName = "hangfire",
                    PrepareSchemaIfNecessary = true
                }));

        services.AddHangfireServer();

        services.AddScoped<EventReminderJob>();
        services.AddScoped<NoShowPenaltyJob>();
        services.AddScoped<CertificateGenerationJob>();
        services.AddScoped<IBackgroundJobScheduler, HangfireBackgroundJobScheduler>();

        return services;
    }
}
