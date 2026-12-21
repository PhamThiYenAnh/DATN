using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence;

public class StudentEventDbContext : DbContext
{
    public StudentEventDbContext(DbContextOptions<StudentEventDbContext> options)
        : base(options)
    {
    }

    public DbSet<Faculty> Faculties => Set<Faculty>();
    public DbSet<FacultyFollower> FacultyFollowers => Set<FacultyFollower>();
    public DbSet<User> Users => Set<User>();
    public DbSet<DrlCategory> DrlCategories => Set<DrlCategory>();
    public DbSet<Semester> Semesters => Set<Semester>();
    public DbSet<Event> Events => Set<Event>();
    public DbSet<EventApprovalLog> EventApprovalLogs => Set<EventApprovalLog>();
    public DbSet<EventScannerAssignment> EventScannerAssignments => Set<EventScannerAssignment>();
    public DbSet<EventStaffAssignment> EventStaffAssignments => Set<EventStaffAssignment>();
    public DbSet<EventVipGuest> EventVipGuests => Set<EventVipGuest>();
    public DbSet<Registration> Registrations => Set<Registration>();
    public DbSet<CheckIn> CheckIns => Set<CheckIn>();
    public DbSet<Feedback> Feedbacks => Set<Feedback>();
    public DbSet<Certificate> Certificates => Set<Certificate>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<ReputationLog> ReputationLogs => Set<ReputationLog>();
    public DbSet<AbsenceAppeal> AbsenceAppeals => Set<AbsenceAppeal>();
    public DbSet<SuspiciousCheckInLog> SuspiciousCheckInLogs => Set<SuspiciousCheckInLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(StudentEventDbContext).Assembly);
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var entry in ChangeTracker.Entries<BaseEntity>())
        {
            if (entry.State == EntityState.Added && entry.Entity.CreatedAt == default)
            {
                entry.Entity.CreatedAt = now;
            }
            else if (entry.State == EntityState.Modified)
            {
                var updatedProp = entry.Property(e => e.UpdatedAt);
                if (!updatedProp.IsModified ||
                    updatedProp.CurrentValue is null ||
                    updatedProp.CurrentValue == updatedProp.OriginalValue)
                {
                    entry.Entity.UpdatedAt = now;
                }
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }
}
