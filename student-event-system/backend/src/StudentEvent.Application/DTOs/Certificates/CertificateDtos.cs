namespace StudentEvent.Application.DTOs.Certificates;

public record SubmitFeedbackRequest(
    int Rating,
    string? Comment,
    Dictionary<string, object>? SurveyAnswers,
    bool IsAnonymous = false);

public record FeedbackResultDto(
    Guid FeedbackId,
    Guid RegistrationId,
    int Rating,
    string? Comment,
    Guid CertificateId,
    string VerificationCode,
    DateTimeOffset IssuedAt,
    bool IsAnonymous = false);

public record RatingDistributionItemDto(
    int Rating,
    int Count,
    double Percentage);

public record SurveyOptionStatDto(
    string Answer,
    int Count,
    double Percentage);

public record SurveyQuestionSummaryDto(
    string QuestionKey,
    IReadOnlyList<SurveyOptionStatDto> Options);

public record FeedbackItemDto(
    Guid Id,
    int Rating,
    string? Comment,
    bool IsAnonymous,
    string StudentFullName,
    string? StudentCode,
    Dictionary<string, string> SurveyAnswers,
    DateTimeOffset CreatedAt);

public record EventFeedbackAnalyticsDto(
    Guid EventId,
    string EventTitle,
    int TotalAttended,
    int TotalFeedbacks,
    double ResponseRatePercent,
    double AverageRating,
    IReadOnlyList<RatingDistributionItemDto> RatingDistribution,
    IReadOnlyList<SurveyQuestionSummaryDto> SurveyBreakdown,
    IReadOnlyList<FeedbackItemDto> Feedbacks);

public record CertificateDto(
    Guid Id,
    Guid RegistrationId,
    Guid EventId,
    string EventTitle,
    string FacultyName,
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
    string FacultyName,
    DateTimeOffset EventStartTime,
    DateTimeOffset IssuedAt);

public record CertificateRenderModel(
    string VerificationCode,
    string StudentName,
    string StudentCode,
    string StudentFacultyName,
    string EventTitle,
    string OrganizingFacultyName,
    DateTimeOffset EventDate,
    DateTimeOffset IssuedAt,
    string VerifyUrl);
