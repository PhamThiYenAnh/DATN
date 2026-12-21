using StudentEvent.Application.DTOs.Catalog;

namespace StudentEvent.Application.DTOs.Drl;

public record DrlCategoryProgressDto(
    Guid CategoryId,
    string CategoryCode,
    string CategoryName,
    int EarnedPoints,
    int MaxPoints);

public record DrlAttendedEventDto(
    Guid EventId,
    string EventTitle,
    string FacultyName,
    string CategoryCode,
    string CategoryName,
    int DrlPoints,
    DateTimeOffset StartTime,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime,
    bool HasFeedback,
    Guid? CertificateId,
    string? CertificateVerificationCode);

public record DrlSummaryDto(
    int TotalPoints,
    IReadOnlyList<DrlCategoryProgressDto> Categories,
    IReadOnlyList<DrlAttendedEventDto> AttendedEvents,
    SemesterDto? SelectedSemester = null,
    IReadOnlyList<SemesterDto>? Semesters = null);

public record DrlExportRowDto(
    string StudentCode,
    string FullName,
    string FacultyName,
    string EventTitle,
    string DrlCategoryName,
    int DrlPoints,
    DateTimeOffset? CheckInTime,
    DateTimeOffset? CheckOutTime);

public record DrlStudentSummaryExportRowDto(
    string StudentCode,
    string FullName,
    string FacultyName,
    IReadOnlyDictionary<Guid, int> CategoryPoints,
    int TotalPoints);
