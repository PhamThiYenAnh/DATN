using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class FeedbackConfiguration : IEntityTypeConfiguration<Feedback>
{
    public void Configure(EntityTypeBuilder<Feedback> builder)
    {
        builder.ToTable("feedbacks", table =>
        {
            table.HasCheckConstraint(
                "CK_feedbacks_rating",
                "\"Rating\" >= 1 AND \"Rating\" <= 5");
        });

        builder.HasKey(f => f.Id);

        builder.Property(f => f.Rating)
            .IsRequired();

        builder.Property(f => f.Comment)
            .HasMaxLength(2000);

        builder.Property(f => f.IsAnonymous)
            .IsRequired()
            .HasDefaultValue(false);

        // PostgreSQL native JSONB column for flexible event survey responses
        builder.Property(f => f.SurveyAnswers)
            .HasColumnType("jsonb");

        builder.HasIndex(f => f.RegistrationId)
            .IsUnique()
            .HasDatabaseName("UX_feedbacks_registration_id");

        builder.HasOne(f => f.Registration)
            .WithOne(r => r.Feedback)
            .HasForeignKey<Feedback>(f => f.RegistrationId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
