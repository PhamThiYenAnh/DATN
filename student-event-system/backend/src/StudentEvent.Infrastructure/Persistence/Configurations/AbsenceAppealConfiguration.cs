using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class AbsenceAppealConfiguration : IEntityTypeConfiguration<AbsenceAppeal>
{
    public void Configure(EntityTypeBuilder<AbsenceAppeal> builder)
    {
        builder.ToTable("absence_appeals", table =>
        {
            table.HasCheckConstraint(
                "CK_absence_appeals_refund_points",
                "\"DeductedPointsToRefund\" >= 0 AND \"DeductedPointsToRefund\" <= 100");
        });

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Reason)
            .IsRequired()
            .HasMaxLength(2000);

        builder.Property(x => x.EvidenceUrl)
            .IsRequired()
            .HasMaxLength(500);

        builder.Property(x => x.Status)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(x => x.DeductedPointsToRefund)
            .IsRequired()
            .HasDefaultValue(15);

        builder.Property(x => x.ReviewNote)
            .HasMaxLength(1000);

        builder.HasIndex(x => x.RegistrationId)
            .IsUnique()
            .HasDatabaseName("UX_absence_appeals_registration_id");

        builder.HasIndex(x => new { x.Status, x.CreatedAt })
            .HasDatabaseName("IX_absence_appeals_status_created_at");

        builder.HasOne(x => x.Registration)
            .WithOne(r => r.AbsenceAppeal)
            .HasForeignKey<AbsenceAppeal>(x => x.RegistrationId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Student)
            .WithMany()
            .HasForeignKey(x => x.StudentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.ReviewedByUser)
            .WithMany()
            .HasForeignKey(x => x.ReviewedByUserId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
