using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Dashboard;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Enums;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DashboardController : ControllerBase
{
    private readonly IDashboardService _dashboardService;

    public DashboardController(IDashboardService dashboardService)
    {
        _dashboardService = dashboardService;
    }

    [HttpGet("admin")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<AdminDashboardDto>>> GetAdminDashboard(
        CancellationToken cancellationToken)
    {
        var result = await _dashboardService.GetAdminDashboardAsync(cancellationToken);
        return Ok(ApiResponse<AdminDashboardDto>.Ok(result));
    }

    [HttpGet("manager")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<ManagerDashboardDto>>> GetManagerDashboard(
        CancellationToken cancellationToken)
    {
        var isAdmin = User.GetRequiredRole() == UserRole.Admin;
        var result = await _dashboardService.GetManagerDashboardAsync(
            User.GetRequiredUserId(),
            isAdmin,
            cancellationToken);
        return Ok(ApiResponse<ManagerDashboardDto>.Ok(result));
    }
}
