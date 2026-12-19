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

        builder.HasIndex(c => c.RegistrationId)
            .IsUnique()
            .HasDatabaseName("UX_check_ins_registration_id");

        builder.HasOne(c => c.Registration)
            .WithOne(r => r.CheckIn)
            .HasForeignKey<CheckIn>(c => c.RegistrationId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
