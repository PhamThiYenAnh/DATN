using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class EventScannerAssignmentConfiguration : IEntityTypeConfiguration<EventScannerAssignment>
{
    public void Configure(EntityTypeBuilder<EventScannerAssignment> builder)
    {
        builder.ToTable("event_scanner_assignments");

        builder.HasKey(a => a.Id);

        builder.HasIndex(a => new { a.EventId, a.ScannerUserId })
            .IsUnique()
            .HasDatabaseName("UX_event_scanner_assignments_event_scanner");

        builder.HasIndex(a => a.ScannerUserId)
            .HasDatabaseName("IX_event_scanner_assignments_scanner_user_id");

        builder.HasOne(a => a.Event)
            .WithMany(e => e.ScannerAssignments)
            .HasForeignKey(a => a.EventId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(a => a.ScannerUser)
            .WithMany(u => u.ScannerAssignments)
            .HasForeignKey(a => a.ScannerUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(a => a.AssignedByUser)
            .WithMany()
            .HasForeignKey(a => a.AssignedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
