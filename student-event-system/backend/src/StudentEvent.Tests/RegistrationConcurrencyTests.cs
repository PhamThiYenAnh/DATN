using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.Services;
using StudentEvent.Application.Validators.Registrations;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;
using StudentEvent.Infrastructure.Persistence;
using StudentEvent.Infrastructure.Persistence.Repositories;
using StudentEvent.Infrastructure.Services;

namespace StudentEvent.Tests;

public class RegistrationConcurrencyTests
{
    private sealed class SerializedUnitOfWork : IUnitOfWork
    {
        private readonly StudentEventDbContext _context;
        private readonly SemaphoreSlim _rowLock;

        public SerializedUnitOfWork(StudentEventDbContext context, SemaphoreSlim rowLock)
        {
            _context = context;
            _rowLock = rowLock;
        }

        public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
            _context.SaveChangesAsync(cancellationToken);

        public async Task<TResult> ExecuteInTransactionAsync<TResult>(
            Func<CancellationToken, Task<TResult>> action,
            CancellationToken cancellationToken = default)
        {
            await _rowLock.WaitAsync(cancellationToken);
            try
            {
                return await action(cancellationToken);
            }
            finally
            {
                _rowLock.Release();
            }
        }

        public async Task ExecuteInTransactionAsync(
            Func<CancellationToken, Task> action,
            CancellationToken cancellationToken = default)
        {
            await ExecuteInTransactionAsync(async ct =>
            {
                await action(ct);
                return true;
            }, cancellationToken);
        }
    }

    [Fact]
    public async Task Ten_Concurrent_Registrations_For_Capacity_One_Should_Yield_1_Confirmed_And_9_Waitlisted()
    {
        var dbName = $"ConcurrencyTest_{Guid.NewGuid()}";
        var options = new DbContextOptionsBuilder<StudentEventDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        Guid eventId;
        var studentIds = new List<Guid>();

        await using (var setupContext = new StudentEventDbContext(options))
        {
            var hasher = new BcryptPasswordHasher();
            await DbInitializer.SeedAsync(setupContext, hasher);

            var ev = await setupContext.Events.FirstAsync(e => e.RegisteredCount == 0);
            ev.MaxCapacity = 1;
            ev.RegisteredCount = 0;
            eventId = ev.Id;

            for (var i = 1; i <= 10; i++)
            {
                var student = new User
                {
                    StudentCode = $"CONC2026{i:D2}",
                    Email = $"conc{i:D2}@dainam.edu.vn",
                    PasswordHash = hasher.Hash("Student@123"),
                    FullName = $"Sinh viên Đồng thời {i}",
                    Role = UserRole.Student,
                    ReputationScore = 100,
                    IsActive = true
                };
                setupContext.Users.Add(student);
                studentIds.Add(student.Id);
            }

            await setupContext.SaveChangesAsync();
        }

        var rowLock = new SemaphoreSlim(1, 1);

        var tasks = studentIds.Select(studentId => Task.Run(async () =>
        {
            await using var context = new StudentEventDbContext(options);
            var eventRepo = new EventRepository(context);
            var regRepo = new RegistrationRepository(context);
            var userRepo = new UserRepository(context);
            var notifRepo = new NotificationRepository(context);
            var clock = new SystemDateTimeProvider();
            var emailSvc = new RecordingEmailService();
            var waitlistService = new WaitlistPromotionService(
                eventRepo,
                regRepo,
                userRepo,
                notifRepo,
                emailSvc,
                clock);

            var service = new RegistrationService(
                eventRepo,
                regRepo,
                userRepo,
                notifRepo,
                waitlistService,
                new SerializedUnitOfWork(context, rowLock),
                clock,
                new RegisterEventRequestValidator());

            return await service.RegisterAsync(studentId, new RegisterEventRequest(eventId));
        })).ToArray();

        var results = await Task.WhenAll(tasks);

        results.Should().HaveCount(10);
        results.Count(r => r.Status == RegistrationStatus.Confirmed).Should().Be(1);
        results.Count(r => r.Status == RegistrationStatus.Waitlisted).Should().Be(9);

        results.Single(r => r.Status == RegistrationStatus.Confirmed).TicketCode.Should().NotBeNullOrWhiteSpace();
        results.Where(r => r.Status == RegistrationStatus.Waitlisted).Should().OnlyContain(r => r.TicketCode == null);

        await using var verifyContext = new StudentEventDbContext(options);
        var finalEvent = await verifyContext.Events.FindAsync(eventId);
        finalEvent!.RegisteredCount.Should().Be(1);
        finalEvent.RegisteredCount.Should().BeLessThanOrEqualTo(finalEvent.MaxCapacity);
    }
}
