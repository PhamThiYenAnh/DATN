using StudentEvent.Application.DTOs.Dashboard;

namespace StudentEvent.Application.Services;

public interface IDashboardService
{
    Task<AdminDashboardDto> GetAdminDashboardAsync(CancellationToken cancellationToken = default);
    Task<OrganizerDashboardDto> GetOrganizerDashboardAsync(Guid actorUserId, bool isAdmin, CancellationToken cancellationToken = default);
}
