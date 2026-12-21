using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Events;
using StudentEvent.Application.Validators.Registrations;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class EventLifecycleAndSmartWaitlistTests
{
    private static (EventService EventService, RegistrationService RegistrationService, RecordingEmailService EmailService)
        CreateServices(StudentEventDbContext context, FakeDateTimeProvider clock)
    {
        var eventRepo = new EventRepository(context);
        var logRepo = new EventApprovalLogRepository(context);
        var scannerRepo = new EventScannerAssignmentRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var facultyRepo = new FacultyRepository(context);
        var notifRepo = new NotificationRepository(context);
        var uow = new UnitOfWork(context);
        var emailService = new RecordingEmailService();
        var waitlistService = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, emailService, clock);

        var eventService = new EventService(
            eventRepo,
            logRepo,
            scannerRepo,
            regRepo,
            userRepo,
            facultyRepo,
            new DrlCategoryRepository(context),
            new SemesterRepository(context),
            notifRepo,
            waitlistService,
            emailService,
            uow,
            clock,
            new CreateEventRequestValidator(),
            new UpdateEventRequestValidator(),
            new RejectEventRequestValidator(),
            new CancelEventRequestValidator(),
            new AssignEventManagerRequestValidator(),
            new AssignEventScannersRequestValidator());

        var regService = new RegistrationService(
            eventRepo,
            regRepo,
            userRepo,
            notifRepo,
            waitlistService,
            uow,
            clock,
            new RegisterEventRequestValidator());

        return (eventService, regService, emailService);
    }

    [Fact]
    public async Task EventLifecycle_Draft_Submit_Reject_Resubmit_Approve_AndCriticalUpdate_ShouldRecordApprovalLogs()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"EventLifecycleTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var drlCat = await context.DrlCategories.FirstAsync();

        var clock = new FakeDateTimeProvider(DateTimeOffset.UtcNow);
        var (eventService, regService, _) = CreateServices(context, clock);

        var start = DateTimeOffset.UtcNow.AddDays(20);
        var created = await eventService.CreateEventAsync(
            manager.Id,
            UserRole.EventManager,
            new CreateEventRequest(
                "Workshop DevSecOps",
                "Chi tiết workshop bảo mật hệ thống",
                null,
                start,
                start.AddHours(3),
                start.AddDays(-1),
                "Phòng B201",
                null,
                null,
                100,
                50,
                5,
                true,
                manager.FacultyId,
                drlCat.Id,
                SaveAsDraft: true));

        created.Status.Should().Be(EventStatus.Draft);
        created.ManagerUserId.Should().Be(manager.Id);

        var submitted = await eventService.SubmitEventAsync(created.Id, manager.Id, UserRole.EventManager);
        submitted.Status.Should().Be(EventStatus.Pending);

        var rejected = await eventService.RejectEventAsync(created.Id, admin.Id, new RejectEventRequest("Bổ sung kế hoạch an toàn phòng cháy"));
        rejected.Status.Should().Be(EventStatus.Rejected);

        var resubmitted = await eventService.SubmitEventAsync(created.Id, manager.Id, UserRole.EventManager);
        resubmitted.Status.Should().Be(EventStatus.Pending);
        resubmitted.RejectionReason.Should().BeNull();

        var approved = await eventService.ApproveEventAsync(created.Id, admin.Id);
        approved.Event.Status.Should().Be(EventStatus.Approved);

        await regService.RegisterAsync(student.Id, new RegisterEventRequest(created.Id));
        var trackedEv = await context.Events.FindAsync(created.Id);
        trackedEv!.Reminder24hSent = true;
        trackedEv.Reminder1hSent = true;
        await context.SaveChangesAsync();

        var newStart = start.AddDays(2);
        var updated = await eventService.UpdateEventAsync(
            created.Id,
            manager.Id,
            UserRole.EventManager,
            new UpdateEventRequest(
                created.Title,
                created.Description,
                null,
                newStart,
                newStart.AddHours(3),
                newStart.AddDays(-1),
                created.LocationName,
                null,
                null,
                100,
                50,
                8,
                true,
                drlCat.Id));

        updated.Status.Should().Be(EventStatus.Pending);

        var reloadedEv = await context.Events.FindAsync(created.Id);
        reloadedEv!.Reminder24hSent.Should().BeFalse();
        reloadedEv.Reminder1hSent.Should().BeFalse();

        (await context.Notifications.AnyAsync(n =>
            n.UserId == student.Id &&
            n.Type == NotificationType.EventStatusChanged &&
            n.Title.Contains("Cập nhật lịch"))).Should().BeTrue();

        var logs = await context.EventApprovalLogs
            .Where(l => l.EventId == created.Id)
            .OrderBy(l => l.CreatedAt)
            .Select(l => l.Action)
            .ToListAsync();

        logs.Should().Equal(
            EventApprovalAction.CreatedDraft,
            EventApprovalAction.Submitted,
            EventApprovalAction.Rejected,
            EventApprovalAction.Resubmitted,
            EventApprovalAction.Approved,
            EventApprovalAction.Resubmitted);
    }

    [Fact]
    public async Task CancelEvent_ShouldValidateReason_CancelAllRegistrationsWithoutPenalty_AndNotifyStudents()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"CancelEventTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        var manager = await context.Users.SingleAsync(u => u.Email == "chunhiem2@dainam.edu.vn");
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var ev = await context.Events.FirstAsync(e => e.ManagerUserId == manager.Id && e.RegisteredCount == 0);
        ev.MaxCapacity = 1;
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(DateTimeOffset.UtcNow);
        var (eventService, regService, emailService) = CreateServices(context, clock);

        var regConfirmed = await regService.RegisterAsync(students[0].Id, new RegisterEventRequest(ev.Id));
        var regWaitlisted = await regService.RegisterAsync(students[1].Id, new RegisterEventRequest(ev.Id));
        regConfirmed.Status.Should().Be(RegistrationStatus.Confirmed);
        regWaitlisted.Status.Should().Be(RegistrationStatus.Waitlisted);

        await FluentActions.Awaiting(() =>
                eventService.CancelEventAsync(ev.Id, manager.Id, UserRole.EventManager, new CancelEventRequest("Hủy gấp")))
            .Should().ThrowAsync<ValidationException>();

        var cancelled = await eventService.CancelEventAsync(
            ev.Id,
            manager.Id,
            UserRole.EventManager,
            new CancelEventRequest("Hội trường A1 bảo trì hệ thống điện đột xuất nên buộc phải hủy."));

        cancelled.Status.Should().Be(EventStatus.Cancelled);
        cancelled.RegisteredCount.Should().Be(0);

        (await context.Registrations.FindAsync(regConfirmed.Id))!.Status.Should().Be(RegistrationStatus.Cancelled);
        (await context.Registrations.FindAsync(regWaitlisted.Id))!.Status.Should().Be(RegistrationStatus.Cancelled);

        (await context.Users.FindAsync(students[0].Id))!.ReputationScore.Should().Be(100);
        (await context.Users.FindAsync(students[1].Id))!.ReputationScore.Should().Be(100);

        (await context.Notifications.CountAsync(n => n.Type == NotificationType.EventStatusChanged && n.Title.Contains("hủy")))
            .Should().Be(2);
        emailService.SentEmails.Should().HaveCount(2);
        emailService.SentEmails.Should().OnlyContain(e => e.HtmlBody.Contains("bảo trì hệ thống điện"));

        (await context.EventApprovalLogs.AnyAsync(l => l.EventId == ev.Id && l.Action == EventApprovalAction.Cancelled))
            .Should().BeTrue();
    }

    [Fact]
    public async Task SmartWaitlistPromotion_ShouldSkipInactiveLockedAndOverlappingStudents_OnCancelAndCapacityIncrease()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"SmartWaitlistTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var drlCat = await context.DrlCategories.FirstAsync();
        var now = new DateTimeOffset(2026, 10, 1, 8, 0, 0, TimeSpan.Zero);

        User MakeStudent(string code) => new()
        {
            StudentCode = code,
            Email = $"{code.ToLowerInvariant()}@dainam.edu.vn",
            PasswordHash = hasher.Hash("Student@123"),
            FullName = $"Sinh viên {code}",
            Role = UserRole.Student,
            ReputationScore = 100,
            IsActive = true
        };

        var s1Confirmed = MakeStudent("WL001");
        var s2Inactive = MakeStudent("WL002");
        var s3Locked = MakeStudent("WL003");
        var s4Overlapping = MakeStudent("WL004");
        var s5EligibleFirst = MakeStudent("WL005");
        var s6EligibleSecond = MakeStudent("WL006");
        context.Users.AddRange(s1Confirmed, s2Inactive, s3Locked, s4Overlapping, s5EligibleFirst, s6EligibleSecond);

        var eventStart = now.AddDays(3);
        var mainEvent = new Event
        {
            Title = "Hackathon Mùa Thu",
            Description = "Cuộc thi lập trình",
            StartTime = eventStart,
            EndTime = eventStart.AddHours(4),
            RegistrationDeadline = eventStart.AddHours(-4),
            LocationName = "Hội trường lớn",
            MaxCapacity = 1,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "SMART_WAITLIST_MAIN_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var overlappingEvent = new Event
        {
            Title = "Hội thảo Trùng giờ",
            Description = "Trùng khung giờ với Hackathon",
            StartTime = eventStart.AddHours(1),
            EndTime = eventStart.AddHours(3),
            RegistrationDeadline = eventStart.AddHours(-4),
            LocationName = "Phòng C102",
            MaxCapacity = 50,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "SMART_WAITLIST_OVERLAP_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        context.Events.AddRange(mainEvent, overlappingEvent);

        context.Registrations.AddRange(
            new Registration { EventId = mainEvent.Id, StudentId = s1Confirmed.Id, Status = RegistrationStatus.Confirmed, TicketCode = "DNU-S1", RegisteredAt = now.AddMinutes(1) },
            new Registration { EventId = mainEvent.Id, StudentId = s2Inactive.Id, Status = RegistrationStatus.Waitlisted, RegisteredAt = now.AddMinutes(2) },
            new Registration { EventId = mainEvent.Id, StudentId = s3Locked.Id, Status = RegistrationStatus.Waitlisted, RegisteredAt = now.AddMinutes(3) },
            new Registration { EventId = mainEvent.Id, StudentId = s4Overlapping.Id, Status = RegistrationStatus.Waitlisted, RegisteredAt = now.AddMinutes(4) },
            new Registration { EventId = mainEvent.Id, StudentId = s5EligibleFirst.Id, Status = RegistrationStatus.Waitlisted, RegisteredAt = now.AddMinutes(5) },
            new Registration { EventId = mainEvent.Id, StudentId = s6EligibleSecond.Id, Status = RegistrationStatus.Waitlisted, RegisteredAt = now.AddMinutes(6) },
            new Registration { EventId = overlappingEvent.Id, StudentId = s4Overlapping.Id, Status = RegistrationStatus.Confirmed, TicketCode = "DNU-OVL", RegisteredAt = now.AddMinutes(1) }
        );

        s2Inactive.IsActive = false;
        s3Locked.LockedUntil = now.AddDays(10);

        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(now);
        var (eventService, regService, emailService) = CreateServices(context, clock);

        await regService.CancelByEventAsync(s1Confirmed.Id, mainEvent.Id);

        var regsAfterCancel = await context.Registrations
            .Where(r => r.EventId == mainEvent.Id)
            .ToDictionaryAsync(r => r.StudentId);

        regsAfterCancel[s1Confirmed.Id].Status.Should().Be(RegistrationStatus.Cancelled);
        regsAfterCancel[s2Inactive.Id].Status.Should().Be(RegistrationStatus.Waitlisted);
        regsAfterCancel[s3Locked.Id].Status.Should().Be(RegistrationStatus.Waitlisted);
        regsAfterCancel[s4Overlapping.Id].Status.Should().Be(RegistrationStatus.Waitlisted);
        regsAfterCancel[s5EligibleFirst.Id].Status.Should().Be(RegistrationStatus.Confirmed);
        regsAfterCancel[s5EligibleFirst.Id].TicketCode.Should().NotBeNullOrWhiteSpace();
        regsAfterCancel[s6EligibleSecond.Id].Status.Should().Be(RegistrationStatus.Waitlisted);

        (await context.Events.FindAsync(mainEvent.Id))!.RegisteredCount.Should().Be(1);
        emailService.SentEmails.Should().ContainSingle(e => e.ToEmail == s5EligibleFirst.Email);
        (await context.Notifications.AnyAsync(n => n.UserId == s5EligibleFirst.Id && n.Type == NotificationType.WaitlistPromoted)).Should().BeTrue();

        await eventService.UpdateEventAsync(
            mainEvent.Id,
            manager.Id,
            UserRole.EventManager,
            new UpdateEventRequest(
                mainEvent.Title,
                mainEvent.Description,
                null,
                mainEvent.StartTime,
                mainEvent.EndTime,
                mainEvent.RegistrationDeadline,
                mainEvent.LocationName,
                null,
                null,
                mainEvent.CheckInRadiusMeters,
                MaxCapacity: 2,
                mainEvent.DrlPoints,
                mainEvent.RequireCheckOut,
                mainEvent.DrlCategoryId));

        var s6Reg = await context.Registrations.SingleAsync(r => r.EventId == mainEvent.Id && r.StudentId == s6EligibleSecond.Id);
        s6Reg.Status.Should().Be(RegistrationStatus.Confirmed);
        s6Reg.TicketCode.Should().NotBeNullOrWhiteSpace();
        (await context.Events.FindAsync(mainEvent.Id))!.RegisteredCount.Should().Be(2);
        emailService.SentEmails.Should().ContainSingle(e => e.ToEmail == s6EligibleSecond.Email);
    }
}
