using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class CertificateConfiguration : IEntityTypeConfiguration<Certificate>
{
    public void Configure(EntityTypeBuilder<Certificate> builder)
    {
        builder.ToTable("certificates");

        builder.HasKey(c => c.Id);

        builder.Property(c => c.VerificationCode)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(c => c.PdfUrl)
            .IsRequired()
            .HasMaxLength(500);

        builder.Property(c => c.IssuedAt)
            .IsRequired();

        builder.HasIndex(c => c.RegistrationId)
            .IsUnique()
            .HasDatabaseName("UX_certificates_registration_id");

        builder.HasIndex(c => c.VerificationCode)
            .IsUnique()
            .HasDatabaseName("UX_certificates_verification_code");

        builder.HasOne(c => c.Registration)
            .WithOne(r => r.Certificate)
            .HasForeignKey<Certificate>(c => c.RegistrationId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
