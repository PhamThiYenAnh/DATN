using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Application.Services;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly ICatalogService _catalogService;

    public NotificationsController(ICatalogService catalogService)
    {
        _catalogService = catalogService;
    }

    [HttpGet("my")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<NotificationDto>>>> GetMyNotifications(
        CancellationToken cancellationToken)
    {
        var items = await _catalogService.GetMyNotificationsAsync(User.GetRequiredUserId(), cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<NotificationDto>>.Ok(items));
    }

    [HttpPatch("{id:guid}/read")]
    public async Task<ActionResult<ApiResponse<object>>> MarkRead(
        Guid id,
        CancellationToken cancellationToken)
    {
        await _catalogService.MarkNotificationReadAsync(User.GetRequiredUserId(), id, cancellationToken);
        return Ok(ApiResponse<object>.Ok(new { Read = true }));
    }

    [HttpPost("read-all")]
    public async Task<ActionResult<ApiResponse<object>>> MarkAllRead(CancellationToken cancellationToken)
    {
        await _catalogService.MarkAllNotificationsReadAsync(User.GetRequiredUserId(), cancellationToken);
        return Ok(ApiResponse<object>.Ok(new { AllRead = true }));
    }
}
