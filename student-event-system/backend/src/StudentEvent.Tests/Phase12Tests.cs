using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.CheckIns;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class Phase12Tests
{
    [Fact]
    public async Task AntiBuddyCheckIn_ShouldBlockSharedDeviceOnSameEvent_AllowSelfCheckOutAndOtherEvent_AndPersistSuspiciousLogs()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase12AntiBuddy_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var managerA = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var managerB = await context.Users.SingleAsync(u => u.Email == "chunhiem2@dainam.edu.vn");
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var studentA = students[0];
        var studentB = students[1];
        var drlCat = await context.DrlCategories.FirstAsync();

        var startTime = new DateTimeOffset(2026, 12, 10, 8, 0, 0, TimeSpan.Zero);
        var endTime = startTime.AddHours(2);

        var event1 = new Event
        {
            Title = "Hội thảo Bảo mật Anti-Buddy",
            Description = "Mô tả",
            StartTime = startTime,
            EndTime = endTime,
            RegistrationDeadline = startTime.AddHours(-1),
            LocationName = "Hội trường A",
            Latitude = 20.94711,
            Longitude = 105.75925,
            CheckInRadiusMeters = 100,
            MaxCapacity = 100,
            RegisteredCount = 2,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = true,
            HmacSecretKey = "P12_EV1_SECRET_KEY_1234567890",
            FacultyId = managerA.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = managerA.Id,
            ManagerUserId = managerA.Id
        };

        var event2 = new Event
        {
            Title = "Sự kiện Khác Cùng Ngày",
            Description = "Mô tả",
            StartTime = startTime.AddHours(3),
            EndTime = startTime.AddHours(5),
            RegistrationDeadline = startTime.AddHours(2),
            LocationName = "Hội trường B",
            Latitude = 20.94711,
            Longitude = 105.75925,
            CheckInRadiusMeters = 100,
            MaxCapacity = 100,
            RegisteredCount = 1,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "P12_EV2_SECRET_KEY_1234567890",
            FacultyId = managerA.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = managerA.Id,
            ManagerUserId = managerA.Id
        };
        context.Events.AddRange(event1, event2);

        var regA1 = new Registration { EventId = event1.Id, StudentId = studentA.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-P12-A1" };
        var regB1 = new Registration { EventId = event1.Id, StudentId = studentB.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-P12-B1" };
        var regB2 = new Registration { EventId = event2.Id, StudentId = studentB.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-P12-B2" };
        context.Registrations.AddRange(regA1, regB1, regB2);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(startTime.AddMinutes(5));
        var qrService = new QrSecurityService();
        var suspiciousRepo = new SuspiciousCheckInLogRepository(context);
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
            new ConfirmScanRequestValidator(),
            realtimeNotifier: null,
            suspiciousLogRepository: suspiciousRepo);

        const string deviceX = "sha256_device_x_fingerprint_abcdef1234567890";
        var ev1InToken = qrService.GenerateDynamicQrToken(event1.Id, event1.HmacSecretKey, DynamicQrCheckType.CheckIn, clock.UtcNow).Token;

        var resA = await checkInService.ScanDynamicQrAsync(
            studentA.Id,
            new ScanDynamicQrRequest(ev1InToken, 20.94711, 105.75925, deviceX, GpsAccuracyMeters: 18));
        resA.ActionPerformed.Should().Be(DynamicQrCheckType.CheckIn);

        var storedCheckInA = await context.CheckIns.SingleAsync(c => c.RegistrationId == regA1.Id);
        storedCheckInA.EventId.Should().Be(event1.Id);
        storedCheckInA.DeviceFingerprintHash.Should().Be(deviceX);
        storedCheckInA.GpsAccuracyMeters.Should().Be(18);

        await FluentActions.Awaiting(() => checkInService.ScanDynamicQrAsync(
                studentB.Id,
                new ScanDynamicQrRequest(ev1InToken, 20.94711, 105.75925, deviceX, GpsAccuracyMeters: 20)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "DEVICE_ALREADY_USED_FOR_EVENT");

        await FluentActions.Awaiting(() => checkInService.ScanDynamicQrAsync(
                studentB.Id,
                new ScanDynamicQrRequest(ev1InToken, 20.94711, 105.75925, "device_y_hash", GpsAccuracyMeters: 420)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "GPS_ACCURACY_TOO_LOW");

        await FluentActions.Awaiting(() => checkInService.ScanDynamicQrAsync(
                studentB.Id,
                new ScanDynamicQrRequest(ev1InToken, 20.95350, 105.76400, "device_y_hash", GpsAccuracyMeters: 15)))
            .Should().ThrowAsync<ForbiddenException>()
            .Where(ex => ex.ErrorCode == "OUT_OF_GPS_RADIUS");

        clock.UtcNow = startTime.AddMinutes(70);
        var ev1OutToken = qrService.GenerateDynamicQrToken(event1.Id, event1.HmacSecretKey, DynamicQrCheckType.CheckOut, clock.UtcNow).Token;
        var outA = await checkInService.ScanDynamicQrAsync(
            studentA.Id,
            new ScanDynamicQrRequest(ev1OutToken, 20.94711, 105.75925, deviceX, GpsAccuracyMeters: 12));
        outA.RegistrationStatus.Should().Be(RegistrationStatus.Attended);

        var deskB = await checkInService.ScanTicketOrManualAsync(
            managerA.Id,
            UserRole.EventManager,
            new ScanTicketRequest(event1.Id, regB1.TicketCode, null, DynamicQrCheckType.CheckIn));
        deskB.ActionPerformed.Should().Be(DynamicQrCheckType.CheckIn);

        clock.UtcNow = event2.StartTime.AddMinutes(5);
        var ev2InToken = qrService.GenerateDynamicQrToken(event2.Id, event2.HmacSecretKey, DynamicQrCheckType.CheckIn, clock.UtcNow).Token;
        var resB2 = await checkInService.ScanDynamicQrAsync(
            studentB.Id,
            new ScanDynamicQrRequest(ev2InToken, 20.94711, 105.75925, deviceX, GpsAccuracyMeters: 14));
        resB2.RegistrationStatus.Should().Be(RegistrationStatus.Attended);

        var logs = await checkInService.GetSuspiciousCheckInsAsync(event1.Id, managerA.Id, UserRole.EventManager);
        logs.Should().HaveCount(3);
        logs.Select(l => l.AttemptType).Should().BeEquivalentTo(new[]
        {
            SuspiciousCheckInAttemptType.DeviceSharedAttempt,
            SuspiciousCheckInAttemptType.LowGpsAccuracy,
            SuspiciousCheckInAttemptType.OutOfGpsRadius
        });

        await FluentActions.Awaiting(() =>
                checkInService.GetSuspiciousCheckInsAsync(event1.Id, managerB.Id, UserRole.EventManager))
            .Should().ThrowAsync<ForbiddenException>();
    }

    [Fact]
    public async Task EventRecommendationService_ShouldPrioritizeDrlGapAndFacultyFollows_AndExcludeTimeConflicts()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase12Recommender_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var currentSem = await context.Semesters.SingleAsync(s => s.IsCurrent);

        var tc1 = await context.DrlCategories.SingleAsync(c => c.Code == "TC1");
        var tc2 = await context.DrlCategories.SingleAsync(c => c.Code == "TC2");
        var tc3 = await context.DrlCategories.SingleAsync(c => c.Code == "TC3");

        var sameFacultyId = student.FacultyId!.Value;
        var otherFaculty = await context.Faculties.FirstAsync(f => f.Id != sameFacultyId);

        foreach (var e in await context.Events.ToListAsync())
        {
            e.Status = EventStatus.Completed;
        }
        context.Registrations.RemoveRange(context.Registrations);

        context.FacultyFollowers.Add(new FacultyFollower
        {
            FacultyId = sameFacultyId,
            StudentId = student.Id
        });

        var now = new DateTimeOffset(2026, 12, 12, 9, 0, 0, TimeSpan.Zero);

        Event MakeEvent(
            string title,
            Guid drlCatId,
            int drlPoints,
            Guid facultyId,
            DateTimeOffset start,
            DateTimeOffset end,
            DateTimeOffset deadline,
            EventStatus status = EventStatus.Approved,
            int maxCap = 100,
            int registered = 10) => new()
        {
            Title = title,
            Description = "Mô tả",
            StartTime = start,
            EndTime = end,
            RegistrationDeadline = deadline,
            LocationName = "Hội trường",
            MaxCapacity = maxCap,
            RegisteredCount = registered,
            DrlPoints = drlPoints,
            Status = status,
            HmacSecretKey = $"REC_SECRET_{Guid.NewGuid():N}",
            FacultyId = facultyId,
            DrlCategoryId = drlCatId,
            SemesterId = currentSem.Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var pastTc1 = MakeEvent("Past TC1", tc1.Id, 20, otherFaculty.Id, now.AddDays(-10), now.AddDays(-10).AddHours(2), now.AddDays(-11), EventStatus.Completed);
        var pastTc3 = MakeEvent("Past TC3", tc3.Id, 15, otherFaculty.Id, now.AddDays(-8), now.AddDays(-8).AddHours(2), now.AddDays(-9), EventStatus.Completed);
        var confirmedBusy = MakeEvent("Busy Confirmed Event", tc1.Id, 5, otherFaculty.Id, now.AddDays(4).AddHours(5), now.AddDays(4).AddHours(7), now.AddDays(3));

        var candTop = MakeEvent("Sự kiện Bù TC2 + Khoa Theo dõi", tc2.Id, 10, sameFacultyId, now.AddDays(6), now.AddDays(6).AddHours(2), now.AddDays(5));
        var candSecond = MakeEvent("Sự kiện Bù TC3 Sắp Đóng", tc3.Id, 8, otherFaculty.Id, now.AddDays(3), now.AddDays(3).AddHours(2), now.AddHours(48));
        var candMaxed = MakeEvent("Sự kiện TC1 Đã Đạt Trần", tc1.Id, 10, otherFaculty.Id, now.AddDays(7), now.AddDays(7).AddHours(2), now.AddDays(6));
        var candConflict = MakeEvent("Sự kiện Trùng Giờ Bị Loại", tc2.Id, 15, sameFacultyId, now.AddDays(4).AddHours(6), now.AddDays(4).AddHours(8), now.AddDays(3));

        context.Events.AddRange(pastTc1, pastTc3, confirmedBusy, candTop, candSecond, candMaxed, candConflict);
        context.Registrations.AddRange(
            new Registration { EventId = pastTc1.Id, StudentId = student.Id, Status = RegistrationStatus.Attended, TicketCode = "T-REC-1" },
            new Registration { EventId = pastTc3.Id, StudentId = student.Id, Status = RegistrationStatus.Attended, TicketCode = "T-REC-2" },
            new Registration { EventId = confirmedBusy.Id, StudentId = student.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-REC-3" }
        );
        await context.SaveChangesAsync();

        var recommender = new EventRecommendationService(
            new UserRepository(context),
            new DrlQueryRepository(context),
            new EventRepository(context),
            new RegistrationRepository(context),
            new FacultyFollowerRepository(context),
            new FakeDateTimeProvider(now));

        var result = await recommender.GetRecommendationsAsync(student.Id, limit: 4);

        result.TotalEarnedPoints.Should().Be(35);
        result.Recommendations.Should().HaveCount(3);
        result.Recommendations.Select(r => r.Event.Id).Should().NotContain(candConflict.Id);
        result.Recommendations.Select(r => r.Event.Id).Should().NotContain(confirmedBusy.Id);

        result.Recommendations[0].Event.Id.Should().Be(candTop.Id);
        result.Recommendations[0].EffectiveDrlGain.Should().Be(10);
        result.Recommendations[0].RecommendationScore.Should().Be(140);
        result.Recommendations[0].ReasonBadges.Should().Contain("Khoa / Đơn vị đang theo dõi");
        result.Recommendations[0].ReasonBadges.Should().Contain("Cùng Khoa của bạn");

        result.Recommendations[1].Event.Id.Should().Be(candSecond.Id);
        result.Recommendations[1].EffectiveDrlGain.Should().Be(5);
        result.Recommendations[1].RecommendationScore.Should().Be(60);

        result.Recommendations[2].Event.Id.Should().Be(candMaxed.Id);
        result.Recommendations[2].EffectiveDrlGain.Should().Be(0);
    }
}
