using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class EventConfiguration : IEntityTypeConfiguration<Event>
{
    public void Configure(EntityTypeBuilder<Event> builder)
    {
        builder.ToTable("events", table =>
        {
            table.HasCheckConstraint(
                "CK_events_capacity",
                "\"MaxCapacity\" > 0 AND \"RegisteredCount\" >= 0 AND \"RegisteredCount\" <= \"MaxCapacity\"");
            table.HasCheckConstraint(
                "CK_events_vip_capacity",
                "\"VipCapacity\" >= 0");
            table.HasCheckConstraint(
                "CK_events_time_range",
                "\"EndTime\" > \"StartTime\" AND \"RegistrationDeadline\" <= \"StartTime\"");
            table.HasCheckConstraint(
                "CK_events_drl_points",
                "\"DrlPoints\" >= 0");
            table.HasCheckConstraint(
                "CK_events_checkin_radius",
                "\"CheckInRadiusMeters\" > 0");
        });

        builder.HasKey(e => e.Id);

        builder.Property(e => e.Title)
            .IsRequired()
            .HasMaxLength(250);

        builder.Property(e => e.Description)
            .IsRequired();

        builder.Property(e => e.PosterUrl)
            .HasMaxLength(500);

        builder.Property(e => e.LocationName)
            .IsRequired()
            .HasMaxLength(250);

        builder.Property(e => e.CheckInRadiusMeters)
            .HasDefaultValue(100);

        builder.Property(e => e.MaxCapacity)
            .IsRequired();

        builder.Property(e => e.RegisteredCount)
            .IsRequired()
            .HasDefaultValue(0);

        builder.Property(e => e.VipCapacity)
            .IsRequired()
            .HasDefaultValue(0);

        builder.Property(e => e.ManagerPermissions)
            .IsRequired()
            .HasConversion<int>()
            .HasDefaultValue(EventPermission.AllManagerDefault)
            .HasSentinel((EventPermission)(-1));

        builder.Property(e => e.DrlPoints)
            .IsRequired()
            .HasDefaultValue(0);

        builder.Property(e => e.Status)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(e => e.RequireCheckOut)
            .HasDefaultValue(false);

        builder.Property(e => e.HmacSecretKey)
            .IsRequired()
            .HasMaxLength(256);

        builder.Property(e => e.RejectionReason)
            .HasMaxLength(1000);

#pragma warning disable CS0618
        builder.UseXminAsConcurrencyToken();
#pragma warning restore CS0618

        builder.HasIndex(e => e.Status)
            .HasDatabaseName("IX_events_status");

        builder.HasIndex(e => e.StartTime)
            .HasDatabaseName("IX_events_start_time");

        builder.HasIndex(e => e.SemesterId)
            .HasDatabaseName("IX_events_semester_id");

        builder.HasIndex(e => e.ManagerUserId)
            .HasDatabaseName("IX_events_manager_user_id");

        builder.HasIndex(e => e.FacultyId)
            .HasDatabaseName("IX_events_faculty_id");

        builder.HasOne(e => e.Faculty)
            .WithMany(f => f.Events)
            .HasForeignKey(e => e.FacultyId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(e => e.DrlCategory)
            .WithMany(c => c.Events)
            .HasForeignKey(e => e.DrlCategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(e => e.Semester)
            .WithMany(s => s.Events)
            .HasForeignKey(e => e.SemesterId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(e => e.CreatedByUser)
            .WithMany(u => u.CreatedEvents)
            .HasForeignKey(e => e.CreatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(e => e.ManagerUser)
            .WithMany(u => u.ManagedEvents)
            .HasForeignKey(e => e.ManagerUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
