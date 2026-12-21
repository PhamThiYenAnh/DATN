using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class EventStaffAssignmentConfiguration : IEntityTypeConfiguration<EventStaffAssignment>
{
    public void Configure(EntityTypeBuilder<EventStaffAssignment> builder)
    {
        builder.ToTable("event_staff_assignments");

        builder.HasKey(a => a.Id);

        builder.Property(a => a.RoleLabel)
            .IsRequired()
            .HasMaxLength(80);

        builder.Property(a => a.Permissions)
            .IsRequired()
            .HasConversion<int>()
            .HasDefaultValue(EventPermission.None);

        builder.HasIndex(a => new { a.EventId, a.UserId })
            .IsUnique()
            .HasDatabaseName("UX_event_staff_assignments_event_user");

        builder.HasIndex(a => a.UserId)
            .HasDatabaseName("IX_event_staff_assignments_user_id");

        builder.HasOne(a => a.Event)
            .WithMany(e => e.StaffAssignments)
            .HasForeignKey(a => a.EventId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(a => a.User)
            .WithMany(u => u.EventStaffAssignments)
            .HasForeignKey(a => a.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(a => a.AssignedByUser)
            .WithMany()
            .HasForeignKey(a => a.AssignedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
