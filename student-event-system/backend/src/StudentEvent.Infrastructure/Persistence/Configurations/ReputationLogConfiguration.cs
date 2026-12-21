using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class ReputationLogConfiguration : IEntityTypeConfiguration<ReputationLog>
{
    public void Configure(EntityTypeBuilder<ReputationLog> builder)
    {
        builder.ToTable("reputation_logs", table =>
        {
            table.HasCheckConstraint(
                "CK_reputation_logs_score_after",
                "\"ScoreAfter\" >= 0 AND \"ScoreAfter\" <= 100");
        });

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Delta)
            .IsRequired();

        builder.Property(x => x.ScoreAfter)
            .IsRequired();

        builder.Property(x => x.ReasonType)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(40);

        builder.Property(x => x.Note)
            .IsRequired()
            .HasMaxLength(1000);

        builder.Property(x => x.CreatedAt)
            .IsRequired();

        builder.HasIndex(x => new { x.UserId, x.CreatedAt })
            .HasDatabaseName("IX_reputation_logs_user_id_created_at");

        builder.HasIndex(x => new { x.RegistrationId, x.ReasonType })
            .HasDatabaseName("IX_reputation_logs_registration_id_reason_type");

        builder.HasOne(x => x.User)
            .WithMany(u => u.ReputationLogs)
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Event)
            .WithMany()
            .HasForeignKey(x => x.EventId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasOne(x => x.Registration)
            .WithMany()
            .HasForeignKey(x => x.RegistrationId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
