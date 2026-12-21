using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class CheckInConfiguration : IEntityTypeConfiguration<CheckIn>
{
    public void Configure(EntityTypeBuilder<CheckIn> builder)
    {
        builder.ToTable("check_ins");

        builder.HasKey(c => c.Id);

        builder.Property(c => c.CheckInTime)
            .IsRequired();

        builder.Property(c => c.CheckInMethod)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(c => c.DeviceFingerprintHash)
            .HasMaxLength(128);

        builder.HasIndex(c => c.RegistrationId)
            .IsUnique()
            .HasDatabaseName("UX_check_ins_registration_id");

        builder.HasIndex(c => new { c.EventId, c.DeviceFingerprintHash })
            .IsUnique()
            .HasFilter("\"DeviceFingerprintHash\" IS NOT NULL")
            .HasDatabaseName("UX_check_ins_event_device_fingerprint");

        builder.HasOne(c => c.Registration)
            .WithOne(r => r.CheckIn)
            .HasForeignKey<CheckIn>(c => c.RegistrationId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(c => c.Event)
            .WithMany()
            .HasForeignKey(c => c.EventId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(c => c.VerifiedByUser)
            .WithMany()
            .HasForeignKey(c => c.VerifiedByUserId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
