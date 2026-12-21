using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IEventRecommendationService
{
    Task<EventRecommendationsResponseDto> GetRecommendationsAsync(
        Guid studentId,
        int limit = 4,
        CancellationToken cancellationToken = default);
}

public class EventRecommendationService : IEventRecommendationService
{
    private const double DrlGainWeight = 10.0;
    private const double FollowedFacultyBonus = 25.0;
    private const double SameFacultyBonus = 15.0;
    private const double UrgencyBonus = 10.0;
    private static readonly TimeSpan ClosingSoonThreshold = TimeSpan.FromHours(72);

    private readonly IUserRepository _userRepository;
    private readonly IDrlQueryRepository _drlQueryRepository;
    private readonly IEventRepository _eventRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IFacultyFollowerRepository _followerRepository;
    private readonly IDateTimeProvider _clock;

    public EventRecommendationService(
        IUserRepository userRepository,
        IDrlQueryRepository drlQueryRepository,
        IEventRepository eventRepository,
        IRegistrationRepository registrationRepository,
        IFacultyFollowerRepository followerRepository,
        IDateTimeProvider clock)
    {
        _userRepository = userRepository;
        _drlQueryRepository = drlQueryRepository;
        _eventRepository = eventRepository;
        _registrationRepository = registrationRepository;
        _followerRepository = followerRepository;
        _clock = clock;
    }

    public async Task<EventRecommendationsResponseDto> GetRecommendationsAsync(
        Guid studentId,
        int limit = 4,
        CancellationToken cancellationToken = default)
    {
        var takeLimit = Math.Clamp(limit, 1, 12);
        var now = _clock.UtcNow;

        var student = await _userRepository.GetByIdAsync(studentId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tài khoản sinh viên.", "USER_NOT_FOUND");

        var categories = await _drlQueryRepository.GetAllCategoriesAsync(cancellationToken);
        var categoryById = categories.ToDictionary(c => c.Id);

        var semesters = await _drlQueryRepository.GetAllSemestersAsync(cancellationToken);
        var currentSemester = semesters.FirstOrDefault(s => s.IsCurrent) ?? semesters.FirstOrDefault();

        var attendedInSemester = await _drlQueryRepository.GetAttendedByStudentAsync(
            studentId,
            currentSemester?.Id,
            cancellationToken);

        var earnedByCategory = new Dictionary<Guid, int>();
        foreach (var cat in categories)
        {
            var rawSum = attendedInSemester
                .Where(r => r.Event.DrlCategoryId == cat.Id)
                .Sum(r => r.Event.DrlPoints);
            earnedByCategory[cat.Id] = Math.Min(cat.MaxPoints, rawSum);
        }

        var totalEarned = earnedByCategory.Values.Sum();

        var myRegs = await _registrationRepository.GetByStudentIdAsync(studentId, cancellationToken);
        var activeEventIds = myRegs
            .Where(r => r.Status != RegistrationStatus.Cancelled)
            .Select(r => r.EventId)
            .ToHashSet();

        var confirmedWindows = myRegs
            .Where(r => r.Status == RegistrationStatus.Confirmed &&
                        r.Event is not null &&
                        r.Event.Status != EventStatus.Cancelled)
            .Select(r => (r.Event.StartTime, r.Event.EndTime))
            .ToList();

        var followedFacultyIds = (await _followerRepository.GetFollowedFacultyIdsByStudentAsync(
            studentId,
            cancellationToken)).ToHashSet();

        var openEvents = await _eventRepository.GetApprovedOpenForRegistrationAsync(now, cancellationToken);

        var scored = new List<RecommendedEventDto>();
        foreach (var ev in openEvents)
        {
            if (activeEventIds.Contains(ev.Id))
            {
                continue;
            }

            var hasScheduleConflict = confirmedWindows.Any(w => w.StartTime < ev.EndTime && w.EndTime > ev.StartTime);
            if (hasScheduleConflict)
            {
                continue;
            }

            var hasCategory = categoryById.TryGetValue(ev.DrlCategoryId, out var cat);
            var maxPoints = hasCategory ? cat!.MaxPoints : 0;
            var earnedBefore = earnedByCategory.GetValueOrDefault(ev.DrlCategoryId, 0);
            var categoryGap = Math.Max(0, maxPoints - earnedBefore);
            var effectiveGain = Math.Min(categoryGap, ev.DrlPoints);

            double score = effectiveGain * DrlGainWeight;
            var badges = new List<string>();

            if (effectiveGain > 0 && hasCategory)
            {
                badges.Add($"Bù +{effectiveGain}đ {cat!.Code} (hiện đạt {earnedBefore}/{maxPoints}đ)");
            }

            if (followedFacultyIds.Contains(ev.FacultyId))
            {
                score += FollowedFacultyBonus;
                badges.Add("Khoa / Đơn vị đang theo dõi");
            }

            if (student.FacultyId.HasValue && ev.FacultyId == student.FacultyId.Value)
            {
                score += SameFacultyBonus;
                badges.Add("Cùng Khoa của bạn");
            }

            var availableSlots = Math.Max(0, ev.MaxCapacity - ev.RegisteredCount);
            var isLowSlots = availableSlots > 0 && ev.MaxCapacity > 0 && ((double)availableSlots / ev.MaxCapacity) < 0.20;
            var isClosingSoon = (ev.RegistrationDeadline - now) <= ClosingSoonThreshold;
            if (isLowSlots || isClosingSoon)
            {
                score += UrgencyBonus;
                badges.Add(isLowSlots ? "Sắp hết chỗ" : "Sắp đóng đăng ký");
            }
            else if (availableSlots == 0)
            {
                badges.Add("Đã đủ chỗ (Danh sách chờ)");
            }

            if (badges.Count == 0 && ev.DrlPoints > 0 && hasCategory)
            {
                badges.Add($"Mục {cat!.Code} đã đạt trần ({earnedBefore}/{maxPoints}đ)");
            }

            var summary = new EventSummaryDto(
                ev.Id,
                ev.Title,
                ev.PosterUrl,
                ev.StartTime,
                ev.EndTime,
                ev.RegistrationDeadline,
                ev.LocationName,
                ev.MaxCapacity,
                ev.RegisteredCount,
                availableSlots,
                ev.DrlPoints,
                ev.Status,
                ev.RequireCheckOut,
                RejectionReason: null,
                ev.FacultyId,
                ev.Faculty?.Name ?? string.Empty,
                ev.DrlCategoryId,
                ev.DrlCategory?.Name ?? string.Empty,
                ev.ManagerUserId,
                ev.ManagerUser?.FullName ?? string.Empty,
                ev.ScannerAssignments?.Count ?? 0,
                ev.SemesterId,
                ev.Semester?.Code,
                ev.Semester?.Name);

            scored.Add(new RecommendedEventDto(
                summary,
                Math.Round(score, 1),
                effectiveGain,
                categoryGap,
                earnedBefore,
                maxPoints,
                badges));
        }

        var topRecommendations = scored
            .OrderByDescending(r => r.RecommendationScore)
            .ThenByDescending(r => r.EffectiveDrlGain)
            .ThenBy(r => r.Event.StartTime)
            .Take(takeLimit)
            .ToList();

        SemesterDto? semesterDto = currentSemester is null
            ? null
            : new SemesterDto(
                currentSemester.Id,
                currentSemester.Code,
                currentSemester.Name,
                currentSemester.StartDate,
                currentSemester.EndDate,
                currentSemester.IsCurrent,
                currentSemester.IsLocked);

        return new EventRecommendationsResponseDto(
            semesterDto,
            totalEarned,
            topRecommendations);
    }
}
