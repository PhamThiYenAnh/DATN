using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Drl;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IDrlService
{
    Task<DrlSummaryDto> GetMySummaryAsync(Guid studentId, CancellationToken cancellationToken = default);
    Task<(byte[] FileBytes, string FileName)> ExportEventDrlExcelAsync(Guid eventId, CancellationToken cancellationToken = default);
    Task<(byte[] FileBytes, string FileName)> ExportAllDrlExcelAsync(CancellationToken cancellationToken = default);
}

public class DrlService : IDrlService
{
    private readonly IDrlQueryRepository _drlRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IExcelExportService _excelExportService;

    public DrlService(
        IDrlQueryRepository drlRepository,
        IEventRepository eventRepository,
        IExcelExportService excelExportService)
    {
        _drlRepository = drlRepository;
        _eventRepository = eventRepository;
        _excelExportService = excelExportService;
    }

    public async Task<DrlSummaryDto> GetMySummaryAsync(Guid studentId, CancellationToken cancellationToken = default)
    {
        var categories = await _drlRepository.GetAllCategoriesAsync(cancellationToken);
        var attended = await _drlRepository.GetAttendedByStudentAsync(studentId, cancellationToken);

        var pointsByCategory = attended
            .GroupBy(r => r.Event.DrlCategoryId)
            .ToDictionary(g => g.Key, g => g.Sum(r => r.Event.DrlPoints));

        var categoryProgress = categories
            .OrderBy(c => c.Code)
            .Select(c =>
            {
                var rawPoints = pointsByCategory.GetValueOrDefault(c.Id, 0);
                var cappedPoints = Math.Min(c.MaxPoints, rawPoints);
                return new DrlCategoryProgressDto(c.Id, c.Code, c.Name, cappedPoints, c.MaxPoints);
            })
            .ToList();

        var attendedDtos = attended
            .OrderByDescending(r => r.Event.StartTime)
            .Select(r => new DrlAttendedEventDto(
                r.EventId,
                r.Event.Title,
                r.Event.Organization?.Name ?? string.Empty,
                r.Event.DrlCategory?.Code ?? string.Empty,
                r.Event.DrlCategory?.Name ?? string.Empty,
                r.Event.DrlPoints,
                r.Event.StartTime,
                r.CheckIn?.CheckInTime,
                r.CheckIn?.CheckOutTime,
                r.Feedback is not null,
                r.Certificate?.Id,
                r.Certificate?.VerificationCode))
            .ToList();

        var totalPoints = categoryProgress.Sum(c => c.EarnedPoints);
        return new DrlSummaryDto(totalPoints, categoryProgress, attendedDtos);
    }

    public async Task<(byte[] FileBytes, string FileName)> ExportEventDrlExcelAsync(
        Guid eventId,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        var attended = await _drlRepository.GetAttendedForExportAsync(eventId, cancellationToken);
        var rows = MapExportRows(attended);
        var bytes = _excelExportService.ExportDrlReport("BangDiemRenLuyen", rows);
        var safeTitle = new string(ev.Title.Where(ch => char.IsLetterOrDigit(ch) || ch == '-' || ch == '_').Take(32).ToArray());
        return (bytes, $"DRL_{safeTitle}_{DateTimeOffset.UtcNow:yyyyMMdd}.xlsx");
    }

    public async Task<(byte[] FileBytes, string FileName)> ExportAllDrlExcelAsync(CancellationToken cancellationToken = default)
    {
        var attended = await _drlRepository.GetAttendedForExportAsync(null, cancellationToken);
        var rows = MapExportRows(attended);
        var bytes = _excelExportService.ExportDrlReport("TongHopDRL_ToanTruong", rows);
        return (bytes, $"DRL_ToanTruong_{DateTimeOffset.UtcNow:yyyyMMdd}.xlsx");
    }

    private static IReadOnlyList<DrlExportRowDto> MapExportRows(IReadOnlyList<Domain.Entities.Registration> attended) =>
        attended.Select(r => new DrlExportRowDto(
            r.Student?.StudentCode ?? "N/A",
            r.Student?.FullName ?? string.Empty,
            r.Student?.Faculty?.Name ?? "Chưa phân khoa",
            r.Event?.Title ?? string.Empty,
            r.Event?.DrlCategory is not null
                ? $"{r.Event.DrlCategory.Code} - {r.Event.DrlCategory.Name}"
                : string.Empty,
            r.Event?.DrlPoints ?? 0,
            r.CheckIn?.CheckInTime,
            r.CheckIn?.CheckOutTime)).ToList();
}
