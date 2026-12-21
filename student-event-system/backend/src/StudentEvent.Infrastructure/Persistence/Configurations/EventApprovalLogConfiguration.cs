using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Infrastructure.Persistence.Configurations;

public class EventApprovalLogConfiguration : IEntityTypeConfiguration<EventApprovalLog>
{
    public void Configure(EntityTypeBuilder<EventApprovalLog> builder)
    {
        builder.ToTable("event_approval_logs");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Action)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(x => x.Note)
            .HasMaxLength(1000);

        builder.Property(x => x.CreatedAt)
            .IsRequired();

        builder.HasIndex(x => new { x.EventId, x.CreatedAt })
            .HasDatabaseName("IX_event_approval_logs_event_id_created_at");

        builder.HasIndex(x => x.ActorUserId)
            .HasDatabaseName("IX_event_approval_logs_actor_user_id");

        builder.HasOne(x => x.Event)
            .WithMany(e => e.ApprovalLogs)
            .HasForeignKey(x => x.EventId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.ActorUser)
            .WithMany()
            .HasForeignKey(x => x.ActorUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
