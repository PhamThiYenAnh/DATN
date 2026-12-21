using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface ICatalogService
{
    Task<IReadOnlyList<DrlCategoryDto>> GetDrlCategoriesAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<FacultyDto>> GetFacultiesAsync(CancellationToken cancellationToken = default);
    Task<FacultyProfileDto> GetFacultyProfileAsync(
        Guid facultyId,
        Guid? currentUserId = null,
        CancellationToken cancellationToken = default);
    Task<FacultyFollowResultDto> FollowFacultyAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default);
    Task<FacultyFollowResultDto> UnfollowFacultyAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SemesterDto>> GetSemestersAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<NotificationDto>> GetMyNotificationsAsync(Guid userId, CancellationToken cancellationToken = default);
    Task MarkNotificationReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default);
    Task MarkAllNotificationsReadAsync(Guid userId, CancellationToken cancellationToken = default);
}

public class CatalogService : ICatalogService
{
    private readonly IRepository<DrlCategory> _drlCategoryRepository;
    private readonly IFacultyRepository _facultyRepository;
    private readonly IFacultyFollowerRepository _followerRepository;
    private readonly ISemesterRepository _semesterRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _clock;

    public CatalogService(
        IRepository<DrlCategory> drlCategoryRepository,
        IFacultyRepository facultyRepository,
        IFacultyFollowerRepository followerRepository,
        ISemesterRepository semesterRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IDateTimeProvider clock)
    {
        _drlCategoryRepository = drlCategoryRepository;
        _facultyRepository = facultyRepository;
        _followerRepository = followerRepository;
        _semesterRepository = semesterRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task<IReadOnlyList<DrlCategoryDto>> GetDrlCategoriesAsync(CancellationToken cancellationToken = default)
    {
        var items = await _drlCategoryRepository.ListAllAsync(cancellationToken);
        return items
            .OrderBy(c => c.Code)
            .Select(c => new DrlCategoryDto(c.Id, c.Code, c.Name, c.Description, c.MaxPoints))
            .ToList();
    }

    public async Task<IReadOnlyList<FacultyDto>> GetFacultiesAsync(CancellationToken cancellationToken = default)
    {
        var items = await _facultyRepository.ListActiveOrderedAsync(cancellationToken);
        return items
            .Select(f => new FacultyDto(f.Id, f.Code, f.Name, f.Description, f.ContactEmail, f.IsActive))
            .ToList();
    }

    public async Task<FacultyProfileDto> GetFacultyProfileAsync(
        Guid facultyId,
        Guid? currentUserId = null,
        CancellationToken cancellationToken = default)
    {
        var faculty = await _facultyRepository.GetByIdAsync(facultyId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị tổ chức.", "FACULTY_NOT_FOUND");

        var stats = await _followerRepository.GetFacultyStatsAsync(
            facultyId,
            _clock.UtcNow,
            cancellationToken);

        var followerCount = await _followerRepository.CountFollowersAsync(facultyId, cancellationToken);
        var isFollowedByMe = currentUserId.HasValue &&
            await _followerRepository.IsFollowingAsync(facultyId, currentUserId.Value, cancellationToken);

        return new FacultyProfileDto(
            faculty.Id,
            faculty.Code,
            faculty.Name,
            faculty.Description,
            faculty.ContactEmail,
            stats.TotalOrganizedEvents,
            stats.TotalAttendedStudents,
            stats.AverageRating,
            stats.TotalFeedbacks,
            followerCount,
            isFollowedByMe,
            stats.UpcomingEvents.Select(MapPublicEventSummary).ToList(),
            stats.CompletedEvents.Select(MapPublicEventSummary).ToList());
    }

    public async Task<FacultyFollowResultDto> FollowFacultyAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        var faculty = await _facultyRepository.GetByIdAsync(facultyId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị tổ chức.", "FACULTY_NOT_FOUND");

        if (!faculty.IsActive)
        {
            throw new ConflictException("Khoa / Đơn vị này hiện đang tạm ngừng hoạt động.", "FACULTY_INACTIVE");
        }

        var existing = await _followerRepository.GetAsync(facultyId, studentId, cancellationToken);
        if (existing is null)
        {
            await _followerRepository.AddAsync(new FacultyFollower
            {
                FacultyId = facultyId,
                StudentId = studentId,
                CreatedAt = _clock.UtcNow
            }, cancellationToken);
            await _unitOfWork.SaveChangesAsync(cancellationToken);
        }

        var count = await _followerRepository.CountFollowersAsync(facultyId, cancellationToken);
        return new FacultyFollowResultDto(facultyId, IsFollowed: true, FollowerCount: count);
    }

    public async Task<FacultyFollowResultDto> UnfollowFacultyAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default)
    {
        _ = await _facultyRepository.GetByIdAsync(facultyId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị tổ chức.", "FACULTY_NOT_FOUND");

        var existing = await _followerRepository.GetAsync(facultyId, studentId, cancellationToken);
        if (existing is not null)
        {
            _followerRepository.Remove(existing);
            await _unitOfWork.SaveChangesAsync(cancellationToken);
        }

        var count = await _followerRepository.CountFollowersAsync(facultyId, cancellationToken);
        return new FacultyFollowResultDto(facultyId, IsFollowed: false, FollowerCount: count);
    }

    public async Task<IReadOnlyList<SemesterDto>> GetSemestersAsync(CancellationToken cancellationToken = default)
    {
        var items = await _semesterRepository.ListAllOrderedAsync(cancellationToken);
        return items
            .Select(s => new SemesterDto(s.Id, s.Code, s.Name, s.StartDate, s.EndDate, s.IsCurrent, s.IsLocked))
            .ToList();
    }

    public async Task<IReadOnlyList<NotificationDto>> GetMyNotificationsAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var items = await _notificationRepository.GetByUserIdAsync(userId, 50, cancellationToken);
        return items
            .Select(n => new NotificationDto(n.Id, n.Title, n.Content, n.Type, n.IsRead, n.ReferenceUrl, n.CreatedAt))
            .ToList();
    }

    public async Task MarkNotificationReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default)
    {
        var notif = await _notificationRepository.GetByIdAsync(notificationId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy thông báo.", "NOTIFICATION_NOT_FOUND");

        if (notif.UserId != userId)
        {
            throw new ForbiddenException("Bạn không có quyền truy cập thông báo này.");
        }

        notif.IsRead = true;
        _notificationRepository.Update(notif);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task MarkAllNotificationsReadAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        await _notificationRepository.MarkAllReadAsync(userId, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    private static EventSummaryDto MapPublicEventSummary(Event e) => new(
        e.Id,
        e.Title,
        e.PosterUrl,
        e.StartTime,
        e.EndTime,
        e.RegistrationDeadline,
        e.LocationName,
        e.MaxCapacity,
        e.RegisteredCount,
        Math.Max(0, e.MaxCapacity - e.RegisteredCount),
        e.DrlPoints,
        e.Status,
        e.RequireCheckOut,
        RejectionReason: null,
        e.FacultyId,
        e.Faculty?.Name ?? string.Empty,
        e.DrlCategoryId,
        e.DrlCategory?.Name ?? string.Empty,
        e.ManagerUserId,
        e.ManagerUser?.FullName ?? string.Empty,
        e.ScannerAssignments?.Count ?? 0,
        e.SemesterId,
        e.Semester?.Code,
        e.Semester?.Name);
}
