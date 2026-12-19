namespace StudentEvent.Application.DTOs.Certificates;

public record SubmitFeedbackRequest(
    int Rating,
    string? Comment,
    Dictionary<string, object>? SurveyAnswers);

public record FeedbackResultDto(
    Guid FeedbackId,
    Guid RegistrationId,
    int Rating,
    string? Comment,
    Guid CertificateId,
    string VerificationCode,
    DateTimeOffset IssuedAt);

public record CertificateDto(
    Guid Id,
    Guid RegistrationId,
    Guid EventId,
    string EventTitle,
    string OrganizationName,
    DateTimeOffset EventStartTime,
    string VerificationCode,
    string PdfUrl,
    DateTimeOffset IssuedAt);

public record PublicCertificateVerificationDto(
    bool IsValid,
    string VerificationCode,
    string StudentName,
    string? StudentCode,
    string EventTitle,
    string OrganizationName,
    DateTimeOffset EventStartTime,
    DateTimeOffset IssuedAt);

public record CertificateRenderModel(
    string VerificationCode,
    string StudentName,
    string StudentCode,
    string FacultyName,
    string EventTitle,
    string OrganizationName,
    DateTimeOffset EventDate,
    DateTimeOffset IssuedAt,
    string VerifyUrl);
