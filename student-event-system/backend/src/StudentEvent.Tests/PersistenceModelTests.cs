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
    }

    [Fact]
    public async Task DbInitializer_Should_Seed_Expected_Entities_Idempotently()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"SeedTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();

        // Run twice to ensure idempotency
        await DbInitializer.SeedAsync(context, hasher);
        await DbInitializer.SeedAsync(context, hasher);

        (await context.Faculties.CountAsync()).Should().Be(3);
        (await context.Organizations.CountAsync()).Should().Be(2);
        (await context.DrlCategories.CountAsync()).Should().Be(4);
        (await context.Events.CountAsync()).Should().Be(2);

        var users = await context.Users.ToListAsync();
        users.Should().HaveCount(4);
        users.Count(u => u.Role == UserRole.Admin).Should().Be(1);
        users.Count(u => u.Role == UserRole.Organizer).Should().Be(1);
        users.Count(u => u.Role == UserRole.Student).Should().Be(2);
        users.Should().OnlyContain(u => u.ReputationScore == 100);
    }
}
