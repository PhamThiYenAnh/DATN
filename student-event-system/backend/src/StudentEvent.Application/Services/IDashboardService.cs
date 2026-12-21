using StudentEvent.Application.DTOs.Dashboard;

namespace StudentEvent.Application.Services;

public interface IDashboardService
{
    Task<AdminDashboardDto> GetAdminDashboardAsync(CancellationToken cancellationToken = default);
    Task<ManagerDashboardDto> GetManagerDashboardAsync(Guid actorUserId, bool isAdmin, CancellationToken cancellationToken = default);
}
