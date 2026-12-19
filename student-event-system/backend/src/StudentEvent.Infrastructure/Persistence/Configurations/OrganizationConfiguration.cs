using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class OrganizationConfiguration : IEntityTypeConfiguration<Organization>
{
    public void Configure(EntityTypeBuilder<Organization> builder)
    {
        builder.ToTable("organizations");

        builder.HasKey(o => o.Id);

        builder.Property(o => o.Code)
            .IsRequired()
            .HasMaxLength(50);

        builder.Property(o => o.Name)
            .IsRequired()
            .HasMaxLength(200);

        builder.Property(o => o.Description)
            .HasMaxLength(2000);

        builder.Property(o => o.LogoUrl)
            .HasMaxLength(500);

        builder.Property(o => o.ContactEmail)
            .HasMaxLength(256);

        builder.Property(o => o.IsActive)
            .HasDefaultValue(true);

        builder.HasIndex(o => o.Code)
            .IsUnique()
            .HasDatabaseName("UX_organizations_code");

        builder.HasOne(o => o.Faculty)
            .WithMany(f => f.Organizations)
            .HasForeignKey(o => o.FacultyId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
