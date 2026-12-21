using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.DTOs.Appeals;

public record UploadEvidenceResultDto(string EvidenceUrl);

public record CreateAbsenceAppealRequest(
    string Reason,
    string EvidenceUrl);

public record ApproveAppealRequest(string? ReviewNote = null);

public record RejectAppealRequest(string ReviewNote);

public record AbsenceAppealDto(
    Guid Id,
    Guid RegistrationId,
    Guid EventId,
    string EventTitle,
    DateTimeOffset EventStartTime,
    DateTimeOffset EventEndTime,
    string EventFacultyName,
    Guid StudentId,
    string? StudentCode,
    string StudentName,
    string StudentEmail,
    string? FacultyName,
    string Reason,
    string EvidenceUrl,
    AppealStatus Status,
    int DeductedPointsToRefund,
    Guid? ReviewedByUserId,
    string? ReviewedByName,
    string? ReviewNote,
    DateTimeOffset? ReviewedAt,
    DateTimeOffset CreatedAt);
