using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.CheckIns;
using StudentEvent.Application.Validators.Events;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class Phase11Tests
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
    public async Task FollowUnfollow_ShouldBeIdempotent_AndFacultyProfile_ShouldAggregateAccurateStats()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase11FacultyProfile_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var testFaculty = new Faculty
        {
            Code = "TT-P11",
            Name = "Khoa Truyền thông Đa phương tiện",
            Description = "Khoa chuyên về truyền thông và tổ chức sự kiện.",
            ContactEmail = "truyenthong@dainam.edu.vn",
            IsActive = true
        };
        context.Faculties.Add(testFaculty);
        await context.SaveChangesAsync();

        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];
        var drlCat = await context.DrlCategories.FirstAsync();

        var now = new DateTimeOffset(2026, 12, 1, 9, 0, 0, TimeSpan.Zero);

        var upcomingEvent = new Event
        {
            Title = "Chiến dịch Xuân Tình Nguyện",
            Description = "Mô tả",
            StartTime = now.AddDays(10),
            EndTime = now.AddDays(10).AddHours(3),
            RegistrationDeadline = now.AddDays(9),
            LocationName = "Sân trường DNU",
            MaxCapacity = 200,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            HmacSecretKey = "P11_UPCOMING_SECRET_KEY_1234567890",
            FacultyId = testFaculty.Id,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var completedEvent = new Event
        {
            Title = "Ngày hội Hiến máu Nhân đạo",
            Description = "Mô tả",
            StartTime = now.AddDays(-15),
            EndTime = now.AddDays(-15).AddHours(4),
            RegistrationDeadline = now.AddDays(-16),
            LocationName = "Nhà thi đấu",
            MaxCapacity = 150,
            RegisteredCount = 2,
            DrlPoints = 8,
            Status = EventStatus.Completed,
            HmacSecretKey = "P11_COMPLETED_SECRET_KEY_1234567890",
            FacultyId = testFaculty.Id,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var draftEvent = new Event
        {
            Title = "Bản nháp nội bộ (không tính)",
            Description = "Mô tả",
            StartTime = now.AddDays(20),
            EndTime = now.AddDays(20).AddHours(2),
            RegistrationDeadline = now.AddDays(19),
            LocationName = "Phòng họp",
            MaxCapacity = 20,
            DrlPoints = 3,
            Status = EventStatus.Draft,
            HmacSecretKey = "P11_DRAFT_SECRET_KEY_1234567890",
            FacultyId = testFaculty.Id,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        context.Events.AddRange(upcomingEvent, completedEvent, draftEvent);

        var reg1 = new Registration { EventId = completedEvent.Id, StudentId = student1.Id, Status = RegistrationStatus.Attended, TicketCode = "T-FAC-1" };
        var reg2 = new Registration { EventId = completedEvent.Id, StudentId = student2.Id, Status = RegistrationStatus.Attended, TicketCode = "T-FAC-2" };
        context.Registrations.AddRange(reg1, reg2);

        context.Feedbacks.AddRange(
            new Feedback { RegistrationId = reg1.Id, Rating = 5, Comment = "Rất ý nghĩa" },
            new Feedback { RegistrationId = reg2.Id, Rating = 4, Comment = "Tốt" }
        );
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(now);
        var catalogService = new CatalogService(
            new Repository<DrlCategory>(context),
            new FacultyRepository(context),
            new FacultyFollowerRepository(context),
            new SemesterRepository(context),
            new NotificationRepository(context),
            new UnitOfWork(context),
            clock);

        var f1 = await catalogService.FollowFacultyAsync(testFaculty.Id, student1.Id);
        f1.IsFollowed.Should().BeTrue();
        f1.FollowerCount.Should().Be(1);

        var f1Again = await catalogService.FollowFacultyAsync(testFaculty.Id, student1.Id);
        f1Again.IsFollowed.Should().BeTrue();
        f1Again.FollowerCount.Should().Be(1);
        (await context.FacultyFollowers.CountAsync(f => f.FacultyId == testFaculty.Id && f.StudentId == student1.Id)).Should().Be(1);

        await catalogService.FollowFacultyAsync(testFaculty.Id, student2.Id);

        var profile = await catalogService.GetFacultyProfileAsync(testFaculty.Id, student1.Id);
        profile.TotalOrganizedEvents.Should().Be(2);
        profile.TotalAttendedStudents.Should().Be(2);
        profile.TotalFeedbacks.Should().Be(2);
        profile.AverageRating.Should().Be(4.5);
        profile.FollowerCount.Should().Be(2);
        profile.IsFollowedByMe.Should().BeTrue();
        profile.UpcomingEvents.Should().ContainSingle(e => e.Id == upcomingEvent.Id);
        profile.CompletedEvents.Should().ContainSingle(e => e.Id == completedEvent.Id);

        var unfollow = await catalogService.UnfollowFacultyAsync(testFaculty.Id, student1.Id);
        unfollow.IsFollowed.Should().BeFalse();
        unfollow.FollowerCount.Should().Be(1);
    }

    [Fact]
    public async Task ApproveEvent_ShouldNotifyAllFacultyFollowers_AndCheckIn_ShouldBroadcastAttendanceRealtime()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase11RealtimeAndFollowers_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];
        var facultyId = manager.FacultyId!.Value;
        var drlCat = await context.DrlCategories.FirstAsync();

        context.FacultyFollowers.AddRange(
            new FacultyFollower { FacultyId = facultyId, StudentId = student1.Id },
            new FacultyFollower { FacultyId = facultyId, StudentId = student2.Id }
        );

        var now = new DateTimeOffset(2026, 12, 5, 10, 0, 0, TimeSpan.Zero);
        var pendingEv = new Event
        {
            Title = "Workshop Realtime SignalR & Clean Architecture",
            Description = "Mô tả",
            StartTime = now.AddMinutes(-10),
            EndTime = now.AddHours(2),
            RegistrationDeadline = now.AddHours(-1),
            LocationName = "Hội trường A",
            MaxCapacity = 100,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Pending,
            RequireCheckOut = false,
            HmacSecretKey = "P11_RT_SECRET_KEY_1234567890",
            FacultyId = facultyId,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        context.Events.Add(pendingEv);

        var reg = new Registration
        {
            EventId = pendingEv.Id,
            StudentId = student1.Id,
            Status = RegistrationStatus.Confirmed,
            TicketCode = "DNU-P11-RT01"
        };
        context.Registrations.Add(reg);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(now);
        var realtime = new RecordingRealtimeNotifier();
        var eventRepo = new EventRepository(context);
        var scannerRepo = new EventScannerAssignmentRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
        var followerRepo = new FacultyFollowerRepository(context);
        var emailService = new RecordingEmailService();
        var waitlistService = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, emailService, clock, realtime);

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
            waitlistService,
            emailService,
            new UnitOfWork(context),
            clock,
            new CreateEventRequestValidator(),
            new UpdateEventRequestValidator(),
            new RejectEventRequestValidator(),
            new CancelEventRequestValidator(),
            new AssignEventManagerRequestValidator(),
            new AssignEventScannersRequestValidator(),
            followerRepo,
            realtime);

        await eventService.ApproveEventAsync(pendingEv.Id, admin.Id);

        var followerNotifs = await context.Notifications
            .Where(n => (n.UserId == student1.Id || n.UserId == student2.Id) && n.Content.Contains(pendingEv.Title))
            .ToListAsync();
        followerNotifs.Should().HaveCount(2);

        realtime.UserNotifications.Select(x => x.UserId)
            .Should().Contain(new[] { manager.Id, student1.Id, student2.Id });

        var qrService = new QrSecurityService();
        var checkInService = new CheckInService(
            eventRepo,
            scannerRepo,
            regRepo,
            new CheckInRepository(context),
            userRepo,
            notifRepo,
            new ReputationLogRepository(context),
            new UnitOfWork(context),
            qrService,
            clock,
            new ScanDynamicQrRequestValidator(),
            new ScanTicketRequestValidator(),
            new ConfirmScanRequestValidator(),
            realtime);

        var token = qrService.GenerateDynamicQrToken(pendingEv.Id, pendingEv.HmacSecretKey, DynamicQrCheckType.CheckIn, now).Token;
        await checkInService.ScanDynamicQrAsync(student1.Id, new ScanDynamicQrRequest(token, null, null));

        realtime.AttendanceBroadcasts.Should().ContainSingle(b => b.EventId == pendingEv.Id);
        var broadcast = realtime.AttendanceBroadcasts.Single().Payload;
        broadcast.CheckedInCount.Should().Be(1);
        broadcast.CompletedCount.Should().Be(1);
        broadcast.TotalEligible.Should().Be(1);
        broadcast.StudentFullName.Should().Be(student1.FullName);
        broadcast.StudentCode.Should().Be(student1.StudentCode);
        broadcast.CheckType.Should().Be("CheckIn");

        typeof(IRealtimeNotifier).Assembly.GetReferencedAssemblies()
            .Select(a => a.Name)
            .Should().NotContain(name => name != null && name.Contains("SignalR", StringComparison.OrdinalIgnoreCase));
    }
}
