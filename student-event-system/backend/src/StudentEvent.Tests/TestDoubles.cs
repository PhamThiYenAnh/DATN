using System.Collections.Concurrent;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Certificates;
using StudentEvent.Application.DTOs.Drl;

namespace StudentEvent.Tests;

internal sealed class FakeDateTimeProvider : IDateTimeProvider
{
    public DateTimeOffset UtcNow { get; set; }

    public FakeDateTimeProvider(DateTimeOffset? initial = null)
    {
        UtcNow = initial ?? new DateTimeOffset(2026, 6, 15, 8, 0, 0, TimeSpan.Zero);
    }
}

internal sealed class RecordingEmailService : IEmailService
{
    public ConcurrentBag<(string ToEmail, string Subject, string HtmlBody)> SentEmails { get; } = new();

    public Task SendAsync(
        string toEmail,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken = default)
    {
        SentEmails.Add((toEmail, subject, htmlBody));
        return Task.CompletedTask;
    }
}

internal sealed class NoOpBackgroundJobScheduler : IBackgroundJobScheduler
{
    public List<Guid> EnqueuedCertificates { get; } = new();

    public void ScheduleEventReminder(Guid eventId, DateTimeOffset runAtUtc)
    {
    }

    public void EnqueueCertificateGeneration(Guid registrationId) =>
        EnqueuedCertificates.Add(registrationId);
}

internal sealed class StubCertificatePdfService : ICertificatePdfService
{
    public Task<(string RelativeUrl, byte[] PdfBytes)> GenerateAndSaveAsync(
        CertificateRenderModel model,
        CancellationToken cancellationToken = default)
    {
        var bytes = System.Text.Encoding.UTF8.GetBytes($"%PDF-FAKE:{model.VerificationCode}:{model.VerifyUrl}");
        return Task.FromResult(($"/uploads/certificates/{model.VerificationCode}.pdf", bytes));
    }
}

internal sealed class InMemoryFileStorageService : IFileStorageService
{
    private readonly Dictionary<string, byte[]> _files = new(StringComparer.OrdinalIgnoreCase);

    public async Task<string> SaveFileAsync(
        Stream content,
        string fileName,
        string subFolder,
        CancellationToken cancellationToken = default)
    {
        using var ms = new MemoryStream();
        await content.CopyToAsync(ms, cancellationToken);
        var url = $"/uploads/{subFolder}/{fileName}";
        _files[url] = ms.ToArray();
        return url;
    }

    public Task<byte[]?> ReadFileAsync(string relativeUrl, CancellationToken cancellationToken = default) =>
        Task.FromResult(_files.TryGetValue(relativeUrl, out var bytes) ? bytes : null);
}

internal sealed class StubExcelExportService : IExcelExportService
{
    public byte[] ExportDrlReport(
        string sheetName,
        IReadOnlyList<DrlExportRowDto> rows,
        IReadOnlyList<VipGuestExportRowDto>? vipGuests = null) =>
        System.Text.Encoding.UTF8.GetBytes($"XLSX:{sheetName}:{rows.Count}:{vipGuests?.Count ?? 0}");

    public byte[] ExportUniversityDrlReport(
        IReadOnlyList<StudentEvent.Application.DTOs.Catalog.DrlCategoryDto> categories,
        IReadOnlyList<DrlStudentSummaryExportRowDto> summaryRows,
        IReadOnlyList<DrlExportRowDto> detailRows) =>
        System.Text.Encoding.UTF8.GetBytes($"XLSX-UNI:{summaryRows.Count}:{detailRows.Count}");

    public byte[] GenerateStudentImportTemplate() =>
        System.Text.Encoding.UTF8.GetBytes("XLSX-TEMPLATE");

    public IReadOnlyList<StudentEvent.Application.DTOs.Admin.StudentImportRowDto> ParseStudentImportExcel(Stream excelStream) =>
        Array.Empty<StudentEvent.Application.DTOs.Admin.StudentImportRowDto>();
}
