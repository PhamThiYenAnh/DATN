using StudentEvent.Application.DTOs.Events;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Permissions;

public record EventManagerPermissionDto(
    Guid UserId,
    string FullName,
    string Email,
    string? StaffCode,
    string? FacultyName,
    IReadOnlyList<string> Permissions);

public record EventStaffPermissionDto(
    Guid Id,
    Guid UserId,
    string FullName,
    string Email,
    string? StudentCode,
    UserRole BaseRole,
    string? FacultyName,
    string RoleLabel,
    IReadOnlyList<string> Permissions,
    Guid AssignedByUserId,
    string AssignedByName,
    DateTimeOffset CreatedAt,
    DateTimeOffset? UpdatedAt);

public record EventPermissionsOverviewDto(
    Guid EventId,
    string EventTitle,
    EventManagerPermissionDto Manager,
    IReadOnlyList<EventStaffPermissionDto> StaffAssignments,
    IReadOnlyList<string> MyEffectivePermissions,
    bool CanEditManagerPermissions,
    bool CanManageStaffPermissions);

public record UpdateEventManagerPermissionsRequest(
    Guid? ManagerUserId,
    IReadOnlyList<string> Permissions);

public record UpsertEventStaffPermissionRequest(
    Guid UserId,
    string RoleLabel,
    IReadOnlyList<string> Permissions);

public record PermissionUserLookupDto(
    Guid Id,
    string FullName,
    string Email,
    string? StudentCode,
    UserRole Role,
    string? FacultyName);

public record ScopedEventSummaryDto(
    EventSummaryDto Event,
    bool IsManager,
    string? StaffRoleLabel,
    IReadOnlyList<string> MyEffectivePermissions);
