using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using StudentEvent.Application.DTOs.Certificates;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Certificates;
using StudentEvent.Application.Validators.CheckIns;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Jobs;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class CheckInAndNoShowTests
{
    [Fact]
    public async Task CheckInWindow_And_CheckOutMinimumDuration_ShouldEnforceConflictExceptions()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"CheckInWindowTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];

        var student3 = new User
        {
            StudentCode = "1671020003",
            Email = "sv03@dainam.edu.vn",
            PasswordHash = hasher.Hash("Student@123"),
            FullName = "Phạm Văn C",
            Role = UserRole.Student,
            ReputationScore = 100,
            IsActive = true
        };
        context.Users.Add(student3);

        var startTime = new DateTimeOffset(2026, 8, 10, 10, 0, 0, TimeSpan.Zero);
        var endTime = startTime.AddHours(2);

        var ev = new Event
        {
            Title = "Hội thảo AI 2026",
            Description = "Hội thảo chuyên đề",
            StartTime = startTime,
            EndTime = endTime,
            RegistrationDeadline = startTime.AddHours(-2),
            LocationName = "Hội trường A1",
            Latitude = null,
            Longitude = null,
            MaxCapacity = 100,
            RegisteredCount = 3,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = true,
            HmacSecretKey = "CHECKIN_WINDOW_TEST_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = (await context.DrlCategories.FirstAsync()).Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        context.Events.Add(ev);

        var reg1 = new Registration { EventId = ev.Id, StudentId = student1.Id, Status = RegistrationStatus.Confirmed, TicketCode = "DNU-TEST-001" };
        var reg2 = new Registration { EventId = ev.Id, StudentId = student2.Id, Status = RegistrationStatus.Confirmed, TicketCode = "DNU-TEST-002" };
        var reg3 = new Registration { EventId = ev.Id, StudentId = student3.Id, Status = RegistrationStatus.Confirmed, TicketCode = "DNU-TEST-003" };
        context.Registrations.AddRange(reg1, reg2, reg3);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(startTime.AddMinutes(-61));
        var qrService = new QrSecurityService();
        var checkInService = new CheckInService(
            new EventRepository(context),
            new EventScannerAssignmentRepository(context),
            new RegistrationRepository(context),
            new CheckInRepository(context),
            new UserRepository(context),
            new NotificationRepository(context),
            new ReputationLogRepository(context),
            new UnitOfWork(context),
            qrService,
            clock,
            new ScanDynamicQrRequestValidator(),
            new ScanTicketRequestValidator(),
            new ConfirmScanRequestValidator());

        var certService = new CertificateService(
            new EventRepository(context),
            new RegistrationRepository(context),
            new FeedbackRepository(context),
            new CertificateRepository(context),
            new UserRepository(context),
            new NotificationRepository(context),
            new UnitOfWork(context),
            new NoOpBackgroundJobScheduler(),
            new StubCertificatePdfService(),
            new InMemoryFileStorageService(),
            clock,
            new SubmitFeedbackRequestValidator());

        // 1. Check-in 61 minutes before StartTime -> blocked by ConflictException
        var earlyQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckIn, clock.UtcNow).Token;
        await FluentActions.Awaiting(() =>
                checkInService.ScanDynamicQrAsync(student1.Id, new ScanDynamicQrRequest(earlyQr, null, null)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "CHECKIN_TOO_EARLY");

        // 2. Check-in at StartTime (10:00:00) -> succeeds
        clock.UtcNow = startTime;
        var validInQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckIn, clock.UtcNow).Token;
        var inResult = await checkInService.ScanDynamicQrAsync(student1.Id, new ScanDynamicQrRequest(validInQr, null, null));
        inResult.RegistrationStatus.Should().Be(RegistrationStatus.Confirmed);

        // 3. Immediate Check-out after 5 seconds -> blocked
        clock.UtcNow = startTime.AddSeconds(5);
        var tooEarlyOutQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckOut, clock.UtcNow).Token;
        await FluentActions.Awaiting(() =>
                checkInService.ScanDynamicQrAsync(student1.Id, new ScanDynamicQrRequest(tooEarlyOutQr, null, null)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "CHECKOUT_TOO_EARLY");

        // 4. Check-out after 50% duration (60 min) -> succeeds (Attended)
        clock.UtcNow = startTime.AddMinutes(60);
        var validOutQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckOut, clock.UtcNow).Token;
        var outResult = await checkInService.ScanDynamicQrAsync(student1.Id, new ScanDynamicQrRequest(validOutQr, null, null));
        outResult.RegistrationStatus.Should().Be(RegistrationStatus.Attended);

        // 5. Feedback & Certificate before EndTime -> blocked
        clock.UtcNow = startTime.AddMinutes(65);
        await FluentActions.Awaiting(() =>
                certService.SubmitFeedbackAndIssueCertificateAsync(student1.Id, ev.Id, new SubmitFeedbackRequest(5, "Rất bổ ích", null)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "EVENT_NOT_ENDED");

        // 6. Student 2 checks in late at 11:20, checks out at 11:30 (final 30m window) -> succeeds
        clock.UtcNow = endTime.AddMinutes(-40);
        var s2InQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckIn, clock.UtcNow).Token;
        await checkInService.ScanDynamicQrAsync(student2.Id, new ScanDynamicQrRequest(s2InQr, null, null));

        clock.UtcNow = endTime.AddMinutes(-30);
        var s2OutQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckOut, clock.UtcNow).Token;
        var s2Out = await checkInService.ScanDynamicQrAsync(student2.Id, new ScanDynamicQrRequest(s2OutQr, null, null));
        s2Out.RegistrationStatus.Should().Be(RegistrationStatus.Attended);

        // 7. After EndTime (12:15): DynamicQR Check-in blocked, Desk Check-in allowed until EndTime + 30m
        clock.UtcNow = endTime.AddMinutes(15);
        var lateDynamicQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckIn, clock.UtcNow).Token;
        await FluentActions.Awaiting(() =>
                checkInService.ScanDynamicQrAsync(student3.Id, new ScanDynamicQrRequest(lateDynamicQr, null, null)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "CHECKIN_WINDOW_CLOSED");

        var manualIn = await checkInService.ScanTicketOrManualAsync(
            manager.Id,
            UserRole.EventManager,
            new ScanTicketRequest(ev.Id, null, student3.StudentCode, DynamicQrCheckType.CheckIn));
        manualIn.Method.Should().Be(CheckInMethod.Manual);

        // 8. Feedback & Certificate after EndTime -> succeeds
        var feedbackResult = await certService.SubmitFeedbackAndIssueCertificateAsync(
            student1.Id,
            ev.Id,
            new SubmitFeedbackRequest(5, "Chương trình rất chuyên nghiệp", null));
        feedbackResult.VerificationCode.Should().StartWith("DNU-CERT-");

        // 9. Check-out past EndTime + 60m -> blocked
        clock.UtcNow = endTime.AddMinutes(61);
        var expiredOutQr = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckOut, clock.UtcNow).Token;
        await FluentActions.Awaiting(() =>
                checkInService.ScanDynamicQrAsync(student3.Id, new ScanDynamicQrRequest(expiredOutQr, null, null)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "CHECKOUT_WINDOW_CLOSED");
    }

    [Fact]
    public async Task NoShowPenaltyJob_ShouldPenalizeMissingCheckInAndMissingCheckOut_CancelWaitlist_AndCompleteEvent()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"NoShowJobTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var drlCat = await context.DrlCategories.FirstAsync();

        User CreateStudent(string code, int reputation) => new()
        {
            StudentCode = code,
            Email = $"{code.ToLowerInvariant()}@dainam.edu.vn",
            PasswordHash = hasher.Hash("Student@123"),
            FullName = $"Sinh viên {code}",
            Role = UserRole.Student,
            ReputationScore = reputation,
            IsActive = true
        };

        var absentStudent = CreateStudent("NS001", 65);
        var skippedCheckOutStudent = CreateStudent("NS002", 60);
        var attendedStudent = CreateStudent("NS003", 100);
        var waitlistedStudent = CreateStudent("NS004", 100);

        context.Users.AddRange(absentStudent, skippedCheckOutStudent, attendedStudent, waitlistedStudent);

        var now = new DateTimeOffset(2026, 9, 1, 12, 0, 0, TimeSpan.Zero);

        var endedEvent = new Event
        {
            Title = "Sự kiện đã hết hạn ân hạn Check-out",
            Description = "Mô tả",
            StartTime = now.AddHours(-3),
            EndTime = now.AddMinutes(-75),
            RegistrationDeadline = now.AddHours(-4),
            LocationName = "Hội trường A",
            MaxCapacity = 3,
            RegisteredCount = 3,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = true,
            HmacSecretKey = "NOSHOW_EVENT_1_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var graceEvent = new Event
        {
            Title = "Sự kiện đang trong 60 phút ân hạn Check-out",
            Description = "Mô tả",
            StartTime = now.AddHours(-2),
            EndTime = now.AddMinutes(-30),
            RegistrationDeadline = now.AddHours(-3),
            LocationName = "Hội trường B",
            MaxCapacity = 10,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = true,
            HmacSecretKey = "NOSHOW_EVENT_2_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        context.Events.AddRange(endedEvent, graceEvent);

        var regAbsent = new Registration { EventId = endedEvent.Id, StudentId = absentStudent.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-NS1" };
        var regSkippedOut = new Registration { EventId = endedEvent.Id, StudentId = skippedCheckOutStudent.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-NS2" };
        var regAttended = new Registration { EventId = endedEvent.Id, StudentId = attendedStudent.Id, Status = RegistrationStatus.Attended, TicketCode = "T-NS3" };
        var regWaitlisted = new Registration { EventId = endedEvent.Id, StudentId = waitlistedStudent.Id, Status = RegistrationStatus.Waitlisted };
        var regGrace = new Registration { EventId = graceEvent.Id, StudentId = attendedStudent.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-GR1" };

        context.Registrations.AddRange(regAbsent, regSkippedOut, regAttended, regWaitlisted, regGrace);

        context.CheckIns.Add(new CheckIn
        {
            RegistrationId = regSkippedOut.Id,
            EventId = endedEvent.Id,
            CheckInTime = endedEvent.StartTime.AddMinutes(5),
            CheckOutTime = null
        });

        context.CheckIns.Add(new CheckIn
        {
            RegistrationId = regAttended.Id,
            EventId = endedEvent.Id,
            CheckInTime = endedEvent.StartTime.AddMinutes(5),
            CheckOutTime = endedEvent.EndTime.AddMinutes(-5)
        });

        await context.SaveChangesAsync();

        var job = new NoShowPenaltyJob(context, new FakeDateTimeProvider(now), NullLogger<NoShowPenaltyJob>.Instance);
        await job.ProcessEndedEventsAsync();

        (await context.Events.FindAsync(endedEvent.Id))!.Status.Should().Be(EventStatus.Completed);
        (await context.Events.FindAsync(graceEvent.Id))!.Status.Should().Be(EventStatus.Approved);
        (await context.Registrations.FindAsync(regGrace.Id))!.Status.Should().Be(RegistrationStatus.Confirmed);

        (await context.Registrations.FindAsync(regAbsent.Id))!.Status.Should().Be(RegistrationStatus.NoShow);
        var updatedAbsent = (await context.Users.FindAsync(absentStudent.Id))!;
        updatedAbsent.ReputationScore.Should().Be(50);
        updatedAbsent.LockedUntil.Should().Be(now.AddDays(14));

        (await context.Registrations.FindAsync(regSkippedOut.Id))!.Status.Should().Be(RegistrationStatus.NoShow);
        var updatedSkipped = (await context.Users.FindAsync(skippedCheckOutStudent.Id))!;
        updatedSkipped.ReputationScore.Should().Be(50);
        updatedSkipped.LockedUntil.Should().Be(now.AddDays(14));

        var skippedNotif = await context.Notifications.SingleAsync(n => n.UserId == skippedCheckOutStudent.Id);
        skippedNotif.Content.Should().Contain("Check-out");
        skippedNotif.Content.Should().Contain("10");

        (await context.Registrations.FindAsync(regAttended.Id))!.Status.Should().Be(RegistrationStatus.Attended);
        (await context.Users.FindAsync(attendedStudent.Id))!.ReputationScore.Should().Be(100);

        var updatedWaitlist = (await context.Registrations.FindAsync(regWaitlisted.Id))!;
        updatedWaitlist.Status.Should().Be(RegistrationStatus.Cancelled);
        updatedWaitlist.CancelledAt.Should().Be(now);
        (await context.Users.FindAsync(waitlistedStudent.Id))!.ReputationScore.Should().Be(100);
    }
}
