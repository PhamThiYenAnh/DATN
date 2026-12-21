using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Permissions;
using StudentEvent.Application.Services;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class EventPermissionsController : ControllerBase
{
    private readonly IEventPermissionService _permissionService;

    public EventPermissionsController(IEventPermissionService permissionService)
    {
        _permissionService = permissionService;
    }

    [HttpGet("events/my-scoped-events")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ScopedEventSummaryDto>>>> GetMyScopedEvents(
        CancellationToken cancellationToken)
    {
        var result = await _permissionService.GetMyScopedEventsAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<ScopedEventSummaryDto>>.Ok(result));
    }

    [HttpGet("events/{eventId:guid}/permissions")]
    public async Task<ActionResult<ApiResponse<EventPermissionsOverviewDto>>> GetEventPermissions(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var result = await _permissionService.GetEventPermissionsAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);

        return Ok(ApiResponse<EventPermissionsOverviewDto>.Ok(result));
    }

    [HttpPut("events/{eventId:guid}/permissions/manager")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<EventPermissionsOverviewDto>>> UpdateManagerPermissions(
        Guid eventId,
        [FromBody] UpdateEventManagerPermissionsRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _permissionService.UpdateManagerPermissionsAsync(
            eventId,
            User.GetRequiredUserId(),
            request,
            cancellationToken);

        return Ok(ApiResponse<EventPermissionsOverviewDto>.Ok(
            result,
            "Đã cập nhật phạm vi quyền Chủ nhiệm cho sự kiện này."));
    }

    [HttpGet("events/{eventId:guid}/permissions/user-lookup")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<PermissionUserLookupDto>>>> LookupUsers(
        Guid eventId,
        [FromQuery] string? q,
        CancellationToken cancellationToken)
    {
        var result = await _permissionService.LookupUsersAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            q,
            cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<PermissionUserLookupDto>>.Ok(result));
    }

    [HttpPost("events/{eventId:guid}/permissions/staff")]
    public async Task<ActionResult<ApiResponse<EventStaffPermissionDto>>> AddOrUpdateStaffPermission(
        Guid eventId,
        [FromBody] UpsertEventStaffPermissionRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _permissionService.UpsertStaffPermissionAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        return Ok(ApiResponse<EventStaffPermissionDto>.Ok(
            result,
            $"Đã cấp quyền sự kiện cho {result.FullName}."));
    }

    [HttpPut("events/{eventId:guid}/permissions/staff/{userId:guid}")]
    public async Task<ActionResult<ApiResponse<EventStaffPermissionDto>>> UpdateStaffPermission(
        Guid eventId,
        Guid userId,
        [FromBody] UpsertEventStaffPermissionRequest request,
        CancellationToken cancellationToken)
    {
        var normalized = request with { UserId = userId };
        var result = await _permissionService.UpsertStaffPermissionAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            normalized,
            cancellationToken);

        return Ok(ApiResponse<EventStaffPermissionDto>.Ok(
            result,
            $"Đã cập nhật quyền sự kiện cho {result.FullName}."));
    }

    [HttpDelete("events/{eventId:guid}/permissions/staff/{userId:guid}")]
    public async Task<ActionResult<ApiResponse<object?>>> RemoveStaffPermission(
        Guid eventId,
        Guid userId,
        CancellationToken cancellationToken)
    {
        await _permissionService.RemoveStaffPermissionAsync(
            eventId,
            userId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);

        return Ok(ApiResponse<object?>.Ok(null, "Đã thu hồi quyền hỗ trợ của nhân sự trong sự kiện này."));
    }
}
