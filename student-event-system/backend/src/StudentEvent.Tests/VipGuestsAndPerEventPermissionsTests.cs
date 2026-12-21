using ClosedXML.Excel;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.DTOs.Permissions;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.DTOs.VipGuests;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.CheckIns;
using StudentEvent.Application.Validators.Events;
using StudentEvent.Application.Validators.Permissions;
using StudentEvent.Application.Validators.Registrations;
using StudentEvent.Application.Validators.VipGuests;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Jobs;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class VipGuestsAndPerEventPermissionsTests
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

    private sealed class TestFixture : IAsyncDisposable
    {
        public StudentEventDbContext Context { get; }
        public FakeDateTimeProvider Clock { get; }
        public RecordingRealtimeNotifier Realtime { get; }
        public RecordingEmailService Email { get; }
        public EventPermissionService PermissionService { get; }
        public VipGuestService VipGuestService { get; }
        public EventService EventService { get; }
        public RegistrationService RegistrationService { get; }
        public CheckInService CheckInService { get; }
        public DrlService DrlService { get; }

        public TestFixture(string dbName, DateTimeOffset? initialNow = null)
        {
            var options = new DbContextOptionsBuilder<StudentEventDbContext>()
                .UseInMemoryDatabase($"{dbName}_{Guid.NewGuid()}")
                .Options;

            Context = new StudentEventDbContext(options);
            Clock = new FakeDateTimeProvider(initialNow ?? new DateTimeOffset(2026, 12, 21, 9, 0, 0, TimeSpan.Zero));
            Realtime = new RecordingRealtimeNotifier();
            Email = new RecordingEmailService();

            var eventRepo = new EventRepository(Context);
            var approvalLogRepo = new EventApprovalLogRepository(Context);
            var scannerRepo = new EventScannerAssignmentRepository(Context);
            var staffRepo = new EventStaffAssignmentRepository(Context);
            var vipRepo = new EventVipGuestRepository(Context);
            var regRepo = new RegistrationRepository(Context);
            var checkInRepo = new CheckInRepository(Context);
            var userRepo = new UserRepository(Context);
            var facultyRepo = new FacultyRepository(Context);
            var drlCatRepo = new DrlCategoryRepository(Context);
            var semesterRepo = new SemesterRepository(Context);
            var notifRepo = new NotificationRepository(Context);
            var repRepo = new ReputationLogRepository(Context);
            var drlQueryRepo = new DrlQueryRepository(Context);
            var uow = new UnitOfWork(Context);

            PermissionService = new EventPermissionService(
                eventRepo,
                staffRepo,
                scannerRepo,
                vipRepo,
                regRepo,
                userRepo,
                notifRepo,
                uow,
                Clock,
                new UpdateEventManagerPermissionsRequestValidator(),
                new UpsertEventStaffPermissionRequestValidator(),
                Realtime);

            VipGuestService = new VipGuestService(
                eventRepo,
                vipRepo,
                regRepo,
                userRepo,
                notifRepo,
                PermissionService,
                Email,
                uow,
                Clock,
                new CreateVipGuestRequestValidator(),
                new UpdateVipGuestRequestValidator(),
                new UpdateRegistrationTierRequestValidator(),
                Realtime);

            var waitlistSvc = new WaitlistPromotionService(eventRepo, regRepo, userRepo, notifRepo, Email, Clock, Realtime);

            EventService = new EventService(
                eventRepo,
                approvalLogRepo,
                scannerRepo,
                regRepo,
                userRepo,
                facultyRepo,
                drlCatRepo,
                semesterRepo,
                notifRepo,
                waitlistSvc,
                Email,
                uow,
                Clock,
                new CreateEventRequestValidator(),
                new UpdateEventRequestValidator(),
                new RejectEventRequestValidator(),
                new CancelEventRequestValidator(),
                new AssignEventManagerRequestValidator(),
                new AssignEventScannersRequestValidator(),
                new FacultyFollowerRepository(Context),
                Realtime,
                PermissionService,
                vipRepo);

            RegistrationService = new RegistrationService(
                eventRepo,
                regRepo,
                userRepo,
                notifRepo,
                waitlistSvc,
                uow,
                Clock,
                new RegisterEventRequestValidator(),
                Realtime,
                PermissionService,
                vipRepo);

            CheckInService = new CheckInService(
                eventRepo,
                scannerRepo,
                regRepo,
                checkInRepo,
                userRepo,
                notifRepo,
                repRepo,
                uow,
                new QrSecurityService(),
                Clock,
                new ScanDynamicQrRequestValidator(),
                new ScanTicketRequestValidator(),
                new ConfirmScanRequestValidator(),
                Realtime,
                new SuspiciousCheckInLogRepository(Context),
                PermissionService,
                vipRepo);

            DrlService = new DrlService(
                drlQueryRepo,
                eventRepo,
                userRepo,
                new ClosedXmlExcelExportService(),
                PermissionService,
                vipRepo);
        }

        public async Task SeedAsync() =>
            await DbInitializer.SeedAsync(Context, new BcryptPasswordHasher());

        public ValueTask DisposeAsync() => Context.DisposeAsync();
    }

    [Fact]
    public async Task PerEventScopedPermissions_ShouldIsolateBetweenEvents_AndBlockPrivilegeEscalation()
    {
        await using var fx = new TestFixture(nameof(PerEventScopedPermissions_ShouldIsolateBetweenEvents_AndBlockPrivilegeEscalation));
        await fx.SeedAsync();

        var admin = await fx.Context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager1 = await fx.Context.Users.SingleAsync(u => u.StudentCode == "CHUNHIEM");
        var manager2 = await fx.Context.Users.SingleAsync(u => u.StudentCode == "CHUNHIEM2");
        var helperStudent = await fx.Context.Users.SingleAsync(u => u.StudentCode == "1671020002");
        var faculty = await fx.Context.Faculties.FirstAsync();
        var drlCat = await fx.Context.DrlCategories.FirstAsync();

        var now = fx.Clock.UtcNow;
        var event1 = new Event
        {
            Title = "Sự kiện 1 - Cô lập Quyền",
            Description = "Mô tả sự kiện 1",
            StartTime = now.AddMinutes(20),
            EndTime = now.AddHours(3),
            RegistrationDeadline = now.AddMinutes(10),
            LocationName = "Hội trường GD1",
            MaxCapacity = 50,
            VipCapacity = 5,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            HmacSecretKey = "EVENT1_SECRET_KEY_FOR_PERMISSIONS_TEST_123456",
            FacultyId = faculty.Id,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = admin.Id,
            ManagerUserId = manager1.Id,
            ManagerPermissions = EventPermission.AllManagerDefault
        };
        var event2 = new Event
        {
            Title = "Sự kiện 2 - Chủ nhiệm khác",
            Description = "Mô tả sự kiện 2",
            StartTime = now.AddMinutes(20),
            EndTime = now.AddHours(3),
            RegistrationDeadline = now.AddMinutes(10),
            LocationName = "Hội trường GD2",
            MaxCapacity = 50,
            VipCapacity = 5,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            HmacSecretKey = "EVENT2_SECRET_KEY_FOR_PERMISSIONS_TEST_123456",
            FacultyId = faculty.Id,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = admin.Id,
            ManagerUserId = manager2.Id,
            ManagerPermissions = EventPermission.AllManagerDefault
        };
        fx.Context.Events.AddRange(event1, event2);
        await fx.Context.SaveChangesAsync();

        // 1. Manager 1 grants helperStudent (base role Student!) ONLY ManageVip + OperateScanner on Event 1
        var staffGrant = await fx.PermissionService.UpsertStaffPermissionAsync(
            event1.Id,
            manager1.Id,
            UserRole.EventManager,
            new UpsertEventStaffPermissionRequest(
                helperStudent.Id,
                "Lễ tân VIP & Soát vé",
                new[] { nameof(EventPermission.ManageVip), nameof(EventPermission.OperateScanner) }));

        staffGrant.Permissions.Should().BeEquivalentTo(new[] { "ManageVip", "OperateScanner" });

        // 2. helperStudent CAN create VIP guest and inspect/confirm VIP check-in on Event 1
        var createdVip = await fx.VipGuestService.CreateVipGuestAsync(
            event1.Id,
            helperStudent.Id,
            UserRole.Student,
            new CreateVipGuestRequest("TS. Hoàng Văn Minh", "Viện trưởng Viện AI", "minh@dnu.edu.vn", "0909000111", "VIP-01", "Đón tại cửa A"));
        createdVip.TicketCode.Should().StartWith("DNU-VIP-");

        var inspectE1 = await fx.CheckInService.InspectTicketAsync(
            helperStudent.Id,
            UserRole.Student,
            event1.Id,
            createdVip.TicketCode);
        inspectE1.CanConfirmCheckIn.Should().BeTrue();
        inspectE1.TicketTier.Should().Be(TicketTier.Vip);
        inspectE1.IsExternalVipGuest.Should().BeTrue();

        // 3. helperStudent is BLOCKED (403) on Event 2 for BOTH ManageVip and OperateScanner, and blocked from ProjectLiveQr on Event 1
        await FluentActions.Awaiting(() => fx.VipGuestService.CreateVipGuestAsync(
                event2.Id,
                helperStudent.Id,
                UserRole.Student,
                new CreateVipGuestRequest("Khách E2", "Đơn vị E2", null, null, "VIP-01", null)))
            .Should().ThrowAsync<ForbiddenException>();

        await FluentActions.Awaiting(() => fx.CheckInService.InspectTicketAsync(
                helperStudent.Id,
                UserRole.Student,
                event2.Id,
                createdVip.TicketCode))
            .Should().ThrowAsync<ForbiddenException>();

        await FluentActions.Awaiting(() => fx.CheckInService.GetDynamicQrAsync(
                event1.Id,
                helperStudent.Id,
                UserRole.Student,
                DynamicQrCheckType.CheckIn))
            .Should().ThrowAsync<ForbiddenException>();

        // 4. Admin disables EditEvent & ManageVip on Event 1 for Manager 1 (keeping ManagePermissions enabled)
        var updatedOverview = await fx.PermissionService.UpdateManagerPermissionsAsync(
            event1.Id,
            admin.Id,
            new UpdateEventManagerPermissionsRequest(
                manager1.Id,
                new[] { nameof(EventPermission.ManagePermissions), nameof(EventPermission.OperateScanner) }));

        updatedOverview.Manager.Permissions.Should().NotContain(nameof(EventPermission.ManageVip));
        updatedOverview.Manager.Permissions.Should().NotContain(nameof(EventPermission.EditEvent));

        // 5. Manager 1 is now BLOCKED from creating VIP guests or editing Event 1
        await FluentActions.Awaiting(() => fx.VipGuestService.CreateVipGuestAsync(
                event1.Id,
                manager1.Id,
                UserRole.EventManager,
                new CreateVipGuestRequest("Khách bị chặn", "Đơn vị", null, null, "VIP-02", null)))
            .Should().ThrowAsync<ForbiddenException>();

        await FluentActions.Awaiting(() => fx.EventService.UpdateEventAsync(
                event1.Id,
                manager1.Id,
                UserRole.EventManager,
                new UpdateEventRequest(
                    event1.Title,
                    event1.Description,
                    null,
                    event1.StartTime,
                    event1.EndTime,
                    event1.RegistrationDeadline,
                    event1.LocationName,
                    null,
                    null,
                    150,
                    60,
                    5,
                    false,
                    drlCat.Id,
                    VipCapacity: 5)))
            .Should().ThrowAsync<ForbiddenException>();

        // 6. Anti-Privilege Escalation: Manager 1 CANNOT grant ManageVip to another user on Event 1!
        var scanner2 = await fx.Context.Users.SingleAsync(u => u.StudentCode == "SOATVE2");
        await FluentActions.Awaiting(() => fx.PermissionService.UpsertStaffPermissionAsync(
                event1.Id,
                manager1.Id,
                UserRole.EventManager,
                new UpsertEventStaffPermissionRequest(
                    scanner2.Id,
                    "Lễ tân VIP lách luật",
                    new[] { nameof(EventPermission.ManageVip) })))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "PRIVILEGE_ESCALATION_BLOCKED");

        // 7. Meanwhile Manager 2 on Event 2 STILL has full permissions unaffected!
        var vipOnEvent2 = await fx.VipGuestService.CreateVipGuestAsync(
            event2.Id,
            manager2.Id,
            UserRole.EventManager,
            new CreateVipGuestRequest("Khách E2 Hợp Lệ", "Đối tác E2", null, null, "VIP-E2", null));
        vipOnEvent2.EventId.Should().Be(event2.Id);
    }

    [Fact]
    public async Task VipCapacityIsolation_StudentVipUpgrade_PublicPass_GateAlert_Excel_AndNoShowImmunity()
    {
        await using var fx = new TestFixture(
            nameof(VipCapacityIsolation_StudentVipUpgrade_PublicPass_GateAlert_Excel_AndNoShowImmunity),
            new DateTimeOffset(2027, 2, 10, 9, 0, 0, TimeSpan.Zero));
        await fx.SeedAsync();

        var admin = await fx.Context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var manager = await fx.Context.Users.SingleAsync(u => u.StudentCode == "CHUNHIEM");
        var scanner = await fx.Context.Users.SingleAsync(u => u.StudentCode == "SOATVE");
        var student1 = await fx.Context.Users.SingleAsync(u => u.StudentCode == "SINHVIEN");
        var student2 = await fx.Context.Users.SingleAsync(u => u.StudentCode == "1671020002");
        var faculty = await fx.Context.Faculties.FirstAsync();
        var drlCat = await fx.Context.DrlCategories.FirstAsync();

        var now = fx.Clock.UtcNow;
        // MaxCapacity = 1 (Standard student pool), VipCapacity = 2 (separate VIP pool)
        var ev = new Event
        {
            Title = "Diễn đàn Doanh nghiệp DNU 2026",
            Description = "Hội nghị có khu Đại biểu VIP riêng",
            StartTime = now.AddMinutes(15),
            EndTime = now.AddHours(2),
            RegistrationDeadline = now.AddMinutes(10),
            LocationName = "Hội trường Lớn GD1",
            Latitude = 20.94745,
            Longitude = 105.75895,
            CheckInRadiusMeters = 150,
            MaxCapacity = 1,
            RegisteredCount = 0,
            VipCapacity = 2,
            DrlPoints = 6,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "VIP_FORUM_SECRET_KEY_1234567890ABCDEF",
            FacultyId = faculty.Id,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = admin.Id,
            ManagerUserId = manager.Id
        };
        fx.Context.Events.Add(ev);
        fx.Context.EventScannerAssignments.Add(new EventScannerAssignment
        {
            EventId = ev.Id,
            ScannerUserId = scanner.Id,
            AssignedByUserId = manager.Id,
            CreatedAt = now
        });
        await fx.Context.SaveChangesAsync();

        // 1. Add 1 External VIP -> DOES NOT touch ev.RegisteredCount (still 0/1)
        var vip1 = await fx.VipGuestService.CreateVipGuestAsync(
            ev.Id,
            manager.Id,
            UserRole.EventManager,
            new CreateVipGuestRequest(
                "GS.TS. Lê Minh Trí",
                "Chủ tịch Hiệp hội Phần mềm",
                "tri.lm@vinasa.org.vn",
                "0911222333",
                "VIP-A01",
                "Đón tại sảnh VIP"));

        vip1.TicketCode.Should().MatchRegex("^DNU-VIP-\\d{6}-[A-Z0-9]{6}$");
        (await fx.Context.Events.FindAsync(ev.Id))!.RegisteredCount.Should().Be(0);

        // 2. Student 1 registers (takes the 1 Standard seat) -> Student 2 goes to Waitlist
        var reg1 = await fx.RegistrationService.RegisterAsync(student1.Id, new RegisterEventRequest(ev.Id));
        var reg2 = await fx.RegistrationService.RegisterAsync(student2.Id, new RegisterEventRequest(ev.Id));
        reg1.Status.Should().Be(RegistrationStatus.Confirmed);
        reg1.Tier.Should().Be(TicketTier.Standard);
        reg2.Status.Should().Be(RegistrationStatus.Waitlisted);

        // 3. Manager upgrades Student 1 to VIP (seat 2/2 of VipCapacity) -> student gets notification
        var upgraded = await fx.VipGuestService.UpdateRegistrationTierAsync(
            reg1.Id,
            manager.Id,
            UserRole.EventManager,
            new UpdateRegistrationTierRequest(TicketTier.Vip, "VIP-SV01"));
        upgraded.Tier.Should().Be(TicketTier.Vip);
        upgraded.SeatLabel.Should().Be("VIP-SV01");
        fx.Realtime.UserNotifications.Should().Contain(n => n.UserId == student1.Id && n.Payload.Title.Contains("VIP"));

        // 4. VIP pool is now full (1 external + 1 upgraded student = 2/2) -> adding another external VIP fails with VIP_CAPACITY_FULL
        await FluentActions.Awaiting(() => fx.VipGuestService.CreateVipGuestAsync(
                ev.Id,
                manager.Id,
                UserRole.EventManager,
                new CreateVipGuestRequest("Khách thứ 3", "Doanh nghiệp C", null, null, "VIP-A03", null)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "VIP_CAPACITY_FULL");

        // 5. Public VIP Ticket Pass returns full guest + event info anonymously
        var publicPass = await fx.VipGuestService.GetPublicVipTicketAsync(vip1.TicketCode);
        publicPass.FullName.Should().Be("GS.TS. Lê Minh Trí");
        publicPass.TitleOrOrganization.Should().Be("Chủ tịch Hiệp hội Phần mềm");
        publicPass.SeatLabel.Should().Be("VIP-A01");
        publicPass.EventTitle.Should().Be(ev.Title);

        // 6. TicketScanner inspects and confirms Check-in for External VIP & Upgraded VIP Student -> fires Manager VIP Reception Alert!
        var confirmVip = await fx.CheckInService.ConfirmScanAsync(
            scanner.Id,
            UserRole.TicketScanner,
            new ConfirmScanRequest(ev.Id, vip1.TicketCode, DynamicQrCheckType.CheckIn));
        confirmVip.TicketTier.Should().Be(TicketTier.Vip);
        confirmVip.IsExternalVipGuest.Should().BeTrue();
        confirmVip.SeatLabel.Should().Be("VIP-A01");

        fx.Realtime.UserNotifications.Should().Contain(n =>
            n.UserId == manager.Id &&
            n.Payload.Content.Contains("Đón tiếp VIP") &&
            n.Payload.Content.Contains("GS.TS. Lê Minh Trí"));

        var confirmStudentVip = await fx.CheckInService.ConfirmScanAsync(
            scanner.Id,
            UserRole.TicketScanner,
            new ConfirmScanRequest(ev.Id, reg1.TicketCode!, DynamicQrCheckType.CheckIn));
        confirmStudentVip.TicketTier.Should().Be(TicketTier.Vip);
        confirmStudentVip.IsExternalVipGuest.Should().BeFalse();
        confirmStudentVip.SeatLabel.Should().Be("VIP-SV01");

        // 7. Excel Export contains Student Tier/Seat columns AND Sheet 2 "Đại biểu & Khách VIP"
        var (excelBytes, _) = await fx.DrlService.ExportEventDrlExcelAsync(ev.Id, manager.Id, UserRole.EventManager);
        using var wb = new XLWorkbook(new MemoryStream(excelBytes));
        wb.Worksheets.Count.Should().Be(2);
        wb.Worksheet(1).Row(1).CellsUsed().Select(c => c.GetString()).Should().Contain(new[] { "Hạng vé", "Số ghế" });
        wb.Worksheet(1).Cell(2, 8).GetString().Should().Be("VIP");
        wb.Worksheet(1).Cell(2, 9).GetString().Should().Be("VIP-SV01");
        wb.Worksheet(2).Name.Should().Be("Đại biểu & Khách VIP");
        wb.Worksheet(2).Cell(2, 3).GetString().Should().Be("GS.TS. Lê Minh Trí");

        // 8. Create an un-checked-in VIP guest, advance clock past event end + 60m, run NoShowPenaltyJob -> VIP guest is NEVER penalized or marked NoShow!
        var vipNoShowTest = new EventVipGuest
        {
            EventId = ev.Id,
            FullName = "Đại biểu Bận Đột Xuất",
            TitleOrOrganization = "Đối tác B",
            SeatLabel = "VIP-A99",
            TicketCode = "DNU-VIP-261221-ABSENT",
            Status = VipGuestStatus.Invited,
            CreatedByUserId = manager.Id,
            CreatedAt = now
        };
        fx.Context.EventVipGuests.Add(vipNoShowTest);
        await fx.Context.SaveChangesAsync();

        fx.Clock.UtcNow = ev.EndTime.AddMinutes(90);
        var noShowJob = new NoShowPenaltyJob(fx.Context, fx.Clock, NullLogger<NoShowPenaltyJob>.Instance);
        await noShowJob.ProcessEndedEventsAsync();

        var vipAfterJob = await fx.Context.EventVipGuests.FindAsync(vipNoShowTest.Id);
        vipAfterJob!.Status.Should().Be(VipGuestStatus.Invited);
        (await fx.Context.ReputationLogs.CountAsync(r => r.EventId == ev.Id && r.ReasonType == ReputationReasonType.NoShowPenalty)).Should().Be(0);
    }
}
