using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class RegistrationConfiguration : IEntityTypeConfiguration<Registration>
{
    public void Configure(EntityTypeBuilder<Registration> builder)
    {
        builder.ToTable("registrations");

        builder.HasKey(r => r.Id);

        builder.Property(r => r.RoleType)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(r => r.Status)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(r => r.TicketCode)
            .HasMaxLength(64);

        builder.Property(r => r.RegisteredAt)
            .IsRequired();

        // Unique ticket code across all confirmed/issued registrations (nullable while Waitlisted)
        builder.HasIndex(r => r.TicketCode)
            .IsUnique()
            .HasFilter("\"TicketCode\" IS NOT NULL")
            .HasDatabaseName("UX_registrations_ticket_code");

        // Filtered unique index: one active (non-cancelled) registration per (Event, Student)
        // Allows clean re-registration after cancellation while preserving cancellation audit trail
        builder.HasIndex(r => new { r.EventId, r.StudentId })
            .IsUnique()
            .HasFilter("\"Status\" <> 'Cancelled'")
            .HasDatabaseName("UX_registrations_event_student_active");

        // Accelerates FIFO waitlist promotion queries
        builder.HasIndex(r => new { r.EventId, r.Status, r.RegisteredAt })
            .HasDatabaseName("IX_registrations_event_status_registered_at");

        builder.HasOne(r => r.Event)
            .WithMany(e => e.Registrations)
            .HasForeignKey(r => r.EventId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(r => r.Student)
            .WithMany(u => u.Registrations)
            .HasForeignKey(r => r.StudentId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
