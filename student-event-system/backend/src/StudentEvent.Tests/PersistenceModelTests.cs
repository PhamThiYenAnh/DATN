using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class PersistenceModelTests
{
    [Fact]
    public void PostgreSql_Model_Should_Configure_Xmin_Jsonb_And_Required_Unique_Indexes()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseNpgsql("Host=localhost;Database=model_test;Username=postgres;Password=test")
            .Options;

        using var context = new StudentEventDbContext(options);
        var model = context.Model;

        // 1. Events xmin concurrency token
        var eventEntity = model.FindEntityType(typeof(Event))!;
        var xminProperty = eventEntity.FindProperty("xmin");
        xminProperty.Should().NotBeNull();
        xminProperty!.IsConcurrencyToken.Should().BeTrue();

        // 2. Feedback.SurveyAnswers jsonb column
        var feedbackEntity = model.FindEntityType(typeof(Feedback))!;
        var surveyProp = feedbackEntity.FindProperty(nameof(Feedback.SurveyAnswers))!;
        surveyProp.GetColumnType().Should().Be("jsonb");

        // 3. Unique indexes on User (Email, StudentCode)
        var userEntity = model.FindEntityType(typeof(User))!;
        userEntity.GetIndexes().Should().Contain(i => i.IsUnique && i.Properties.Any(p => p.Name == nameof(User.Email)));
        userEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Any(p => p.Name == nameof(User.StudentCode)) &&
            i.GetFilter() != null);

        // 4. Unique indexes on Registration (TicketCode + filtered (EventId, StudentId))
        var regEntity = model.FindEntityType(typeof(Registration))!;
        regEntity.GetIndexes().Should().Contain(i => i.IsUnique && i.Properties.Any(p => p.Name == nameof(Registration.TicketCode)));
        regEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(Registration.EventId), nameof(Registration.StudentId) }) &&
            i.GetFilter() == "\"Status\" <> 'Cancelled'");

        // 5. Unique index on Certificate.VerificationCode
        var certEntity = model.FindEntityType(typeof(Certificate))!;
        certEntity.GetIndexes().Should().Contain(i => i.IsUnique && i.Properties.Any(p => p.Name == nameof(Certificate.VerificationCode)));

        // 6. CheckIn device lock, Semester single current, AbsenceAppeal 1-1, FacultyFollower & EventScannerAssignment composites
        var checkInEntity = model.FindEntityType(typeof(CheckIn))!;
        checkInEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(CheckIn.EventId), nameof(CheckIn.DeviceFingerprintHash) }) &&
            i.GetFilter() == "\"DeviceFingerprintHash\" IS NOT NULL");

        var semesterEntity = model.FindEntityType(typeof(Semester))!;
        semesterEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Any(p => p.Name == nameof(Semester.IsCurrent)) &&
            i.GetFilter() == "\"IsCurrent\" = TRUE");

        var appealEntity = model.FindEntityType(typeof(AbsenceAppeal))!;
        appealEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Any(p => p.Name == nameof(AbsenceAppeal.RegistrationId)));

        var followerEntity = model.FindEntityType(typeof(FacultyFollower))!;
        followerEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(FacultyFollower.FacultyId), nameof(FacultyFollower.StudentId) }));

        var scannerAssignEntity = model.FindEntityType(typeof(EventScannerAssignment))!;
        scannerAssignEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(EventScannerAssignment.EventId), nameof(EventScannerAssignment.ScannerUserId) }));

        var vipGuestEntity = model.FindEntityType(typeof(EventVipGuest))!;
        vipGuestEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Any(p => p.Name == nameof(EventVipGuest.TicketCode)));

        var staffAssignEntity = model.FindEntityType(typeof(EventStaffAssignment))!;
        staffAssignEntity.GetIndexes().Should().Contain(i =>
            i.IsUnique &&
            i.Properties.Select(p => p.Name).SequenceEqual(new[] { nameof(EventStaffAssignment.EventId), nameof(EventStaffAssignment.UserId) }));

        // 7. Row-level FOR UPDATE SQL must explicitly project PostgreSQL system column `xmin`
        var targetId = Guid.NewGuid();
        var forUpdateSql = context.Events
            .FromSqlInterpolated($"SELECT *, xmin FROM events WHERE \"Id\" = {targetId} FOR UPDATE")
            .ToQueryString();
        forUpdateSql.Should().Contain("SELECT *, xmin FROM events");
        forUpdateSql.Should().Contain("FOR UPDATE");
    }

    [Fact]
    public async Task DbInitializer_Should_Seed_Expected_Dnu_FourRole_Entities_Idempotently()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"SeedTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();

        // Run twice to ensure idempotency
        await DbInitializer.SeedAsync(context, hasher);
        await DbInitializer.SeedAsync(context, hasher);

        (await context.Faculties.CountAsync()).Should().Be(4);
        (await context.DrlCategories.CountAsync()).Should().Be(4);
        (await context.Semesters.CountAsync()).Should().Be(2);
        (await context.Events.CountAsync()).Should().Be(8);
        (await context.EventScannerAssignments.CountAsync()).Should().BeGreaterOrEqualTo(8);
        (await context.EventVipGuests.CountAsync()).Should().Be(4);
        (await context.EventStaffAssignments.CountAsync()).Should().BeGreaterOrEqualTo(2);

        var users = await context.Users.ToListAsync();
        users.Should().HaveCount(7);
        users.Count(u => u.Role == UserRole.Admin).Should().Be(1);
        users.Count(u => u.Role == UserRole.EventManager).Should().Be(2);
        users.Count(u => u.Role == UserRole.TicketScanner).Should().Be(2);
        users.Count(u => u.Role == UserRole.Student).Should().Be(2);
        users.Should().OnlyContain(u => u.ReputationScore == 100);

        // Verify the 4 canonical usernames and passwords requested for all 4 roles
        var admin = users.Single(u => u.StudentCode == "ADMIN");
        hasher.Verify("admin123", admin.PasswordHash).Should().BeTrue();
        admin.Role.Should().Be(UserRole.Admin);

        var manager = users.Single(u => u.StudentCode == "CHUNHIEM");
        hasher.Verify("chunhiem123", manager.PasswordHash).Should().BeTrue();
        manager.Role.Should().Be(UserRole.EventManager);

        var scanner = users.Single(u => u.StudentCode == "SOATVE");
        hasher.Verify("soatve123", scanner.PasswordHash).Should().BeTrue();
        scanner.Role.Should().Be(UserRole.TicketScanner);

        var student = users.Single(u => u.StudentCode == "SINHVIEN");
        hasher.Verify("sinhvien123", student.PasswordHash).Should().BeTrue();
        student.Role.Should().Be(UserRole.Student);
    }
}
