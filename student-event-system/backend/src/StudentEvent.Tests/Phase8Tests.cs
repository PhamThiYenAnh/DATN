using System.Text.RegularExpressions;
using ClosedXML.Excel;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Application.DTOs.Auth;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Admin;
using StudentEvent.Application.Validators.Auth;
using StudentEvent.Application.Validators.Events;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class Phase8Tests
{
    [Fact]
    public async Task DrlSummary_ShouldCapPointsSeparatelyPerSemester_And_ExportTwoSheetExcel()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase8DrlSemester_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        var semesters = await context.Semesters.OrderBy(s => s.Code).ToListAsync();
        var hk1 = semesters[0];
        var hk2 = semesters[1];

        var tc1 = await context.DrlCategories.SingleAsync(c => c.Code == "TC1");
        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);

        Event MakeAttendedEvent(string title, Guid semesterId, int points, DateTimeOffset start) => new()
        {
            Title = title,
            Description = "Mô tả",
            StartTime = start,
            EndTime = start.AddHours(2),
            RegistrationDeadline = start.AddHours(-2),
            LocationName = "Hội trường A",
            MaxCapacity = 100,
            RegisteredCount = 1,
            DrlPoints = points,
            Status = EventStatus.Completed,
            HmacSecretKey = $"SECRET_{Guid.NewGuid():N}",
            FacultyId = manager.FacultyId!.Value,
            DrlCategoryId = tc1.Id,
            SemesterId = semesterId,
            CreatedByUserId = manager.Id,
            ManagerUserId = manager.Id
        };

        var evHk1A = MakeAttendedEvent("HK1 Workshop A", hk1.Id, 15, hk1.StartDate.AddDays(10));
        var evHk1B = MakeAttendedEvent("HK1 Workshop B", hk1.Id, 10, hk1.StartDate.AddDays(20));
        var evHk2A = MakeAttendedEvent("HK2 Hackathon", hk2.Id, 12, hk2.StartDate.AddDays(10));
        context.Events.AddRange(evHk1A, evHk1B, evHk2A);

        context.Registrations.AddRange(
            new Registration { EventId = evHk1A.Id, StudentId = student.Id, Status = RegistrationStatus.Attended, TicketCode = "T-HK1A" },
            new Registration { EventId = evHk1B.Id, StudentId = student.Id, Status = RegistrationStatus.Attended, TicketCode = "T-HK1B" },
            new Registration { EventId = evHk2A.Id, StudentId = student.Id, Status = RegistrationStatus.Attended, TicketCode = "T-HK2A" }
        );
        await context.SaveChangesAsync();

        var excelService = new ClosedXmlExcelExportService();
        var drlService = new DrlService(
            new DrlQueryRepository(context),
            new EventRepository(context),
            new UserRepository(context),
            excelService);

        var hk1Summary = await drlService.GetMySummaryAsync(student.Id);
        hk1Summary.SelectedSemester!.Id.Should().Be(hk1.Id);
        hk1Summary.Semesters.Should().HaveCount(2);
        hk1Summary.TotalPoints.Should().Be(20);
        hk1Summary.Categories.Single(c => c.CategoryCode == "TC1").EarnedPoints.Should().Be(20);
        hk1Summary.AttendedEvents.Should().HaveCount(2);

        var hk2Summary = await drlService.GetMySummaryAsync(student.Id, hk2.Id);
        hk2Summary.SelectedSemester!.Id.Should().Be(hk2.Id);
        hk2Summary.TotalPoints.Should().Be(12);
        hk2Summary.Categories.Single(c => c.CategoryCode == "TC1").EarnedPoints.Should().Be(12);
        hk2Summary.AttendedEvents.Should().HaveCount(1);

        var (excelBytes, fileName) = await drlService.ExportAllDrlExcelAsync(hk1.Id, student.FacultyId);
        fileName.Should().Contain(hk1.Code);

        using var ms = new MemoryStream(excelBytes);
        using var wb = new XLWorkbook(ms);
        wb.Worksheets.Select(w => w.Name).Should().Equal("TongHopSinhVien", "ChiTietSuKien");

        var summaryWs = wb.Worksheet("TongHopSinhVien");
        summaryWs.Cell(2, 2).GetString().Should().Be(student.StudentCode);
        summaryWs.Cell(2, 5).GetValue<int>().Should().Be(20);
        summaryWs.Cell(2, 9).GetValue<int>().Should().Be(20);

        var detailWs = wb.Worksheet("ChiTietSuKien");
        detailWs.LastRowUsed()!.RowNumber().Should().Be(3);
    }

    [Fact]
    public async Task EventService_ShouldBlockCreatingOrEditingDrlInLockedSemester_AndEnforceCategoryMaxPoints()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase8LockedSem_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        await DbInitializer.SeedAsync(context, new BcryptPasswordHasher());

        var manager = await context.Users.FirstAsync(u => u.Role == UserRole.EventManager);
        var tc1 = await context.DrlCategories.SingleAsync(c => c.Code == "TC1");
        var hk1 = await context.Semesters.SingleAsync(s => s.IsCurrent);

        hk1.IsLocked = true;
        await context.SaveChangesAsync();

        var clock = new FakeDateTimeProvider(DateTimeOffset.UtcNow);
        var eventRepo = new EventRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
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

        var start = DateTimeOffset.UtcNow.AddDays(5);

        await FluentActions.Awaiting(() => eventService.CreateEventAsync(
                manager.Id,
                UserRole.EventManager,
                new CreateEventRequest(
                    "Sự kiện trong kỳ đã khóa",
                    "Mô tả",
                    null,
                    start,
                    start.AddHours(2),
                    start.AddDays(-1),
                    "Hội trường A",
                    null,
                    null,
                    100,
                    50,
                    5,
                    false,
                    manager.FacultyId,
                    tc1.Id,
                    SaveAsDraft: false,
                    SemesterId: hk1.Id)))
            .Should().ThrowAsync<ConflictException>()
            .Where(ex => ex.ErrorCode == "SEMESTER_LOCKED");

        hk1.IsLocked = false;
        await context.SaveChangesAsync();

        await FluentActions.Awaiting(() => eventService.CreateEventAsync(
                manager.Id,
                UserRole.EventManager,
                new CreateEventRequest(
                    "Sự kiện vượt trần ĐRL",
                    "Mô tả",
                    null,
                    start,
                    start.AddHours(2),
                    start.AddDays(-1),
                    "Hội trường A",
                    null,
                    null,
                    100,
                    50,
                    25,
                    false,
                    manager.FacultyId,
                    tc1.Id,
                    SaveAsDraft: false,
                    SemesterId: hk1.Id)))
            .Should().ThrowAsync<ValidationException>();
    }

    [Fact]
    public async Task AdminImportStudentsExcel_ShouldInsertValidRows_ReportDuplicateAndInvalidRows_AndDeactivateRevokesTokens()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase8ImportExcel_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var admin = await context.Users.SingleAsync(u => u.Role == UserRole.Admin);
        var existingStudent = await context.Users.FirstAsync(u => u.Role == UserRole.Student);

        var clock = new FakeDateTimeProvider(DateTimeOffset.UtcNow);
        var adminUserService = new AdminUserService(
            new UserRepository(context),
            new FacultyRepository(context),
            new RefreshTokenRepository(context),
            new ReputationLogRepository(context),
            new NotificationRepository(context),
            new UnitOfWork(context),
            hasher,
            new ClosedXmlExcelExportService(),
            clock,
            new AdminCreateUserRequestValidator(),
            new AdminUpdateUserRequestValidator(),
            new AdjustReputationRequestValidator());

        using var workbook = new XLWorkbook();
        var ws = workbook.Worksheets.Add("ImportSinhVien");
        ws.Cell(1, 1).Value = "StudentCode";
        ws.Cell(1, 2).Value = "FullName";
        ws.Cell(1, 3).Value = "Email";
        ws.Cell(1, 4).Value = "FacultyCode";
        ws.Cell(1, 5).Value = "PhoneNumber";
        ws.Cell(1, 6).Value = "InitialPassword";

        ws.Cell(2, 1).Value = "1671029001";
        ws.Cell(2, 2).Value = "Nguyễn Thị Lan";
        ws.Cell(2, 3).Value = "lan.sv9001@dainam.edu.vn";
        ws.Cell(2, 4).Value = "CNTT";
        ws.Cell(2, 5).Value = "0912345678";
        ws.Cell(2, 6).Value = "Student@2026";

        ws.Cell(3, 1).Value = existingStudent.StudentCode;
        ws.Cell(3, 2).Value = "Trùng MSSV";
        ws.Cell(3, 3).Value = "unique.dup@dainam.edu.vn";
        ws.Cell(3, 4).Value = "CNTT";

        ws.Cell(4, 1).Value = "1671029002";
        ws.Cell(4, 2).Value = "Sai Khoa";
        ws.Cell(4, 3).Value = "saikhoa@dainam.edu.vn";
        ws.Cell(4, 4).Value = "KHOA_KHONG_TON_TAI";

        ws.Cell(5, 1).Value = "1671029003";
        ws.Cell(5, 2).Value = "Trần Minh Khoa";
        ws.Cell(5, 3).Value = "khoa.sv9003@dainam.edu.vn";
        ws.Cell(5, 4).Value = "QTKD";

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        ms.Position = 0;

        var result = await adminUserService.ImportStudentsFromExcelAsync(ms);
        result.TotalRows.Should().Be(4);
        result.SuccessCount.Should().Be(2);
        result.FailureCount.Should().Be(2);
        result.Errors.Should().Contain(e => e.RowNumber == 3 && e.Reason.Contains("MSSV"));
        result.Errors.Should().Contain(e => e.RowNumber == 4 && e.Reason.Contains("Khoa"));

        var importedUser = await context.Users.SingleAsync(u => u.StudentCode == "1671029001");
        hasher.Verify("Student@2026", importedUser.PasswordHash).Should().BeTrue();

        context.RefreshTokens.Add(new RefreshToken
        {
            UserId = importedUser.Id,
            Token = "ACTIVE_TOKEN_SHOULD_BE_REVOKED",
            ExpiresAt = clock.UtcNow.AddDays(7)
        });
        await context.SaveChangesAsync();

        var disabled = await adminUserService.UpdateUserStatusAsync(
            importedUser.Id,
            admin.Id,
            new UpdateUserStatusRequest(IsActive: false));
        disabled.IsActive.Should().BeFalse();

        var revokedToken = await context.RefreshTokens.SingleAsync(rt => rt.Token == "ACTIVE_TOKEN_SHOULD_BE_REVOKED");
        revokedToken.IsRevoked.Should().BeTrue();
    }

    [Fact]
    public async Task AuthService_ChangePassword_And_ForgotResetPasswordOtp_ShouldWorkAndRevokeTokens()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase8PasswordFlows_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var student = await context.Users.FirstAsync(u => u.Role == UserRole.Student);
        var clock = new FakeDateTimeProvider(new DateTimeOffset(2026, 11, 1, 9, 0, 0, TimeSpan.Zero));
        var emailService = new RecordingEmailService();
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
            emailService,
            clock,
            new LoginRequestValidator(),
            new RegisterRequestValidator(),
            new RefreshTokenRequestValidator(),
            new UpdateProfileRequestValidator(),
            new ChangePasswordRequestValidator(),
            new ForgotPasswordRequestValidator(),
            new ResetPasswordRequestValidator());

        var loginRes = await authService.LoginAsync(new LoginRequest(student.Email, "sinhvien123"));
        loginRes.RefreshToken.Should().NotBeNullOrWhiteSpace();

        await FluentActions.Awaiting(() =>
                authService.ChangePasswordAsync(student.Id, new ChangePasswordRequest("WrongPass1", "NewPass@123")))
            .Should().ThrowAsync<ValidationException>();

        await authService.ChangePasswordAsync(student.Id, new ChangePasswordRequest("sinhvien123", "NewPass@123"));

        await FluentActions.Awaiting(() =>
                authService.RefreshTokenAsync(new RefreshTokenRequest(loginRes.RefreshToken)))
            .Should().ThrowAsync<UnauthorizedException>();

        await authService.ForgotPasswordAsync(new ForgotPasswordRequest(student.Email));
        emailService.SentEmails.Should().ContainSingle(e => e.ToEmail == student.Email);

        var otpEmail = emailService.SentEmails.Single(e => e.ToEmail == student.Email);
        var match = Regex.Match(otpEmail.HtmlBody, @"\b(\d{6})\b");
        match.Success.Should().BeTrue();
        var otpCode = match.Groups[1].Value;

        await FluentActions.Awaiting(() =>
                authService.ResetPasswordAsync(new ResetPasswordRequest(student.Email, "000000", "ResetPass@999")))
            .Should().ThrowAsync<ValidationException>();

        await authService.ResetPasswordAsync(new ResetPasswordRequest(student.Email, otpCode, "ResetPass@999"));

        await FluentActions.Awaiting(() =>
                authService.ResetPasswordAsync(new ResetPasswordRequest(student.Email, otpCode, "AnotherPass@999")))
            .Should().ThrowAsync<ValidationException>();

        var loginAfterReset = await authService.LoginAsync(new LoginRequest(student.Email, "ResetPass@999"));
        loginAfterReset.AccessToken.Should().NotBeNullOrWhiteSpace();
    }
}
