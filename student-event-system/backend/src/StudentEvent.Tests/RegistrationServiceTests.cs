using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Registrations;
using StudentEvent.Domain.Enums;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class RegistrationServiceTests
{
    [Fact]
    public async Task Register_WhenFull_ShouldWaitlist_And_PromoteOnCancel()
    {
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase($"RegTest_{Guid.NewGuid()}")
            .Options;

        await using var context = new StudentEventDbContext(options);
        var hasher = new BcryptPasswordHasher();
        await DbInitializer.SeedAsync(context, hasher);

        // Pick an event with 0 seeded registrations and plenty of future lead time (> 2h)
        var ev = await context.Events.FirstAsync(e => e.RegisteredCount == 0);
        ev.MaxCapacity = 1;
        await context.SaveChangesAsync();

        var students = await context.Users.Where(u => u.Role == UserRole.Student).ToListAsync();
        var student1 = students[0];
        var student2 = students[1];

        var eventRepo = new EventRepository(context);
        var regRepo = new RegistrationRepository(context);
        var userRepo = new UserRepository(context);
        var notifRepo = new NotificationRepository(context);
        var clock = new SystemDateTimeProvider();
        var emailService = new RecordingEmailService();
        var waitlistService = new WaitlistPromotionService(
            eventRepo,
            regRepo,
            userRepo,
            notifRepo,
            emailService,
            clock);

        var service = new RegistrationService(
            eventRepo,
            regRepo,
            userRepo,
            notifRepo,
            waitlistService,
            new UnitOfWork(context),
            clock,
            new RegisterEventRequestValidator());

        var reg1 = await service.RegisterAsync(student1.Id, new RegisterEventRequest(ev.Id));
        reg1.Status.Should().Be(RegistrationStatus.Confirmed);
        reg1.TicketCode.Should().NotBeNullOrWhiteSpace();

        var reg2 = await service.RegisterAsync(student2.Id, new RegisterEventRequest(ev.Id));
        reg2.Status.Should().Be(RegistrationStatus.Waitlisted);
        reg2.TicketCode.Should().BeNull();

        (await context.Events.FindAsync(ev.Id))!.RegisteredCount.Should().Be(1);

        var cancelled = await service.CancelByEventAsync(student1.Id, ev.Id);
        cancelled.Status.Should().Be(RegistrationStatus.Cancelled);

        var promotedReg2 = await context.Registrations.FindAsync(reg2.Id);
        promotedReg2!.Status.Should().Be(RegistrationStatus.Confirmed);
        promotedReg2.TicketCode.Should().NotBeNullOrWhiteSpace();
        (await context.Events.FindAsync(ev.Id))!.RegisteredCount.Should().Be(1);
        (await context.Notifications.AnyAsync(n =>
            n.UserId == student2.Id && n.Type == NotificationType.WaitlistPromoted)).Should().BeTrue();
    }
}
