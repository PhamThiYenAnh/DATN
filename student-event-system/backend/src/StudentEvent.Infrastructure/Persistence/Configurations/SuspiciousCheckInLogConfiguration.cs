using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class SuspiciousCheckInLogConfiguration : IEntityTypeConfiguration<SuspiciousCheckInLog>
{
    public void Configure(EntityTypeBuilder<SuspiciousCheckInLog> builder)
    {
        builder.ToTable("suspicious_check_in_logs");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.AttemptType)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(40);

        builder.Property(s => s.DeviceFingerprintHash)
            .HasMaxLength(128);

        builder.Property(s => s.DetailMessage)
            .IsRequired()
            .HasMaxLength(1000);

        builder.HasIndex(s => new { s.EventId, s.CreatedAt })
            .HasDatabaseName("IX_suspicious_check_in_logs_event_created_at");

        builder.HasIndex(s => s.StudentId)
            .HasDatabaseName("IX_suspicious_check_in_logs_student_id");

        builder.HasOne(s => s.Event)
            .WithMany()
            .HasForeignKey(s => s.EventId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(s => s.Student)
            .WithMany()
            .HasForeignKey(s => s.StudentId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
