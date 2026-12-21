using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public record FacultyProfileStats(
    int TotalOrganizedEvents,
    int TotalAttendedStudents,
    double AverageRating,
    int TotalFeedbacks,
    IReadOnlyList<Event> UpcomingEvents,
    IReadOnlyList<Event> CompletedEvents);

public interface IFacultyFollowerRepository : IRepository<FacultyFollower>
{
    Task<FacultyFollower?> GetAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<bool> IsFollowingAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<int> CountFollowersAsync(
        Guid facultyId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> GetFollowerStudentIdsAsync(
        Guid facultyId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> GetFollowedFacultyIdsByStudentAsync(
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<FacultyProfileStats> GetFacultyStatsAsync(
        Guid facultyId,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken = default);
}
