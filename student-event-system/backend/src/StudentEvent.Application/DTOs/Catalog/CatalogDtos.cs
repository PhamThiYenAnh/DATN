using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Catalog;

public record DrlCategoryDto(Guid Id, string Code, string Name, string? Description, int MaxPoints);

public record FacultyDto(Guid Id, string Code, string Name, string? Description);

public record OrganizationDto(Guid Id, string Code, string Name, string? Description, Guid? FacultyId);

public record NotificationDto(
    Guid Id,
    string Title,
    string Content,
    NotificationType Type,
    bool IsRead,
    string? ReferenceUrl,
    DateTimeOffset CreatedAt);
