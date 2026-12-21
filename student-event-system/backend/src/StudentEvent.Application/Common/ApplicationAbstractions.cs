namespace StudentEvent.Application.Common;

public interface IDateTimeProvider
{
    DateTimeOffset UtcNow { get; }
}

public interface IPasswordHasher
{
    string Hash(string plainPassword);
    bool Verify(string plainPassword, string passwordHash);
}

public interface IJwtTokenGenerator
{
    (string Token, DateTimeOffset ExpiresAt) GenerateToken(StudentEvent.Domain.Entities.User user);
}

public interface IBackgroundJobScheduler
{
    void ScheduleEventReminder(Guid eventId, DateTimeOffset runAtUtc);
    void EnqueueCertificateGeneration(Guid registrationId);
}

public interface IFileStorageService
{
    Task<string> SaveFileAsync(
        Stream content,
        string fileName,
        string subFolder,
        CancellationToken cancellationToken = default);

    Task<byte[]?> ReadFileAsync(string relativeUrl, CancellationToken cancellationToken = default);
}

public interface IEmailService
{
    Task SendAsync(
        string toEmail,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken = default);
}

public interface IExcelExportService
{
    byte[] ExportDrlReport(
        string sheetName,
        IReadOnlyList<DTOs.Drl.DrlExportRowDto> rows,
        IReadOnlyList<DTOs.Drl.VipGuestExportRowDto>? vipGuests = null);

    byte[] ExportUniversityDrlReport(
        IReadOnlyList<DTOs.Catalog.DrlCategoryDto> categories,
        IReadOnlyList<DTOs.Drl.DrlStudentSummaryExportRowDto> summaryRows,
        IReadOnlyList<DTOs.Drl.DrlExportRowDto> detailRows);

    byte[] GenerateStudentImportTemplate();

    IReadOnlyList<DTOs.Admin.StudentImportRowDto> ParseStudentImportExcel(Stream excelStream);
}

public interface ICertificatePdfService
{
    Task<(string RelativeUrl, byte[] PdfBytes)> GenerateAndSaveAsync(
        DTOs.Certificates.CertificateRenderModel model,
        CancellationToken cancellationToken = default);
}
