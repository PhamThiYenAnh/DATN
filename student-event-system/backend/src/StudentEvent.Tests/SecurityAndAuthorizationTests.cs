using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Certificates;
using StudentEvent.Application.Validators.CheckIns;
using StudentEvent.Application.Validators.Events;
using StudentEvent.Application.Validators.Registrations;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class SecurityAndAuthorizationTests
{
    private sealed class FakeHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "StudentEvent.Tests";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    [Fact]
    public async Task CrossManager_ShouldBeBlocked_WithForbiddenException_AcrossAllProtectedOperations()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"IdorSecurityTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var managers = await context.Users.Where(u => u.Role == UserRole.EventManager).OrderBy(u => u.Email).ToListAsync();
        var managerA = managers[0];
        var managerB = managers[1];
        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var drlCat = await context.DrlCategories.FirstAsync();

        var now = new DateTimeOffset(2026, 7, 1, 9, 30, 0, TimeSpan.Zero);
        var eventManagerB = new Event
        {
            Title = "Sự kiện do Chủ nhiệm B phụ trách",
            Description = "Sự kiện cấp Phòng CTSV",
            StartTime = now.AddMinutes(-30),
            EndTime = now.AddHours(2),
            RegistrationDeadline = now.AddHours(-1),
            LocationName = "Hội trường B",
            MaxCapacity = 50,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "SUPER_SECRET_KEY_FOR_MANAGER_B_EVENT_123456",
            FacultyId = managerB.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = admin.Id,
            ManagerUserId = managerB.Id
        };
        context.Events.Add(eventManagerB);

        var reg = new Registration
        {
            EventId = eventManagerB.Id,
            StudentId = student.Id,
            Status = RegistrationStatus.Confirmed,
            TicketCode = "DNU-260701-MGRB",
            RegisteredAt = now.AddDays(-1)
        };
        context.Registrations.Add(reg);

        var cert = new Certificate
        {
            RegistrationId = reg.Id,
            VerificationCode = "DNU-CERT-2026-MGRB01",
            PdfUrl = string.Empty,
            IssuedAt = now
        };
        context.Certificates.Add(cert);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(now);
        var eventRepo = new EventRepository(context);
        var scannerRepo = new EventScannerAssignmentRepository(context);
        var regRepo = new RegistrationRepository(context);
        var checkInRepo = new CheckInRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
        var drlRepo = new DrlQueryRepository(context);
        var feedbackRepo = new FeedbackRepository(context);
        var certRepo = new CertificateRepository(context);
        var uow = new UnitOfWork(context);
        var emailService = new RecordingEmailService();
        var waitlistService = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, emailService, clock);

        var checkInService = new CheckInService(
            eventRepo,
            scannerRepo,
            regRepo,
            checkInRepo,
            userRepo,
            notifRepo,
            new ReputationLogRepository(context),
            uow,
            new QrSecurityService(),
            clock,
            new ScanDynamicQrRequestValidator(),
            new ScanTicketRequestValidator(),
            new ConfirmScanRequestValidator());

        var registrationService = new RegistrationService(
            eventRepo,
            regRepo,
            userRepo,
            notifRepo,
            waitlistService,
            uow,
            clock,
            new RegisterEventRequestValidator());

        var drlService = new DrlService(drlRepo, eventRepo, userRepo, new StubExcelExportService());

        var certService = new CertificateService(
            eventRepo,
            regRepo,
            feedbackRepo,
            certRepo,
            userRepo,
            notifRepo,
            uow,
            new NoOpBackgroundJobScheduler(),
            new StubCertificatePdfService(),
            new InMemoryFileStorageService(),
            clock,
            new SubmitFeedbackRequestValidator());

        // 1. EventManager A blocked from EventManager B dynamic QR
        await FluentActions.Awaiting(() =>
                checkInService.GetDynamicQrAsync(eventManagerB.Id, managerA.Id, UserRole.EventManager, DynamicQrCheckType.CheckIn))
            .Should().ThrowAsync<ForbiddenException>();

        // 2. EventManager A blocked from scanning EventManager B ticket & inspecting ticket
        await FluentActions.Awaiting(() =>
                checkInService.ScanTicketOrManualAsync(
                    managerA.Id,
                    UserRole.EventManager,
                    new ScanTicketRequest(null, reg.TicketCode, null, DynamicQrCheckType.CheckIn)))
            .Should().ThrowAsync<ForbiddenException>();

        await FluentActions.Awaiting(() =>
                checkInService.InspectTicketAsync(managerA.Id, UserRole.EventManager, eventManagerB.Id, reg.TicketCode!))
            .Should().ThrowAsync<ForbiddenException>();

        // 3. EventManager A blocked from viewing EventManager B attendance
        await FluentActions.Awaiting(() =>
                checkInService.GetEventAttendanceAsync(eventManagerB.Id, managerA.Id, UserRole.EventManager))
            .Should().ThrowAsync<ForbiddenException>();

        // 4. EventManager A blocked from viewing EventManager B registrations
        await FluentActions.Awaiting(() =>
                registrationService.GetEventRegistrationsAsync(eventManagerB.Id, managerA.Id, UserRole.EventManager))
            .Should().ThrowAsync<ForbiddenException>();

        // 5. EventManager A blocked from exporting EventManager B DRL Excel
        await FluentActions.Awaiting(() =>
                drlService.ExportEventDrlExcelAsync(eventManagerB.Id, managerA.Id, UserRole.EventManager))
            .Should().ThrowAsync<ForbiddenException>();

        // 6. EventManager A blocked from downloading EventManager B certificate PDF
        await FluentActions.Awaiting(() =>
                certService.DownloadCertificatePdfAsync(cert.Id, managerA.Id, UserRole.EventManager, "http://localhost:5173"))
            .Should().ThrowAsync<ForbiddenException>();

        // Positive checks: Assigned EventManager B and Admin succeed
        var qrB = await checkInService.GetDynamicQrAsync(eventManagerB.Id, managerB.Id, UserRole.EventManager, DynamicQrCheckType.CheckIn);
        qrB.QrToken.Should().NotBeNullOrWhiteSpace();

        var regsB = await registrationService.GetEventRegistrationsAsync(eventManagerB.Id, managerB.Id, UserRole.EventManager);
        regsB.ConfirmedCount.Should().Be(1);

        var (pdfBytes, _) = await certService.DownloadCertificatePdfAsync(cert.Id, managerB.Id, UserRole.EventManager, "http://localhost:5173");
        System.Text.Encoding.UTF8.GetString(pdfBytes).Should().Contain("http://localhost:5173/verify/DNU-CERT-2026-MGRB01");

        var (excelBytes, _) = await drlService.ExportEventDrlExcelAsync(eventManagerB.Id, admin.Id, UserRole.Admin);
        excelBytes.Should().NotBeEmpty();
    }

    [Fact]
    public async Task AnonymousAndStudent_ShouldNotSee_InternalStatusEvents_AndShouldHideRejectionReason()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"EventVisibilityTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var facultyId = manager.FacultyId!.Value;
        var drlId = (await context.DrlCategories.FirstAsync()).Id;
        var now = DateTimeOffset.UtcNow;

        Event MakeEvent(string title, EventStatus status, string? rejectionReason = null) => new()
        {
            Title = title,
            Description = "Mô tả",
            StartTime = now.AddDays(5),
            EndTime = now.AddDays(5).AddHours(2),
            RegistrationDeadline = now.AddDays(4),
            LocationName = "Hội trường A",
            MaxCapacity = 50,
            DrlPoints = 5,
            Status = status,
            RejectionReason = rejectionReason,
            HmacSecretKey = "SECRET_KEY_VISIBILITY_TEST_1234567890",
            FacultyId = facultyId,
            DrlCategoryId = drlId,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var draftEv = MakeEvent("Draft Event", EventStatus.Draft);
        var pendingEv = MakeEvent("Pending Event", EventStatus.Pending);
        var rejectedEv = MakeEvent("Rejected Event", EventStatus.Rejected, "Thiếu dự trù kinh phí");
        var cancelledEv = MakeEvent("Cancelled Event", EventStatus.Cancelled);
        var completedEv = MakeEvent("Completed Event", EventStatus.Completed, "Lý do cũ nội bộ");

        context.Events.AddRange(draftEv, pendingEv, rejectedEv, cancelledEv, completedEv);
        await context.SaveChangesAsync();

        var eventRepo = new EventRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
        var clock = new SystemDateTimeProvider();
        var emailService = new RecordingEmailService();
        var waitlistService = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, emailService, clock);

        var eventService = new EventService(
            eventRepo,
            new EventApprovalLogRepository(context),
            new EventScannerAssignmentRepository(context),
            regRepo,
            userRepo,
            new FacultyRepository(context),
            new DrlCategoryRepository(context),
            new SemesterRepository(context),
            notifRepo,
            waitlistService,
            emailService,
            new UnitOfWork(context),
            clock,
            new CreateEventRequestValidator(),
            new UpdateEventRequestValidator(),
            new RejectEventRequestValidator(),
            new CancelEventRequestValidator(),
            new AssignEventManagerRequestValidator(),
            new AssignEventScannersRequestValidator());

        var anonPending = await eventService.GetEventsAsync(new EventFilterRequest(Status: EventStatus.Pending), null, null);
        anonPending.Items.Should().BeEmpty();

        var studentRejected = await eventService.GetEventsAsync(new EventFilterRequest(Status: EventStatus.Rejected), student.Id, UserRole.Student);
        studentRejected.Items.Should().BeEmpty();

        var anonDefault = await eventService.GetEventsAsync(new EventFilterRequest(), null, null);
        anonDefault.Items.Should().NotBeEmpty();
        anonDefault.Items.Should().OnlyContain(e => e.Status == EventStatus.Approved || e.Status == EventStatus.Completed);
        anonDefault.Items.Should().OnlyContain(e => e.RejectionReason == null);

        foreach (var hiddenId in new[] { draftEv.Id, pendingEv.Id, rejectedEv.Id, cancelledEv.Id })
        {
            await FluentActions.Awaiting(() => eventService.GetEventByIdAsync(hiddenId, null, null))
                .Should().ThrowAsync<NotFoundException>();

            await FluentActions.Awaiting(() => eventService.GetEventByIdAsync(hiddenId, student.Id, UserRole.Student))
                .Should().ThrowAsync<NotFoundException>();
        }

        var completedDetail = await eventService.GetEventByIdAsync(completedEv.Id, student.Id, UserRole.Student);
        completedDetail.Status.Should().Be(EventStatus.Completed);
        completedDetail.RejectionReason.Should().BeNull();
        completedDetail.ApprovalLogs.Should().BeNull();
        completedDetail.ScheduleConflictWarnings.Should().BeNull();

        var adminRejectedDetail = await eventService.GetEventByIdAsync(rejectedEv.Id, admin.Id, UserRole.Admin);
        adminRejectedDetail.RejectionReason.Should().Be("Thiếu dự trù kinh phí");
        adminRejectedDetail.ApprovalLogs.Should().NotBeNull();

        var mgrRejectedDetail = await eventService.GetEventByIdAsync(rejectedEv.Id, manager.Id, UserRole.EventManager);
        mgrRejectedDetail.RejectionReason.Should().Be("Thiếu dự trù kinh phí");
    }

    [Fact]
    public void ImageSignatureValidator_ShouldValidateMagicBytes_AndRejectSpoofedExtensions()
    {
        var jpegBytes = new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46 };
        var pngBytes = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00 };
        var webpBytes = new byte[] { 0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50 };
        var fakeHtmlBytes = System.Text.Encoding.UTF8.GetBytes("<html><script>alert(1)</script></html>");

        using var jpgStream = new MemoryStream(jpegBytes);
        ImageSignatureValidator.IsValidPosterSignature(jpgStream, ".jpg").Should().BeTrue();
        jpgStream.Position.Should().Be(0);

        using var pngStream = new MemoryStream(pngBytes);
        ImageSignatureValidator.IsValidPosterSignature(pngStream, ".png").Should().BeTrue();
        ImageSignatureValidator.IsValidPosterSignature(pngStream, ".jpg").Should().BeFalse();

        using var webpStream = new MemoryStream(webpBytes);
        ImageSignatureValidator.IsValidPosterSignature(webpStream, ".webp").Should().BeTrue();

        using var fakeStream = new MemoryStream(fakeHtmlBytes);
        ImageSignatureValidator.IsValidPosterSignature(fakeStream, ".jpg").Should().BeFalse();
        ImageSignatureValidator.IsValidPosterSignature(fakeStream, ".png").Should().BeFalse();
        ImageSignatureValidator.IsValidPosterSignature(fakeStream, ".webp").Should().BeFalse();
    }

    [Fact]
    public async Task MailKitEmailService_DemoFallback_ShouldWriteLogsOutsideWwwroot()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"StudentEventMailTest_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempRoot);

        try
        {
            var env = new FakeHostEnvironment { ContentRootPath = tempRoot };
            var service = new MailKitEmailService(
                Options.Create(new SmtpOptions { Host = string.Empty }),
                NullLogger<MailKitEmailService>.Instance,
                env);

            await service.SendAsync("sv01@dainam.edu.vn", "Test Subject", "<p>Hello</p>");

            var appDataDir = Path.Combine(tempRoot, "App_Data", "mail-logs");
            Directory.Exists(appDataDir).Should().BeTrue();
            Directory.GetFiles(appDataDir, "emails_*.log").Should().HaveCount(1);
            Directory.Exists(Path.Combine(tempRoot, "wwwroot")).Should().BeFalse();
        }
        finally
        {
            if (Directory.Exists(tempRoot))
            {
                Directory.Delete(tempRoot, recursive: true);
            }
        }
    }
}
