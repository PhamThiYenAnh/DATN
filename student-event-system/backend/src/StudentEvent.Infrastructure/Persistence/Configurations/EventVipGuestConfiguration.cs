using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class EventVipGuestConfiguration : IEntityTypeConfiguration<EventVipGuest>
{
    public void Configure(EntityTypeBuilder<EventVipGuest> builder)
    {
        builder.ToTable("event_vip_guests");

        builder.HasKey(v => v.Id);

        builder.Property(v => v.FullName)
            .IsRequired()
            .HasMaxLength(150);

        builder.Property(v => v.TitleOrOrganization)
            .IsRequired()
            .HasMaxLength(200);

        builder.Property(v => v.Email)
            .HasMaxLength(150);

        builder.Property(v => v.PhoneNumber)
            .HasMaxLength(30);

        builder.Property(v => v.SeatLabel)
            .IsRequired()
            .HasMaxLength(50);

        builder.Property(v => v.ReceptionNote)
            .HasMaxLength(300);

        builder.Property(v => v.TicketCode)
            .IsRequired()
            .HasMaxLength(64);

        builder.Property(v => v.Status)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32)
            .HasDefaultValue(VipGuestStatus.Invited);

        builder.HasIndex(v => v.TicketCode)
            .IsUnique()
            .HasDatabaseName("UX_event_vip_guests_ticket_code");

        builder.HasIndex(v => new { v.EventId, v.Status })
            .HasDatabaseName("IX_event_vip_guests_event_status");

        builder.HasOne(v => v.Event)
            .WithMany(e => e.VipGuests)
            .HasForeignKey(v => v.EventId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(v => v.VerifiedByUser)
            .WithMany()
            .HasForeignKey(v => v.VerifiedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(v => v.CreatedByUser)
            .WithMany()
            .HasForeignKey(v => v.CreatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
