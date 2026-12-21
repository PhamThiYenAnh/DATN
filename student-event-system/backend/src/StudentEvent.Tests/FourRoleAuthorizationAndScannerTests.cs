using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Auth;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Auth;
using StudentEvent.Application.Validators.CheckIns;
using StudentEvent.Application.Validators.Events;
using Microsoft.Extensions.Options;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class FourRoleAuthorizationAndScannerTests
{
    private sealed class RecordingRealtimeNotifier : IRealtimeNotifier
    {
        public List<(Guid UserId, RealtimeNotificationPayload Payload)> UserNotifications { get; } = new();
        public List<(Guid EventId, RealtimeAttendancePayload Payload)> AttendanceBroadcasts { get; } = new();

        public Task NotifyUserAsync(Guid userId, RealtimeNotificationPayload payload, CancellationToken ct = default)
        {
            UserNotifications.Add((userId, payload));
            return Task.CompletedTask;
        }

        public Task BroadcastEventAttendanceAsync(Guid eventId, RealtimeAttendancePayload payload, CancellationToken ct = default)
        {
            AttendanceBroadcasts.Add((eventId, payload));
            return Task.CompletedTask;
        }
    }

    [Fact]
    public async Task AdminAssignsEventManager_AndEnforcesStrictPerEventManagerIsolation()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"FourRoleManagerAssign_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var managerA = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var managerB = await context.Users.SingleAsync(u => u.Email == "chunhiem2@dainam.edu.vn");
        var scanner1 = await context.Users.SingleAsync(u => u.Email == "soatve@dainam.edu.vn");
        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var facultyCntt = await context.Faculties.SingleAsync(f => f.Code == "CNTT");
        var drlCat = await context.DrlCategories.FirstAsync();

        var clock = new FakeDateTimeProvider(DateTimeOffset.UtcNow);
        var realtime = new RecordingRealtimeNotifier();
        var eventRepo = new EventRepository(context);
        var scannerRepo = new EventScannerAssignmentRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
        var emailSvc = new RecordingEmailService();
        var waitlistSvc = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, emailSvc, clock, realtime);

        var eventService = new EventService(
            eventRepo,
            new EventApprovalLogRepository(context),
            scannerRepo,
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
            new AssignEventScannersRequestValidator(),
            new FacultyFollowerRepository(context),
            realtime);

        var start = DateTimeOffset.UtcNow.AddDays(5);

        // 1. Admin creates event directly Approved and assigns EventManager A + TicketScanner 1
        var created = await eventService.CreateEventAsync(
            admin.Id,
            UserRole.Admin,
            new CreateEventRequest(
                "Hội nghị Khoa học Sinh viên DNU",
                "Sự kiện cấp Trường do Phòng CTSV khởi tạo và giao Chủ nhiệm Khoa CNTT phụ trách.",
                null,
                start,
                start.AddHours(3),
                start.AddDays(-1),
                "Hội trường A1 DNU",
                20.94711,
                105.75925,
                150,
                120,
                8,
                true,
                facultyCntt.Id,
                drlCat.Id,
                SaveAsDraft: false,
                SemesterId: null,
                ManagerUserId: managerA.Id,
                ScannerUserIds: new[] { scanner1.Id }));

        created.Status.Should().Be(EventStatus.Approved);
        created.ManagerUserId.Should().Be(managerA.Id);
        created.ManagerName.Should().Be(managerA.FullName);
        created.AssignedScanners.Should().ContainSingle(s => s.ScannerUserId == scanner1.Id);
        realtime.UserNotifications.Should().Contain(n => n.UserId == managerA.Id);
        realtime.UserNotifications.Should().Contain(n => n.UserId == scanner1.Id);

        // 2. EventManager B (even though active EventManager) is BLOCKED from modifying or assigning scanners on EventManager A's event
        await FluentActions.Awaiting(() => eventService.AssignScannersAsync(
                created.Id,
                managerB.Id,
                UserRole.EventManager,
                new AssignEventScannersRequest(Array.Empty<Guid>())))
            .Should().ThrowAsync<ForbiddenException>();

        // 3. Cannot assign a Student as EventManager or TicketScanner
        await FluentActions.Awaiting(() => eventService.AssignManagerAsync(
                created.Id,
                admin.Id,
                new AssignEventManagerRequest(student.Id)))
            .Should().ThrowAsync<ValidationException>();

        await FluentActions.Awaiting(() => eventService.AssignScannersAsync(
                created.Id,
                managerA.Id,
                UserRole.EventManager,
                new AssignEventScannersRequest(new[] { student.Id })))
            .Should().ThrowAsync<ValidationException>();

        // 4. Admin reassigns event from EventManager A -> EventManager B
        var reassigned = await eventService.AssignManagerAsync(
            created.Id,
            admin.Id,
            new AssignEventManagerRequest(managerB.Id));
        reassigned.ManagerUserId.Should().Be(managerB.Id);
        realtime.UserNotifications.Should().Contain(n => n.UserId == managerB.Id);

        // Now Manager A is blocked while Manager B can manage scanners
        await FluentActions.Awaiting(() => eventService.AssignScannersAsync(
                created.Id,
                managerA.Id,
                UserRole.EventManager,
                new AssignEventScannersRequest(new[] { scanner1.Id })))
            .Should().ThrowAsync<ForbiddenException>();

        var scanner2 = await context.Users.SingleAsync(u => u.Email == "soatve2@dainam.edu.vn");
        var updatedScanners = await eventService.AssignScannersAsync(
            created.Id,
            managerB.Id,
            UserRole.EventManager,
            new AssignEventScannersRequest(new[] { scanner1.Id, scanner2.Id }));
        updatedScanners.AssignedScanners.Should().HaveCount(2);
    }

    [Fact]
    public async Task TicketScanner_InspectTicket_AndConfirmScan_ShouldWorkOnAssignedEvent_AndBlock403OnUnassignedEvent()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"FourRoleScannerDesk_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var scannerAssigned = await context.Users.SingleAsync(u => u.Email == "soatve@dainam.edu.vn");
        var scannerUnassigned = await context.Users.SingleAsync(u => u.Email == "soatve2@dainam.edu.vn");
        var students = await context.Users.Where(u => u.Role == UserRole.Student).OrderBy(u => u.StudentCode).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];
        var drlCat = await context.DrlCategories.FirstAsync();

        var now = new DateTimeOffset(2026, 12, 20, 9, 0, 0, TimeSpan.Zero);

        var assignedEvent = new Event
        {
            Title = "Ngày hội Việc làm DNU 2026",
            Description = "Sự kiện tuyển dụng & kết nối doanh nghiệp",
            StartTime = now.AddMinutes(10),
            EndTime = now.AddHours(3),
            RegistrationDeadline = now,
            LocationName = "Sảnh A - DNU",
            MaxCapacity = 100,
            RegisteredCount = 1,
            DrlPoints = 6,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "SCANNER_ASSIGNED_EVENT_SECRET_KEY_123456",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = admin.Id,
            ManagerUserId = manager.Id
        };

        var otherEvent = new Event
        {
            Title = "Hội thảo Khác Ngoài Ca Trực",
            Description = "Sự kiện khác",
            StartTime = now.AddMinutes(10),
            EndTime = now.AddHours(3),
            RegistrationDeadline = now,
            LocationName = "Hội trường B - DNU",
            MaxCapacity = 100,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "SCANNER_OTHER_EVENT_SECRET_KEY_123456",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = admin.Id,
            ManagerUserId = manager.Id
        };

        context.Events.AddRange(assignedEvent, otherEvent);

        // Assign ONLY scannerAssigned to assignedEvent (scannerUnassigned has NO assignment here)
        context.EventScannerAssignments.Add(new EventScannerAssignment
        {
            EventId = assignedEvent.Id,
            ScannerUserId = scannerAssigned.Id,
            AssignedByUserId = manager.Id,
            CreatedAt = now.AddDays(-1)
        });

        var confirmedReg = new Registration
        {
            EventId = assignedEvent.Id,
            StudentId = student1.Id,
            Status = RegistrationStatus.Confirmed,
            TicketCode = "DNU-26JOB-0001"
        };
        var waitlistedReg = new Registration
        {
            EventId = assignedEvent.Id,
            StudentId = student2.Id,
            Status = RegistrationStatus.Waitlisted,
            TicketCode = null
        };
        var wrongEventReg = new Registration
        {
            EventId = otherEvent.Id,
            StudentId = student1.Id,
            Status = RegistrationStatus.Confirmed,
            TicketCode = "DNU-26OTH-9999"
        };

        context.Registrations.AddRange(confirmedReg, waitlistedReg, wrongEventReg);
        student1.ReputationScore = 90;
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(now);
        var realtime = new RecordingRealtimeNotifier();
        var checkInService = new CheckInService(
            new EventRepository(context),
            new EventScannerAssignmentRepository(context),
            new RegistrationRepository(context),
            new CheckInRepository(context),
            new UserRepository(context),
            new NotificationRepository(context),
            new ReputationLogRepository(context),
            new UnitOfWork(context),
            new QrSecurityService(),
            clock,
            new ScanDynamicQrRequestValidator(),
            new ScanTicketRequestValidator(),
            new ConfirmScanRequestValidator(),
            realtime);

        // 1. Assigned TicketScanner inspects valid ticket -> returns full Student info + EligibleForCheckIn
        var inspectOk = await checkInService.InspectTicketAsync(
            scannerAssigned.Id,
            UserRole.TicketScanner,
            assignedEvent.Id,
            confirmedReg.TicketCode!);

        inspectOk.StudentId.Should().Be(student1.Id);
        inspectOk.StudentCode.Should().Be(student1.StudentCode);
        inspectOk.FullName.Should().Be(student1.FullName);
        inspectOk.ReputationScore.Should().Be(90);
        inspectOk.IsAssignedEventMatch.Should().BeTrue();
        inspectOk.Verdict.Should().Be(TicketVerificationVerdict.EligibleForCheckIn);
        inspectOk.CanConfirmCheckIn.Should().BeTrue();
        // InspectTicket must be strictly read-only (0 CheckIn records written)
        (await context.CheckIns.CountAsync()).Should().Be(0);

        // 2. Assigned TicketScanner inspects Waitlisted student by MSSV -> InWaitlist, cannot confirm
        var inspectWaitlist = await checkInService.InspectTicketAsync(
            scannerAssigned.Id,
            UserRole.TicketScanner,
            assignedEvent.Id,
            student2.StudentCode!);

        inspectWaitlist.Verdict.Should().Be(TicketVerificationVerdict.InWaitlist);
        inspectWaitlist.CanConfirmCheckIn.Should().BeFalse();

        // 3. Student presents ticket belonging to OTHER event -> IsAssignedEventMatch == false & CancelledOrInvalid!
        var inspectWrongEvent = await checkInService.InspectTicketAsync(
            scannerAssigned.Id,
            UserRole.TicketScanner,
            assignedEvent.Id,
            wrongEventReg.TicketCode!);

        inspectWrongEvent.IsAssignedEventMatch.Should().BeFalse();
        inspectWrongEvent.Verdict.Should().Be(TicketVerificationVerdict.CancelledOrInvalid);
        inspectWrongEvent.CanConfirmCheckIn.Should().BeFalse();

        // 4. Assigned TicketScanner confirms Check-in -> Attended, VerifiedByUserId recorded, +5 reputation, SignalR broadcast
        var confirmed = await checkInService.ConfirmScanAsync(
            scannerAssigned.Id,
            UserRole.TicketScanner,
            new ConfirmScanRequest(assignedEvent.Id, confirmedReg.TicketCode!, DynamicQrCheckType.CheckIn));

        confirmed.RegistrationStatus.Should().Be(RegistrationStatus.Attended);
        confirmed.Method.Should().Be(CheckInMethod.TicketScan);
        confirmed.VerifiedByName.Should().Be(scannerAssigned.FullName);

        var checkInRow = await context.CheckIns.SingleAsync(c => c.RegistrationId == confirmedReg.Id);
        checkInRow.VerifiedByUserId.Should().Be(scannerAssigned.Id);
        (await context.Users.FindAsync(student1.Id))!.ReputationScore.Should().Be(95);
        realtime.AttendanceBroadcasts.Should().ContainSingle(b => b.EventId == assignedEvent.Id);

        // Re-inspecting after check-in -> AlreadyCompleted
        var inspectAfter = await checkInService.InspectTicketAsync(
            scannerAssigned.Id,
            UserRole.TicketScanner,
            assignedEvent.Id,
            confirmedReg.TicketCode!);
        inspectAfter.Verdict.Should().Be(TicketVerificationVerdict.AlreadyCompleted);
        inspectAfter.VerifiedByName.Should().Be(scannerAssigned.FullName);

        // 5. UNASSIGNED TicketScanner is blocked with 403 ForbiddenException (FORBIDDEN_SCANNER_EVENT) on Inspect, Confirm, Attendance
        await FluentActions.Awaiting(() => checkInService.InspectTicketAsync(
                scannerUnassigned.Id,
                UserRole.TicketScanner,
                assignedEvent.Id,
                confirmedReg.TicketCode!))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "FORBIDDEN_SCANNER_EVENT");

        await FluentActions.Awaiting(() => checkInService.ConfirmScanAsync(
                scannerUnassigned.Id,
                UserRole.TicketScanner,
                new ConfirmScanRequest(assignedEvent.Id, confirmedReg.TicketCode!, DynamicQrCheckType.CheckIn)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "FORBIDDEN_SCANNER_EVENT");

        await FluentActions.Awaiting(() => checkInService.GetEventAttendanceAsync(
                assignedEvent.Id,
                scannerUnassigned.Id,
                UserRole.TicketScanner))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "FORBIDDEN_SCANNER_EVENT");
    }

    [Fact]
    public async Task ScanTicketOrManual_AndConfirmScan_ShouldRejectDeactivatedStudent()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"FourRoleDeactivatedStudentScan_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var scanner = await context.Users.SingleAsync(u => u.Email == "soatve@dainam.edu.vn");
        var student = await context.Users.SingleAsync(u => u.Email == "sinhvien@dainam.edu.vn");
        var drlCat = await context.DrlCategories.FirstAsync();
        var now = new DateTimeOffset(2026, 12, 20, 9, 0, 0, TimeSpan.Zero);

        var ev = new Event
        {
            Title = "Sự kiện Kiểm thử Tài khoản Vô hiệu hóa",
            Description = "Mô tả",
            StartTime = now.AddMinutes(10),
            EndTime = now.AddHours(3),
            RegistrationDeadline = now,
            LocationName = "Hội trường GD1",
            MaxCapacity = 100,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "DEACTIVATED_TEST_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = admin.Id,
            ManagerUserId = manager.Id
        };
        context.Events.Add(ev);
        context.EventScannerAssignments.Add(new EventScannerAssignment
        {
            EventId = ev.Id,
            ScannerUserId = scanner.Id,
            AssignedByUserId = admin.Id,
            CreatedAt = now.AddDays(-1)
        });
        var reg = new Registration
        {
            EventId = ev.Id,
            StudentId = student.Id,
            Status = RegistrationStatus.Confirmed,
            TicketCode = "DNU-26INACT-0001"
        };
        context.Registrations.Add(reg);
        student.IsActive = false;
        await context.SaveChangesAsync();

        var checkInService = new CheckInService(
            new EventRepository(context),
            new EventScannerAssignmentRepository(context),
            new RegistrationRepository(context),
            new CheckInRepository(context),
            new UserRepository(context),
            new NotificationRepository(context),
            new ReputationLogRepository(context),
            new UnitOfWork(context),
            new QrSecurityService(),
            new FakeDateTimeProvider(now),
            new ScanDynamicQrRequestValidator(),
            new ScanTicketRequestValidator(),
            new ConfirmScanRequestValidator());

        var inspect = await checkInService.InspectTicketAsync(scanner.Id, UserRole.TicketScanner, ev.Id, reg.TicketCode!);
        inspect.Verdict.Should().Be(TicketVerificationVerdict.CancelledOrInvalid);
        inspect.CanConfirmCheckIn.Should().BeFalse();

        await FluentActions.Awaiting(() => checkInService.ConfirmScanAsync(
                scanner.Id,
                UserRole.TicketScanner,
                new ConfirmScanRequest(ev.Id, reg.TicketCode!, DynamicQrCheckType.CheckIn)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "ACCOUNT_INACTIVE");

        await FluentActions.Awaiting(() => checkInService.ScanTicketOrManualAsync(
                scanner.Id,
                UserRole.TicketScanner,
                new ScanTicketRequest(ev.Id, reg.TicketCode, null, DynamicQrCheckType.CheckIn)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "ACCOUNT_INACTIVE");
    }

    [Fact]
    public async Task RefreshToken_ReplayOfRevokedToken_ShouldRevokeEntireTokenFamily()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"RefreshReuseDetection_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var clock = new FakeDateTimeProvider(new DateTimeOffset(2026, 12, 20, 10, 0, 0, TimeSpan.Zero));
        var jwtGen = new JwtTokenGenerator(
            Options.Create(new JwtOptions
            {
                Issuer = "StudentEvent.Test",
                Audience = "StudentEvent.Test",
                Secret = "TEST_SUPER_SECRET_KEY_AT_LEAST_32_CHARS_LONG",
                ExpiryMinutes = 30
            }),
            clock);

        var authService = new AuthService(
            new UserRepository(context),
            new FacultyRepository(context),
            new RefreshTokenRepository(context),
            new ReputationLogRepository(context),
            new UnitOfWork(context),
            hasher,
            jwtGen,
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

        // Verify all 4 requested username/password pairs login cleanly
        var adminLogin = await authService.LoginAsync(new LoginRequest("admin", "admin123"));
        adminLogin.User.Role.Should().Be(UserRole.Admin);

        var managerLogin = await authService.LoginAsync(new LoginRequest("chunhiem", "chunhiem123"));
        managerLogin.User.Role.Should().Be(UserRole.EventManager);

        var scannerLogin = await authService.LoginAsync(new LoginRequest("soatve", "soatve123"));
        scannerLogin.User.Role.Should().Be(UserRole.TicketScanner);

        var login = await authService.LoginAsync(new LoginRequest("sinhvien", "sinhvien123"));
        login.User.Role.Should().Be(UserRole.Student);
        var rotated = await authService.RefreshTokenAsync(new RefreshTokenRequest(login.RefreshToken));

        // Replaying the old (already rotated) refresh token must fail AND revoke the rotated descendant token
        await FluentActions.Awaiting(() => authService.RefreshTokenAsync(new RefreshTokenRequest(login.RefreshToken)))
            .Should().ThrowAsync<UnauthorizedException>()
            .Where(ex => ex.ErrorCode == "INVALID_REFRESH_TOKEN");

        await FluentActions.Awaiting(() => authService.RefreshTokenAsync(new RefreshTokenRequest(rotated.RefreshToken)))
            .Should().ThrowAsync<UnauthorizedException>()
            .Where(ex => ex.ErrorCode == "INVALID_REFRESH_TOKEN");
    }
}
