using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class FacultyFollowerConfiguration : IEntityTypeConfiguration<FacultyFollower>
{
    public void Configure(EntityTypeBuilder<FacultyFollower> builder)
    {
        builder.ToTable("faculty_followers");

        builder.HasKey(f => f.Id);

        builder.HasIndex(f => new { f.FacultyId, f.StudentId })
            .IsUnique()
            .HasDatabaseName("UX_faculty_followers_faculty_student");

        builder.HasIndex(f => f.StudentId)
            .HasDatabaseName("IX_faculty_followers_student_id");

        builder.HasOne(f => f.Faculty)
            .WithMany(fac => fac.Followers)
            .HasForeignKey(f => f.FacultyId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(f => f.Student)
            .WithMany()
            .HasForeignKey(f => f.StudentId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
