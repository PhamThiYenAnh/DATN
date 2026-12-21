using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.Domain.Entities;

public class Event : BaseEntity
{
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string? PosterUrl { get; set; }

    public DateTimeOffset StartTime { get; set; }
    public DateTimeOffset EndTime { get; set; }
    public DateTimeOffset RegistrationDeadline { get; set; }

    public string LocationName { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public int CheckInRadiusMeters { get; set; } = 100;

    public int MaxCapacity { get; set; }
    public int RegisteredCount { get; set; }
    public int VipCapacity { get; set; } = 0;
    public EventPermission ManagerPermissions { get; set; } = EventPermission.AllManagerDefault;
    public int DrlPoints { get; set; }
    public EventStatus Status { get; set; } = EventStatus.Draft;
    public bool RequireCheckOut { get; set; }
    public string HmacSecretKey { get; set; } = string.Empty;
    public string? RejectionReason { get; set; }
    public bool Reminder24hSent { get; set; }
    public bool Reminder1hSent { get; set; }

    public Guid FacultyId { get; set; }
    public Faculty Faculty { get; set; } = null!;

    public Guid DrlCategoryId { get; set; }
    public DrlCategory DrlCategory { get; set; } = null!;

    public Guid? SemesterId { get; set; }
    public Semester? Semester { get; set; }

    public Guid CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;

    public Guid ManagerUserId { get; set; }
    public User ManagerUser { get; set; } = null!;

    public ICollection<Registration> Registrations { get; set; } = new List<Registration>();
    public ICollection<EventApprovalLog> ApprovalLogs { get; set; } = new List<EventApprovalLog>();
    public ICollection<EventScannerAssignment> ScannerAssignments { get; set; } = new List<EventScannerAssignment>();
    public ICollection<EventVipGuest> VipGuests { get; set; } = new List<EventVipGuest>();
    public ICollection<EventStaffAssignment> StaffAssignments { get; set; } = new List<EventStaffAssignment>();

    public bool HasAvailableSlot() => RegisteredCount < MaxCapacity;

    public void IncrementRegisteredCount()
    {
        if (RegisteredCount >= MaxCapacity)
        {
            throw new ConflictException("Sự kiện đã đạt số lượng đăng ký tối đa.", "EVENT_FULL");
        }

        RegisteredCount++;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void DecrementRegisteredCount()
    {
        if (RegisteredCount > 0)
        {
            RegisteredCount--;
            UpdatedAt = DateTimeOffset.UtcNow;
        }
    }
}
