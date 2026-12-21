using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Application.DTOs.Appeals;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Admin;
using StudentEvent.Application.Validators.Appeals;
using StudentEvent.Application.Validators.Auth;
using StudentEvent.Application.Validators.CheckIns;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Jobs;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class Phase9Tests
{
    [Fact]
    public async Task CheckInAttended_ShouldAwardPlusFiveBonus_ClampedAt100_AndNeverDuplicate()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase9AttendedBonus_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var studentRecovering = students[0];
        var studentNearCap = students[1];

        studentRecovering.ReputationScore = 70;
        studentNearCap.ReputationScore = 98;
        await context.SaveChangesAsync();

        var start = new DateTimeOffset(2026, 10, 5, 9, 0, 0, TimeSpan.Zero);
        var ev = new Event
        {
            Title = "Workshop Clean Architecture",
            Description = "Mô tả",
            StartTime = start,
            EndTime = start.AddHours(2),
            RegistrationDeadline = start.AddHours(-1),
            LocationName = "Hội trường A",
            MaxCapacity = 50,
            RegisteredCount = 2,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = false,
            HmacSecretKey = "PHASE9_BONUS_SECRET_KEY_1234567890",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = (await context.DrlCategories.FirstAsync()).Id,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };
        context.Events.Add(ev);

        var reg1 = new Registration { EventId = ev.Id, StudentId = studentRecovering.Id, Status = RegistrationStatus.Confirmed, TicketCode = "DNU-P9-001" };
        var reg2 = new Registration { EventId = ev.Id, StudentId = studentNearCap.Id, Status = RegistrationStatus.Confirmed, TicketCode = "DNU-P9-002" };
        context.Registrations.AddRange(reg1, reg2);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(start.AddMinutes(10));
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

        var token = qrService.GenerateDynamicQrToken(ev.Id, ev.HmacSecretKey, DynamicQrCheckType.CheckIn, clock.UtcNow).Token;

        var res1 = await checkInService.ScanDynamicQrAsync(studentRecovering.Id, new ScanDynamicQrRequest(token, null, null));
        res1.RegistrationStatus.Should().Be(RegistrationStatus.Attended);
        (await context.Users.FindAsync(studentRecovering.Id))!.ReputationScore.Should().Be(75);

        var log1 = await context.ReputationLogs.SingleAsync(l => l.UserId == studentRecovering.Id && l.RegistrationId == reg1.Id);
        log1.Delta.Should().Be(5);
        log1.ScoreAfter.Should().Be(75);
        log1.ReasonType.Should().Be(ReputationReasonType.AttendedBonus);

        var res2 = await checkInService.ScanDynamicQrAsync(studentNearCap.Id, new ScanDynamicQrRequest(token, null, null));
        res2.RegistrationStatus.Should().Be(RegistrationStatus.Attended);
        (await context.Users.FindAsync(studentNearCap.Id))!.ReputationScore.Should().Be(100);

        await FluentActions.Awaiting(() =>
                checkInService.ScanDynamicQrAsync(studentRecovering.Id, new ScanDynamicQrRequest(token, null, null)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "ALREADY_CHECKED_IN");

        (await context.ReputationLogs.CountAsync(l => l.RegistrationId == reg1.Id && l.ReasonType == ReputationReasonType.AttendedBonus))
            .Should().Be(1);
    }

    [Fact]
    public async Task AbsenceAppeal_ShouldBlockAfter72Hours_BlockCrossManagerIdor_AndApproveRefundsAndUnlocks()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase9AppealWorkflow_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var managerA = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var managerB = await context.Users.SingleAsync(u => u.Email == "chunhiem2@dainam.edu.vn");
        var drlCat = await context.DrlCategories.FirstAsync();

        var studentLate = new User
        {
            StudentCode = "167102P901",
            Email = "late.p9@dainam.edu.vn",
            PasswordHash = hasher.Hash("Student@123"),
            FullName = "Nguyễn Văn Quá Hạn",
            Role = UserRole.Student,
            ReputationScore = 65,
            IsActive = true
        };

        var studentValid = new User
        {
            StudentCode = "167102P902",
            Email = "valid.p9@dainam.edu.vn",
            PasswordHash = hasher.Hash("Student@123"),
            FullName = "Trần Thị Minh Chứng",
            Role = UserRole.Student,
            ReputationScore = 65,
            IsActive = true
        };

        var studentMissedCheckOut = new User
        {
            StudentCode = "167102P903",
            Email = "checkout.p9@dainam.edu.vn",
            PasswordHash = hasher.Hash("Student@123"),
            FullName = "Lê Văn Quên Out",
            Role = UserRole.Student,
            ReputationScore = 80,
            IsActive = true
        };

        context.Users.AddRange(studentLate, studentValid, studentMissedCheckOut);

        var jobRunTime = new DateTimeOffset(2026, 10, 10, 12, 0, 0, TimeSpan.Zero);

        var eventManagerB = new Event
        {
            Title = "Ngày hội Tình nguyện DNU",
            Description = "Mô tả",
            StartTime = jobRunTime.AddHours(-4),
            EndTime = jobRunTime.AddMinutes(-90),
            RegistrationDeadline = jobRunTime.AddHours(-5),
            LocationName = "Sân vận động DNU",
            MaxCapacity = 100,
            RegisteredCount = 3,
            DrlPoints = 5,
            Status = EventStatus.Approved,
            RequireCheckOut = true,
            HmacSecretKey = "PHASE9_APPEAL_SECRET_KEY_1234567890",
            FacultyId = managerB.FacultyId!.Value,
            DrlCategoryId = drlCat.Id,
            CreatedByUserId = managerB.Id,
            ManagerUserId = managerB.Id
        };
        context.Events.Add(eventManagerB);

        var regLate = new Registration { EventId = eventManagerB.Id, StudentId = studentLate.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-P9-LATE" };
        var regValid = new Registration { EventId = eventManagerB.Id, StudentId = studentValid.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-P9-VALID" };
        var regMissedOut = new Registration { EventId = eventManagerB.Id, StudentId = studentMissedCheckOut.Id, Status = RegistrationStatus.Confirmed, TicketCode = "T-P9-OUT" };
        context.Registrations.AddRange(regLate, regValid, regMissedOut);

        context.CheckIns.Add(new CheckIn
        {
            RegistrationId = regMissedOut.Id,
            EventId = eventManagerB.Id,
            CheckInTime = eventManagerB.StartTime.AddMinutes(5),
            CheckOutTime = null
        });
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(jobRunTime);
        var job = new NoShowPenaltyJob(context, clock, NullLogger<NoShowPenaltyJob>.Instance);
        await job.ProcessEndedEventsAsync();

        (await context.Users.FindAsync(studentValid.Id))!.ReputationScore.Should().Be(50);
        (await context.Users.FindAsync(studentValid.Id))!.LockedUntil.Should().Be(jobRunTime.AddDays(14));
        (await context.Users.FindAsync(studentMissedCheckOut.Id))!.ReputationScore.Should().Be(70);

        var emailService = new RecordingEmailService();
        var appealService = new AbsenceAppealService(
            new AbsenceAppealRepository(context),
            new RegistrationRepository(context),
            new ReputationLogRepository(context),
            new UserRepository(context),
            new NotificationRepository(context),
            emailService,
            new UnitOfWork(context),
            clock,
            new CreateAbsenceAppealRequestValidator(),
            new ApproveAppealRequestValidator(),
            new RejectAppealRequestValidator());

        clock.UtcNow = jobRunTime.AddHours(24);
        var validAppeal = await appealService.SubmitAppealAsync(
            studentValid.Id,
            regValid.Id,
            new CreateAbsenceAppealRequest(
                "Em bị sốt xuất huyết phải nhập viện cấp cứu theo giấy ra viện đính kèm.",
                "/uploads/evidences/giay-ra-vien.jpg"));
        validAppeal.Status.Should().Be(AppealStatus.Pending);
        validAppeal.DeductedPointsToRefund.Should().Be(15);

        await FluentActions.Awaiting(() => appealService.SubmitAppealAsync(
                studentValid.Id,
                regValid.Id,
                new CreateAbsenceAppealRequest(
                    "Gửi trùng đơn lần thứ hai với lý do đủ dài.",
                    "/uploads/evidences/giay-ra-vien.jpg")))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "APPEAL_ALREADY_EXISTS");

        var missedOutAppeal = await appealService.SubmitAppealAsync(
            studentMissedCheckOut.Id,
            regMissedOut.Id,
            new CreateAbsenceAppealRequest(
                "Em phải về gấp do gia đình có việc đột xuất và đã báo trực tiếp.",
                "/uploads/evidences/xac-nhan.pdf"));
        missedOutAppeal.DeductedPointsToRefund.Should().Be(10);

        // EventManager A cannot see, approve, or reject EventManager B's appeals
        (await appealService.GetAppealsAsync(managerA.Id, UserRole.EventManager)).Should().BeEmpty();
        (await appealService.GetAppealsAsync(managerB.Id, UserRole.EventManager)).Should().HaveCount(2);

        await FluentActions.Awaiting(() => appealService.ApproveAppealAsync(
                validAppeal.Id,
                managerA.Id,
                UserRole.EventManager,
                new ApproveAppealRequest("Duyệt trái phép")))
            .Should().ThrowAsync<ForbiddenException>();

        await FluentActions.Awaiting(() => appealService.RejectAppealAsync(
                validAppeal.Id,
                managerA.Id,
                UserRole.EventManager,
                new RejectAppealRequest("Từ chối trái phép vượt quyền Chủ nhiệm")))
            .Should().ThrowAsync<ForbiddenException>();

        var approved = await appealService.ApproveAppealAsync(
            validAppeal.Id,
            managerB.Id,
            UserRole.EventManager,
            new ApproveAppealRequest("Giấy xác nhận bệnh viện hợp lệ."));

        approved.Status.Should().Be(AppealStatus.Approved);
        (await context.Registrations.FindAsync(regValid.Id))!.Status.Should().Be(RegistrationStatus.Excused);

        var refundedStudent = (await context.Users.FindAsync(studentValid.Id))!;
        refundedStudent.ReputationScore.Should().Be(65);
        refundedStudent.LockedUntil.Should().BeNull();

        var rejected = await appealService.RejectAppealAsync(
            missedOutAppeal.Id,
            managerB.Id,
            UserRole.EventManager,
            new RejectAppealRequest("Minh chứng đính kèm không thể hiện rõ thời điểm rời sự kiện."));
        rejected.Status.Should().Be(AppealStatus.Rejected);

        clock.UtcNow = jobRunTime.AddHours(73);
        await FluentActions.Awaiting(() => appealService.SubmitAppealAsync(
                studentLate.Id,
                regLate.Id,
                new CreateAbsenceAppealRequest(
                    "Em nộp minh chứng muộn sau 73 tiếng vì quên kiểm tra hệ thống.",
                    "/uploads/evidences/muon.jpg")))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "APPEAL_WINDOW_EXPIRED");
    }

    [Fact]
    public async Task AdminAdjustReputation_ReputationLogsAccess_AndEvidenceMagicBytes_ShouldEnforceRules()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase9AdminAndLedger_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];

        var now = new DateTimeOffset(2026, 11, 5, 10, 0, 0, TimeSpan.Zero);
        student1.ReputationScore = 45;
        student1.LockedUntil = now.AddDays(10);
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(now);
        var repLogRepo = new ReputationLogRepository(context);
        var adminUserService = new AdminUserService(
            new UserRepository(context),
            new FacultyRepository(context),
            new RefreshTokenRepository(context),
            repLogRepo,
            new NotificationRepository(context),
            new UnitOfWork(context),
            hasher,
            new ClosedXmlExcelExportService(),
            clock,
            new AdminCreateUserRequestValidator(),
            new AdminUpdateUserRequestValidator(),
            new AdjustReputationRequestValidator());

        var adjusted = await adminUserService.AdjustReputationAsync(
            student1.Id,
            new AdjustReputationRequest(20, "Cộng điểm bù do lỗi kỹ thuật quét QR tại hội trường.", UnlockAccount: true));

        adjusted.ReputationScore.Should().Be(65);
        adjusted.LockedUntil.Should().BeNull();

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
            repLogRepo,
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

        var ownLogs = await authService.GetReputationLogsAsync(student1.Id, UserRole.Student);
        ownLogs.Should().ContainSingle(l => l.ReasonType == ReputationReasonType.AdminAdjustment && l.Delta == 20 && l.ScoreAfter == 65);

        await FluentActions.Awaiting(() => authService.GetReputationLogsAsync(student2.Id, UserRole.Student, student1.Id))
            .Should().ThrowAsync<ForbiddenException>();

        var adminViewLogs = await authService.GetReputationLogsAsync(admin.Id, UserRole.Admin, student1.Id);
        adminViewLogs.Should().HaveCount(1);

        var validPdfBytes = System.Text.Encoding.ASCII.GetBytes("%PDF-1.7\n1 0 obj\n<<>>\nendobj");
        var spoofedPdfBytes = System.Text.Encoding.UTF8.GetBytes("<html>not a pdf</html>");

        using var validPdfStream = new MemoryStream(validPdfBytes);
        ImageSignatureValidator.IsValidEvidenceSignature(validPdfStream, ".pdf").Should().BeTrue();
        validPdfStream.Position.Should().Be(0);

        using var spoofedPdfStream = new MemoryStream(spoofedPdfBytes);
        ImageSignatureValidator.IsValidEvidenceSignature(spoofedPdfStream, ".pdf").Should().BeFalse();
    }
}
