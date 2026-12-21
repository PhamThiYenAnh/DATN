using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class SemesterConfiguration : IEntityTypeConfiguration<Semester>
{
    public void Configure(EntityTypeBuilder<Semester> builder)
    {
        builder.ToTable("semesters", table =>
        {
            table.HasCheckConstraint(
                "CK_semesters_date_range",
                "\"EndDate\" > \"StartDate\"");
        });

        builder.HasKey(s => s.Id);

        builder.Property(s => s.Code)
            .IsRequired()
            .HasMaxLength(32);

        builder.Property(s => s.Name)
            .IsRequired()
            .HasMaxLength(200);

        builder.Property(s => s.StartDate)
            .IsRequired();

        builder.Property(s => s.EndDate)
            .IsRequired();

        builder.Property(s => s.IsCurrent)
            .HasDefaultValue(false);

        builder.Property(s => s.IsLocked)
            .HasDefaultValue(false);

        builder.HasIndex(s => s.Code)
            .IsUnique()
            .HasDatabaseName("UX_semesters_code");

        // Guarantees at most one semester is marked as IsCurrent = true in PostgreSQL
        builder.HasIndex(s => s.IsCurrent)
            .IsUnique()
            .HasFilter("\"IsCurrent\" = TRUE")
            .HasDatabaseName("UX_semesters_is_current_true");
    }
}
