using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class DrlCategoryConfiguration : IEntityTypeConfiguration<DrlCategory>
{
    public void Configure(EntityTypeBuilder<DrlCategory> builder)
    {
        builder.ToTable("drl_categories", table =>
        {
            table.HasCheckConstraint("CK_drl_categories_max_points", "\"MaxPoints\" > 0");
        });

        builder.HasKey(c => c.Id);

        builder.Property(c => c.Code)
            .IsRequired()
            .HasMaxLength(32);

        builder.Property(c => c.Name)
            .IsRequired()
            .HasMaxLength(250);

        builder.Property(c => c.Description)
            .HasMaxLength(1000);

        builder.Property(c => c.MaxPoints)
            .IsRequired();

        builder.HasIndex(c => c.Code)
            .IsUnique()
            .HasDatabaseName("UX_drl_categories_code");
    }
}
