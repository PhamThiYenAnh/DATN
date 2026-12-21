using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using StudentEvent.Application.DTOs.Appeals;
using StudentEvent.Application.DTOs.Auth;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Appeals;
using StudentEvent.Application.Validators.Auth;
using StudentEvent.Application.Validators.Events;
using StudentEvent.Application.Validators.Registrations;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;
using StudentEvent.Infrastructure.Jobs;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class EdgeCasesAndHardeningTests
{
    private sealed class FakeHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "StudentEvent.Tests";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class FlakyConcurrencyUnitOfWork : IUnitOfWork
    {
        private readonly StudentEventDbContext _context;
        private readonly UnitOfWork _inner;
        private int _remainingFailures;

        public int SaveAttempts { get; private set; }

        public FlakyConcurrencyUnitOfWork(StudentEventDbContext context, int failuresBeforeSuccess)
        {
            _context = context;
            _inner = new UnitOfWork(context);
            _remainingFailures = failuresBeforeSuccess;
        }

        public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            SaveAttempts++;
            if (_remainingFailures > 0)
            {
                _remainingFailures--;
                _context.ChangeTracker.Clear();
                throw new ConflictException("Simulated xmin concurrency conflict.", "CONCURRENCY_CONFLICT");
            }

            return _inner.SaveChangesAsync(cancellationToken);
        }

        public Task<TResult> ExecuteInTransactionAsync<TResult>(
            Func<CancellationToken, Task<TResult>> action,
            CancellationToken cancellationToken = default) =>
            _inner.ExecuteInTransactionAsync(action, cancellationToken);

        public Task ExecuteInTransactionAsync(
            Func<CancellationToken, Task> action,
            CancellationToken cancellationToken = default) =>
            _inner.ExecuteInTransactionAsync(action, cancellationToken);
    }

    [Fact]
    public async Task RegistrationService_ShouldEnforceAllEligibilityGuards_RetryOnConcurrency_AndAllowReRegistrationAfterCancel()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"RegGuards_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];
        var drlCat = await context.DrlCategories.FirstAsync();

        var now = new DateTimeOffset(2026, 12, 1, 9, 0, 0, TimeSpan.Zero);
        var evMain = new Event
        {
            Title = "Sự kiện Chính",
            Description = "Mô tả",
            StartTime = now.AddHours(5),
            EndTime = now.AddHours(7),
            RegistrationDeadline = now.AddHours(4),
            LocationName = "Hội trường A",
            MaxCapacity = 50,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            HmacSecretKey = "EDGE_MAIN_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        var evOverlap = new Event
        {
            Title = "Sự kiện Trùng Lịch",
            Description = "Mô tả",
            StartTime = now.AddHours(6),
            EndTime = now.AddHours(8),
            RegistrationDeadline = now.AddHours(5),
            LocationName = "Hội trường B",
            MaxCapacity = 50,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            HmacSecretKey = "EDGE_OVERLAP_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        var evClosed = new Event
        {
            Title = "Sự kiện Hết Hạn Đăng Ký",
            Description = "Mô tả",
            StartTime = now.AddHours(3),
            EndTime = now.AddHours(5),
            RegistrationDeadline = now.AddMinutes(-5),
            LocationName = "Hội trường C",
            MaxCapacity = 50,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            HmacSecretKey = "EDGE_CLOSED_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        context.Events.AddRange(evMain, evOverlap, evClosed);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(now);
        var eventRepo = new EventRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
        var emailSvc = new RecordingEmailService();
        var waitlistSvc = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, emailSvc, clock);
        var flakyUow = new FlakyConcurrencyUnitOfWork(context, failuresBeforeSuccess: 1);
        var regSvc = new RegistrationService(
            eventRepo,
            regRepo,
            userRepo,
            notifRepo,
            waitlistSvc,
            flakyUow,
            clock,
            new RegisterEventRequestValidator());

        await FluentActions.Awaiting(() => regSvc.RegisterAsync(student1.Id, new RegisterEventRequest(evClosed.Id)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "REGISTRATION_CLOSED");

        var reg1 = await regSvc.RegisterAsync(student1.Id, new RegisterEventRequest(evMain.Id));
        reg1.Status.Should().Be(RegistrationStatus.Confirmed);
        flakyUow.SaveAttempts.Should().Be(2);

        await FluentActions.Awaiting(() => regSvc.RegisterAsync(student1.Id, new RegisterEventRequest(evMain.Id)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "ALREADY_REGISTERED");

        await FluentActions.Awaiting(() => regSvc.RegisterAsync(student1.Id, new RegisterEventRequest(evOverlap.Id)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "SCHEDULE_CONFLICT");

        await regSvc.CancelByEventAsync(student1.Id, evMain.Id);
        var reg1Again = await regSvc.RegisterAsync(student1.Id, new RegisterEventRequest(evMain.Id));
        reg1Again.Status.Should().Be(RegistrationStatus.Confirmed);
        (await context.Events.FindAsync(evMain.Id))!.RegisteredCount.Should().Be(1);

        clock.UtcNow = evMain.StartTime.AddMinutes(-90);
        await FluentActions.Awaiting(() => regSvc.CancelByEventAsync(student1.Id, evMain.Id))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "CANCEL_WINDOW_CLOSED");

        clock.UtcNow = now;
        var trackedStudent2 = (await context.Users.FindAsync(student2.Id))!;
        trackedStudent2.LockedUntil = now.AddDays(5);
        await context.SaveChangesAsync();
        await FluentActions.Awaiting(() => regSvc.RegisterAsync(student2.Id, new RegisterEventRequest(evMain.Id)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "STUDENT_LOCKED");

        trackedStudent2.LockedUntil = null;
        trackedStudent2.IsActive = false;
        await context.SaveChangesAsync();
        await FluentActions.Awaiting(() => regSvc.RegisterAsync(student2.Id, new RegisterEventRequest(evMain.Id)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "ACCOUNT_INACTIVE");
    }

    [Fact]
    public async Task EventService_ShouldBlockLockedSemesterOnSubmitApproveUpdate_RejectApprovedEvent_AndDeactivatedManager()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"EventHardening_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var tc1 = await context.DrlCategories.SingleAsync(c => c.Code == "TC1");
        var hk1 = await context.Semesters.SingleAsync(s => s.IsCurrent);

        var clock = new FakeDateTimeProvider(DateTimeOffset.UtcNow);
        var eventRepo = new EventRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
        var emailSvc = new RecordingEmailService();
        var waitlistSvc = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, emailSvc, clock);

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
            waitlistSvc,
            emailSvc,
            new UnitOfWork(context),
            clock,
            new CreateEventRequestValidator(),
            new UpdateEventRequestValidator(),
            new RejectEventRequestValidator(),
            new CancelEventRequestValidator(),
            new AssignEventManagerRequestValidator(),
            new AssignEventScannersRequestValidator());

        var start = DateTimeOffset.UtcNow.AddDays(6);

        var draft = await eventService.CreateEventAsync(
            manager.Id,
            UserRole.EventManager,
            new CreateEventRequest(
                "Sự kiện Trước Khi Khóa Học Kỳ",
                "Mô tả chi tiết",
                null,
                start,
                start.AddHours(2),
                start.AddDays(-1),
                "Hội trường A",
                20.94711,
                105.75925,
                150,
                50,
                5,
                false,
                manager.FacultyId,
                tc1.Id,
                SaveAsDraft: true,
                SemesterId: hk1.Id));

        hk1.IsLocked = true;
        await context.SaveChangesAsync();

        await FluentActions.Awaiting(() => eventService.SubmitEventAsync(draft.Id, manager.Id, UserRole.EventManager))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "SEMESTER_LOCKED");

        await FluentActions.Awaiting(() => eventService.ApproveEventAsync(draft.Id, admin.Id))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "SEMESTER_LOCKED");

        await FluentActions.Awaiting(() => eventService.UpdateEventAsync(
                draft.Id,
                manager.Id,
                UserRole.EventManager,
                new UpdateEventRequest(
                    draft.Title,
                    draft.Description,
                    null,
                    start,
                    start.AddHours(2),
                    start.AddDays(-1),
                    draft.LocationName,
                    20.94711,
                    105.75925,
                    150,
                    50,
                    8,
                    false,
                    tc1.Id,
                    hk1.Id)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "SEMESTER_LOCKED");

        hk1.IsLocked = false;
        await context.SaveChangesAsync();

        await eventService.SubmitEventAsync(draft.Id, manager.Id, UserRole.EventManager);
        await eventService.ApproveEventAsync(draft.Id, admin.Id);

        await FluentActions.Awaiting(() => eventService.RejectEventAsync(draft.Id, admin.Id, new RejectEventRequest("Từ chối sau khi đã duyệt")))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "INVALID_EVENT_STATUS");

        await FluentActions.Awaiting(() => eventService.UpdateEventAsync(
                draft.Id,
                admin.Id,
                UserRole.Admin,
                new UpdateEventRequest(
                    draft.Title,
                    draft.Description,
                    null,
                    start,
                    start.AddHours(2),
                    start.AddDays(-1),
                    draft.LocationName,
                    Latitude: 20.94,
                    Longitude: null,
                    150,
                    50,
                    5,
                    false,
                    tc1.Id,
                    hk1.Id)))
            .Should().ThrowAsync<ValidationException>();

        manager.IsActive = false;
        await context.SaveChangesAsync();

        await FluentActions.Awaiting(() => eventService.CancelEventAsync(
                draft.Id,
                manager.Id,
                UserRole.EventManager,
                new CancelEventRequest("Tài khoản đã bị vô hiệu hóa vẫn cố tình hủy sự kiện")))
            .Should().ThrowAsync<ForbiddenException>();
    }

    [Fact]
    public async Task AbsenceAppeal_ValidatorAndCrossManagerEventFilter_ShouldRejectUnsafeUrlsAndIdorProbes()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"AppealHardening_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var managerA = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var managerB = await context.Users.SingleAsync(u => u.Email == "chunhiem2@dainam.edu.vn");
        var evManagerB = await context.Events.FirstAsync(e => e.ManagerUserId == managerB.Id);
        var student1 = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var student2 = await context.Users.Where(u => u.Role == UserRole.Student).Skip(1).FirstAsync();

        var reg = new Registration
        {
            EventId = evManagerB.Id,
            StudentId = student1.Id,
            Status = RegistrationStatus.NoShow,
            TicketCode = "DNU-APP-EDGE"
        };
        context.Registrations.Add(reg);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(DateTimeOffset.UtcNow);
        var appealService = new AbsenceAppealService(
            new AbsenceAppealRepository(context),
            new RegistrationRepository(context),
            new ReputationLogRepository(context),
            new UserRepository(context),
            new NotificationRepository(context),
            new RecordingEmailService(),
            new UnitOfWork(context),
            clock,
            new CreateAbsenceAppealRequestValidator(),
            new ApproveAppealRequestValidator(),
            new RejectAppealRequestValidator(),
            realtimeNotifier: null,
            eventRepository: new EventRepository(context));

        await FluentActions.Awaiting(() => appealService.SubmitAppealAsync(
                student1.Id,
                reg.Id,
                new CreateAbsenceAppealRequest("Em bị sốt xuất huyết phải nằm viện điều trị theo hồ sơ.", "javascript:alert(1)")))
            .Should().ThrowAsync<ValidationException>();

        await FluentActions.Awaiting(() => appealService.SubmitAppealAsync(
                student2.Id,
                reg.Id,
                new CreateAbsenceAppealRequest("Cố tình gửi đơn giải trình hộ sinh viên khác trái phép.", "/uploads/evidences/test.jpg")))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "FORBIDDEN_REGISTRATION");

        await FluentActions.Awaiting(() => appealService.GetAppealsAsync(
                managerA.Id,
                UserRole.EventManager,
                status: null,
                eventId: evManagerB.Id))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "FORBIDDEN_APPEAL");
    }

    [Fact]
    public async Task Recommendation_FullEvent_NoShowIdempotency_AuthInvalidFaculty_AndStorageSecurity_ShouldBehaveSafely()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"MiscHardening_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var tc1 = await context.DrlCategories.SingleAsync(c => c.Code == "TC1");
        var currentSem = await context.Semesters.SingleAsync(s => s.IsCurrent);

        foreach (var e in await context.Events.ToListAsync())
        {
            e.Status = EventStatus.Completed;
        }

        var now = new DateTimeOffset(2026, 12, 15, 9, 0, 0, TimeSpan.Zero);
        var fullEvent = new Event
        {
            Title = "Sự kiện Đã Đầy 100%",
            Description = "Mô tả",
            StartTime = now.AddDays(10),
            EndTime = now.AddDays(10).AddHours(2),
            RegistrationDeadline = now.AddDays(9),
            LocationName = "Hội trường A",
            MaxCapacity = 50,
            RegisteredCount = 50,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            HmacSecretKey = "FULL_EVENT_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = tc1.Id,
            SemesterId = currentSem.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var endedNoCheckoutEv = new Event
        {
            Title = "Sự kiện Đổi RequireCheckOut Sau Khi Check-in",
            Description = "Mô tả",
            StartTime = now.AddHours(-4),
            EndTime = now.AddMinutes(-90),
            RegistrationDeadline = now.AddHours(-5),
            LocationName = "Hội trường B",
            MaxCapacity = 50,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "ENDED_EDGE_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = tc1.Id,
            SemesterId = currentSem.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        context.Events.AddRange(fullEvent, endedNoCheckoutEv);

        var regCheckedIn = new Registration
        {
            EventId = endedNoCheckoutEv.Id,
            StudentId = student.Id,
            Status = RegistrationStatus.Confirmed,
            TicketCode = "DNU-EDGE-CHK"
        };
        context.Registrations.Add(regCheckedIn);
        context.CheckIns.Add(new CheckIn
        {
            RegistrationId = regCheckedIn.Id,
            EventId = endedNoCheckoutEv.Id,
            CheckInTime = endedNoCheckoutEv.StartTime.AddMinutes(5)
        });
        await context.SaveChangesAsync();

        var recommender = new EventRecommendationService(
            new UserRepository(context),
            new DrlQueryRepository(context),
            new EventRepository(context),
            new RegistrationRepository(context),
            new FacultyFollowerRepository(context),
            new FakeDateTimeProvider(now));

        var recResult = await recommender.GetRecommendationsAsync(student.Id, limit: 4);
        var fullRec = recResult.Recommendations.Single(r => r.Event.Id == fullEvent.Id);
        fullRec.ReasonBadges.Should().NotContain("Sắp hết chỗ");
        fullRec.ReasonBadges.Should().Contain("Đã đủ chỗ (Danh sách chờ)");

        var job = new NoShowPenaltyJob(context, new FakeDateTimeProvider(now), NullLogger<NoShowPenaltyJob>.Instance);
        await job.ProcessEndedEventsAsync();
        await job.ProcessEndedEventsAsync();

        (await context.Registrations.FindAsync(regCheckedIn.Id))!.Status.Should().Be(RegistrationStatus.Attended);
        (await context.Events.FindAsync(endedNoCheckoutEv.Id))!.Status.Should().Be(EventStatus.Completed);

        var clock = new FakeDateTimeProvider(now);
        var jwtGenerator = new JwtTokenGenerator(
            Options.Create(new JwtOptions
            {
                Secret = "TEST_SUPER_SECRET_JWT_SIGNING_KEY_32_CHARS_LONG",
                Issuer = "StudentEventSystem",
                Audience = "StudentEventClients",
                ExpiryMinutes = 60
            }),
            clock);

        var authService = new AuthService(
            new UserRepository(context),
            new FacultyRepository(context),
            new RefreshTokenRepository(context),
            new ReputationLogRepository(context),
            new UnitOfWork(context),
            hasher,
            jwtGenerator,
            new InMemoryFileStorageService(),
            new RecordingEmailService(),
            clock,
            new LoginRequestValidator(),
            new RegisterRequestValidator(),
            new RefreshTokenRequestValidator(),
            new UpdateProfileRequestValidator(),
            new ChangePasswordRequestValidator(),
            new ForgotPasswordRequestValidator(),
            new ResetPasswordRequestValidator());

        await FluentActions.Awaiting(() => authService.RegisterAsync(
                new RegisterRequest("1671029999", "sv999@dainam.edu.vn", "Student@123", "Sinh Viên Test", Guid.NewGuid())))
            .Should().ThrowAsync<NotFoundException>()
            .Where(ex => ex.ErrorCode == "FACULTY_NOT_FOUND");

        var tempRoot = Path.Combine(Path.GetTempPath(), $"StudentEventHardening_{Guid.NewGuid():N}");
        Directory.CreateDirectory(Path.Combine(tempRoot, "wwwroot", "uploads"));
        Directory.CreateDirectory(Path.Combine(tempRoot, "wwwroot", "uploads_secret"));
        await File.WriteAllTextAsync(Path.Combine(tempRoot, "wwwroot", "uploads_secret", "leak.txt"), "TOP_SECRET");

        try
        {
            var env = new FakeHostEnvironment { ContentRootPath = tempRoot };
            var storage = new LocalFileStorageService(env);

            (await storage.ReadFileAsync("/uploads_secret/leak.txt")).Should().BeNull();
            (await storage.ReadFileAsync("/uploads/../uploads_secret/leak.txt")).Should().BeNull();

            var mailService = new MailKitEmailService(
                Options.Create(new SmtpOptions { Host = string.Empty }),
                NullLogger<MailKitEmailService>.Instance,
                env);

            var mailTasks = Enumerable.Range(1, 10)
                .Select(i => mailService.SendAsync($"user{i}@dainam.edu.vn", $"Concurrent #{i}", "<p>Test</p>"))
                .ToArray();
            await Task.WhenAll(mailTasks);

            var logFile = Directory.GetFiles(Path.Combine(tempRoot, "App_Data", "mail-logs"), "emails_*.log").Single();
            var content = await File.ReadAllTextAsync(logFile);
            content.Split("Concurrent #").Length.Should().Be(11);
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
