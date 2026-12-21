using ClosedXML.Excel;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.DTOs.Certificates;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Certificates;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class Phase10Tests
{
    [Fact]
    public async Task DrlService_FeedbackAnalyticsAnonymity_AndDnuCertificatePdf_ShouldBehaveAccurately()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"Phase10DrlAndFeedback_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        var managerA = await context.Users.SingleAsync(u => u.Email == "chunhiem@dainam.edu.vn");
        var managerB = await context.Users.SingleAsync(u => u.Email == "chunhiem2@dainam.edu.vn");
        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];
        var tc1 = await context.DrlCategories.SingleAsync(c => c.Code == "TC1");
        var currentSem = await context.Semesters.SingleAsync(s => s.IsCurrent);

        var endTime = new DateTimeOffset(2026, 11, 20, 12, 0, 0, TimeSpan.Zero);
        var ev = new Event
        {
            Title = "Hội thảo Khởi nghiệp Số DNU",
            Description = "Mô tả",
            StartTime = endTime.AddHours(-3),
            EndTime = endTime,
            RegistrationDeadline = endTime.AddHours(-5),
            LocationName = "Hội trường lớn",
            MaxCapacity = 100,
            RegisteredCount = 2,
            DrlPoints = 8,
            Status = EventStatus.Completed,
            HmacSecretKey = "P10_DRL_FB_SECRET_KEY_1234567890",
            FacultyId = managerA.FacultyId!.Value,
            DrlCategoryId = tc1.Id,
            SemesterId = currentSem.Id,
            CreatedByUserId = managerA.Id,
            ManagerUserId = managerA.Id
        };
        context.Events.Add(ev);

        var reg1 = new Registration { EventId = ev.Id, StudentId = student1.Id, Status = RegistrationStatus.Attended, TicketCode = "DNU-P10-01" };
        var reg2 = new Registration { EventId = ev.Id, StudentId = student2.Id, Status = RegistrationStatus.Attended, TicketCode = "DNU-P10-02" };
        context.Registrations.AddRange(reg1, reg2);
        await context.SaveChangesAsync();

        var drlService = new DrlService(
            new DrlQueryRepository(context),
            new EventRepository(context),
            new UserRepository(context),
            new ClosedXmlExcelExportService());

        var summary1 = await drlService.GetMySummaryAsync(student1.Id, currentSem.Id);
        summary1.TotalPoints.Should().Be(8);
        summary1.AttendedEvents.Single().DrlPoints.Should().Be(8);

        var (excelBytes, _) = await drlService.ExportEventDrlExcelAsync(ev.Id, managerA.Id, UserRole.EventManager);
        using var ms = new MemoryStream(excelBytes);
        using var wb = new XLWorkbook(ms);
        var ws = wb.Worksheet(1);
        ws.Cell(2, 7).GetValue<int>().Should().Be(8);
        ws.Cell(3, 7).GetValue<int>().Should().Be(8);

        var clock = new FakeDateTimeProvider(endTime.AddHours(1));
        var certService = new CertificateService(
            new EventRepository(context),
            new RegistrationRepository(context),
            new FeedbackRepository(context),
            new CertificateRepository(context),
            new UserRepository(context),
            new NotificationRepository(context),
            new UnitOfWork(context),
            new NoOpBackgroundJobScheduler(),
            new QuestPdfCertificateService(new InMemoryFileStorageService()),
            new InMemoryFileStorageService(),
            clock,
            new SubmitFeedbackRequestValidator());

        var anonFb = await certService.SubmitFeedbackAndIssueCertificateAsync(
            student2.Id,
            ev.Id,
            new SubmitFeedbackRequest(
                Rating: 4,
                Comment: "Âm thanh hơi nhỏ ở cuối hội trường.",
                SurveyAnswers: new Dictionary<string, object>
                {
                    ["organizationQuality"] = "Tốt",
                    ["wouldRecommend"] = true
                },
                IsAnonymous: true));
        anonFb.IsAnonymous.Should().BeTrue();

        var namedFb = await certService.SubmitFeedbackAndIssueCertificateAsync(
            student1.Id,
            ev.Id,
            new SubmitFeedbackRequest(
                Rating: 5,
                Comment: "Khâu tổ chức rất chuyên nghiệp!",
                SurveyAnswers: new Dictionary<string, object>
                {
                    ["organizationQuality"] = "Xuất sắc",
                    ["wouldRecommend"] = true
                },
                IsAnonymous: false));

        // Cross-manager blocked
        await FluentActions.Awaiting(() =>
                certService.GetEventFeedbackAnalyticsAsync(ev.Id, managerB.Id, UserRole.EventManager))
            .Should().ThrowAsync<ForbiddenException>();

        var analytics = await certService.GetEventFeedbackAnalyticsAsync(ev.Id, managerA.Id, UserRole.EventManager);
        analytics.TotalAttended.Should().Be(2);
        analytics.TotalFeedbacks.Should().Be(2);
        analytics.ResponseRatePercent.Should().Be(100.0);
        analytics.AverageRating.Should().Be(4.5);

        var anonItem = analytics.Feedbacks.Single(f => f.IsAnonymous);
        anonItem.StudentFullName.Should().Be("Sinh viên ẩn danh");
        anonItem.StudentCode.Should().BeNull();

        var namedItem = analytics.Feedbacks.Single(f => !f.IsAnonymous);
        namedItem.StudentFullName.Should().Be(student1.FullName);
        namedItem.StudentCode.Should().Be(student1.StudentCode);

        analytics.SurveyBreakdown.Should().Contain(q => q.QuestionKey == "wouldRecommend");

        var (pdfBytes, fileName) = await certService.DownloadCertificatePdfAsync(
            namedFb.CertificateId,
            student1.Id,
            UserRole.Student,
            "http://localhost:5173");
        pdfBytes.Should().NotBeEmpty();
        System.Text.Encoding.ASCII.GetString(pdfBytes.Take(5).ToArray()).Should().Be("%PDF-");
        fileName.Should().EndWith(".pdf");
    }
}
