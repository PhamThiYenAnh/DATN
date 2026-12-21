using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Application.DTOs.Drl;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IDrlService
{
    Task<DrlSummaryDto> GetMySummaryAsync(
        Guid studentId,
        Guid? semesterId = null,
        CancellationToken cancellationToken = default);

    Task<(byte[] FileBytes, string FileName)> ExportEventDrlExcelAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<(byte[] FileBytes, string FileName)> ExportAllDrlExcelAsync(
        Guid? semesterId = null,
        Guid? facultyId = null,
        CancellationToken cancellationToken = default);
}

public class DrlService : IDrlService
{
    private readonly IDrlQueryRepository _drlRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IUserRepository _userRepository;
    private readonly IExcelExportService _excelExportService;
    private readonly IEventPermissionService? _permissionService;
    private readonly IEventVipGuestRepository? _vipGuestRepository;

    public DrlService(
        IDrlQueryRepository drlRepository,
        IEventRepository eventRepository,
        IUserRepository userRepository,
        IExcelExportService excelExportService,
        IEventPermissionService? permissionService = null,
        IEventVipGuestRepository? vipGuestRepository = null)
    {
        _drlRepository = drlRepository;
        _eventRepository = eventRepository;
        _userRepository = userRepository;
        _excelExportService = excelExportService;
        _permissionService = permissionService;
        _vipGuestRepository = vipGuestRepository;
    }

    public async Task<DrlSummaryDto> GetMySummaryAsync(
        Guid studentId,
        Guid? semesterId = null,
        CancellationToken cancellationToken = default)
    {
        var categories = await _drlRepository.GetAllCategoriesAsync(cancellationToken);
        var semesters = await _drlRepository.GetAllSemestersAsync(cancellationToken);

        Semester? selectedSemester = null;
        if (semesterId.HasValue)
        {
            selectedSemester = semesters.FirstOrDefault(s => s.Id == semesterId.Value)
                ?? throw new NotFoundException("Không tìm thấy học kỳ được chọn.", "SEMESTER_NOT_FOUND");
        }
        else if (semesters.Count > 0)
        {
            selectedSemester = semesters.FirstOrDefault(s => s.IsCurrent) ?? semesters[0];
        }

        var attended = await _drlRepository.GetAttendedByStudentAsync(
            studentId,
            selectedSemester?.Id,
            cancellationToken);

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
                r.Event.Faculty?.Name ?? string.Empty,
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

        var semesterDtos = semesters
            .Select(MapSemester)
            .ToList();

        var totalPoints = categoryProgress.Sum(c => c.EarnedPoints);
        return new DrlSummaryDto(
            totalPoints,
            categoryProgress,
            attendedDtos,
            selectedSemester is null ? null : MapSemester(selectedSemester),
            semesterDtos);
    }

