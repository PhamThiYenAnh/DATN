using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("users", table =>
        {
            table.HasCheckConstraint(
                "CK_users_reputation_score",
                "\"ReputationScore\" >= 0 AND \"ReputationScore\" <= 100");
        });

        builder.HasKey(u => u.Id);

        builder.Property(u => u.StudentCode)
            .HasMaxLength(32);

        builder.Property(u => u.Email)
            .IsRequired()
            .HasMaxLength(256);

        builder.Property(u => u.PasswordHash)
            .IsRequired()
            .HasMaxLength(512);

        builder.Property(u => u.FullName)
            .IsRequired()
            .HasMaxLength(150);

        builder.Property(u => u.PhoneNumber)
            .HasMaxLength(25);

        builder.Property(u => u.AvatarUrl)
            .HasMaxLength(500);

        builder.Property(u => u.Role)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(u => u.ReputationScore)
            .IsRequired()
            .HasDefaultValue(100);

        builder.Property(u => u.IsActive)
            .HasDefaultValue(true);

        builder.HasIndex(u => u.Email)
            .IsUnique()
            .HasDatabaseName("UX_users_email");

        // Filtered unique index so Admin/Organizer without StudentCode (NULL) do not conflict
        builder.HasIndex(u => u.StudentCode)
            .IsUnique()
            .HasFilter("\"StudentCode\" IS NOT NULL")
            .HasDatabaseName("UX_users_student_code");

        builder.HasOne(u => u.Faculty)
            .WithMany(f => f.Users)
            .HasForeignKey(u => u.FacultyId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasOne(u => u.Organization)
            .WithMany(o => o.Organizers)
            .HasForeignKey(u => u.OrganizationId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
