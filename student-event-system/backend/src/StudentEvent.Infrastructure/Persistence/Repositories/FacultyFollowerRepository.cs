using Microsoft.EntityFrameworkCore;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence.Repositories;

public class FacultyFollowerRepository : Repository<FacultyFollower>, IFacultyFollowerRepository
{
    public FacultyFollowerRepository(StudentEventDbContext context) : base(context)
    {
    }

    public async Task<FacultyFollower?> GetAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet.FirstOrDefaultAsync(
            f => f.FacultyId == facultyId && f.StudentId == studentId,
            cancellationToken);

    public async Task<bool> IsFollowingAsync(
        Guid facultyId,
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AsNoTracking().AnyAsync(
            f => f.FacultyId == facultyId && f.StudentId == studentId,
            cancellationToken);

    public async Task<int> CountFollowersAsync(
        Guid facultyId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AsNoTracking().CountAsync(
            f => f.FacultyId == facultyId,
            cancellationToken);

    public async Task<IReadOnlyList<Guid>> GetFollowerStudentIdsAsync(
        Guid facultyId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AsNoTracking()
            .Where(f => f.FacultyId == facultyId)
            .Select(f => f.StudentId)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Guid>> GetFollowedFacultyIdsByStudentAsync(
        Guid studentId,
        CancellationToken cancellationToken = default) =>
        await DbSet.AsNoTracking()
            .Where(f => f.StudentId == studentId)
            .Select(f => f.FacultyId)
            .ToListAsync(cancellationToken);

    public async Task<FacultyProfileStats> GetFacultyStatsAsync(
        Guid facultyId,
        DateTimeOffset utcNow,
        CancellationToken cancellationToken = default)
    {
        var facultyEvents = await Context.Events
            .AsNoTracking()
            .Include(e => e.Faculty)
            .Include(e => e.DrlCategory)
            .Include(e => e.Semester)
            .Include(e => e.ManagerUser)
            .Include(e => e.ScannerAssignments)
            .Where(e => e.FacultyId == facultyId &&
                        (e.Status == EventStatus.Approved || e.Status == EventStatus.Completed))
            .OrderByDescending(e => e.StartTime)
            .ToListAsync(cancellationToken);

        var totalOrganizedEvents = facultyEvents.Count;

        var totalAttended = await Context.Registrations
            .AsNoTracking()
            .CountAsync(
                r => r.Event.FacultyId == facultyId && r.Status == RegistrationStatus.Attended,
                cancellationToken);

        var feedbackRatings = await Context.Feedbacks
            .AsNoTracking()
            .Where(f => f.Registration.Event.FacultyId == facultyId)
            .Select(f => f.Rating)
            .ToListAsync(cancellationToken);

        var totalFeedbacks = feedbackRatings.Count;
        var averageRating = totalFeedbacks > 0
            ? Math.Round(feedbackRatings.Average(), 2)
            : 0.0;

        var upcomingEvents = facultyEvents
            .Where(e => e.Status == EventStatus.Approved && e.EndTime >= utcNow)
            .OrderBy(e => e.StartTime)
            .ToList();

        var completedEvents = facultyEvents
            .Where(e => e.Status == EventStatus.Completed || (e.Status == EventStatus.Approved && e.EndTime < utcNow))
            .OrderByDescending(e => e.StartTime)
            .ToList();

        return new FacultyProfileStats(
            totalOrganizedEvents,
            totalAttended,
            averageRating,
            totalFeedbacks,
            upcomingEvents,
            completedEvents);
    }
}