    public async Task<(byte[] FileBytes, string FileName)> ExportEventDrlExcelAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        if (_permissionService is not null)
        {
            await _permissionService.EnsurePermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.ManageRegistrationsAndAppeals,
                "Bạn không có quyền xuất bảng điểm rèn luyện cho sự kiện này.",
                "FORBIDDEN_EVENT",
                cancellationToken);
        }
        else
        {
            await EventOwnershipHelper.EnsureCanManageEventAsync(
                ev,
                actorUserId,
                actorRole,
                _userRepository,
                "Bạn không có quyền xuất bảng điểm rèn luyện cho sự kiện thuộc Chủ nhiệm khác.",
                "FORBIDDEN_EVENT",
                cancellationToken);
        }

        var attended = await _drlRepository.GetAttendedForExportAsync(eventId, null, null, cancellationToken);
        var rows = MapExportRows(attended);

        IReadOnlyList<VipGuestExportRowDto> vipRows = Array.Empty<VipGuestExportRowDto>();
        if (_vipGuestRepository is not null)
        {
            var vipGuests = await _vipGuestRepository.GetByEventIdAsync(eventId, cancellationToken);
            vipRows = vipGuests.Select(v => new VipGuestExportRowDto(
                v.TicketCode,
                v.FullName,
                v.TitleOrOrganization,
                v.SeatLabel,
                v.Status switch
                {
                    VipGuestStatus.Invited => "Đã mời",
                    VipGuestStatus.CheckedIn => "Đã Check-in",
                    VipGuestStatus.CheckedOut => "Đã Check-out",
                    VipGuestStatus.Cancelled => "Đã hủy",
                    _ => v.Status.ToString()
                },
                v.CheckInTime,
                v.CheckOutTime,
                v.VerifiedByUser?.FullName,
                v.ReceptionNote)).ToList();
        }

        var bytes = _excelExportService.ExportDrlReport("BangDiemRenLuyen", rows, vipRows);
        var safeTitle = new string(ev.Title.Where(ch => ch <= 127 && (char.IsLetterOrDigit(ch) || ch == '-' || ch == '_')).Take(32).ToArray());
        if (string.IsNullOrWhiteSpace(safeTitle))
        {
            safeTitle = "Event";
        }
        return (bytes, $"DRL_{safeTitle}_{DateTimeOffset.UtcNow:yyyyMMdd}.xlsx");
    }

    public async Task<(byte[] FileBytes, string FileName)> ExportAllDrlExcelAsync(
        Guid? semesterId = null,
        Guid? facultyId = null,
        CancellationToken cancellationToken = default)
    {
        var categories = (await _drlRepository.GetAllCategoriesAsync(cancellationToken))
            .OrderBy(c => c.Code)
            .ToList();

        var semesters = await _drlRepository.GetAllSemestersAsync(cancellationToken);
        Semester? selectedSemester = null;
        if (semesterId.HasValue)
        {
            selectedSemester = semesters.FirstOrDefault(s => s.Id == semesterId.Value)
                ?? throw new NotFoundException("Không tìm thấy học kỳ được chọn.", "SEMESTER_NOT_FOUND");
        }

        var attended = await _drlRepository.GetAttendedForExportAsync(
            eventId: null,
            semesterId: selectedSemester?.Id,
            facultyId: facultyId,
            cancellationToken: cancellationToken);

        var categoryDtos = categories
            .Select(c => new DrlCategoryDto(c.Id, c.Code, c.Name, c.Description, c.MaxPoints))
            .ToList();

        var summaryRows = attended
            .GroupBy(r => r.StudentId)
            .Select(group =>
            {
                var student = group.First().Student;
                var categoryMap = new Dictionary<Guid, int>();
                var total = 0;

                foreach (var cat in categories)
                {
                    var rawSum = group
                        .Where(r => r.Event.DrlCategoryId == cat.Id)
                        .Sum(r => r.Event.DrlPoints);
                    var capped = Math.Min(cat.MaxPoints, rawSum);
                    categoryMap[cat.Id] = capped;
                    total += capped;
                }

                return new DrlStudentSummaryExportRowDto(
                    student?.StudentCode ?? "N/A",
                    student?.FullName ?? string.Empty,
                    student?.Faculty?.Name ?? "Chưa phân khoa",
                    categoryMap,
                    total);
            })
            .OrderBy(s => s.FacultyName)
            .ThenBy(s => s.StudentCode)
            .ToList();

        var detailRows = MapExportRows(attended);

        var bytes = _excelExportService.ExportUniversityDrlReport(categoryDtos, summaryRows, detailRows);
        var semSuffix = selectedSemester is not null ? $"_{selectedSemester.Code}" : string.Empty;
        return (bytes, $"DRL_ToanTruong_DNU{semSuffix}_{DateTimeOffset.UtcNow:yyyyMMdd}.xlsx");
    }

    private static SemesterDto MapSemester(Semester s) => new(
        s.Id,
        s.Code,
        s.Name,
        s.StartDate,
        s.EndDate,
        s.IsCurrent,
        s.IsLocked);

    private static IReadOnlyList<DrlExportRowDto> MapExportRows(IReadOnlyList<Registration> attended) =>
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
            r.CheckIn?.CheckOutTime,
            r.Tier,
            r.SeatLabel)).ToList();
}
