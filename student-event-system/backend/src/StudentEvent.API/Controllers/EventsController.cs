using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class EventsController : ControllerBase
{
    private static readonly string[] AllowedPosterExtensions = { ".jpg", ".jpeg", ".png", ".webp" };
    private const long MaxPosterSizeBytes = 5 * 1024 * 1024;

    private readonly IEventService _eventService;
    private readonly IFileStorageService _fileStorageService;

    public EventsController(IEventService eventService, IFileStorageService fileStorageService)
    {
        _eventService = eventService;
        _fileStorageService = fileStorageService;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<PagedResult<EventSummaryDto>>>> GetEvents(
        [FromQuery] EventFilterRequest filter,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetEventsAsync(filter, cancellationToken);
        return Ok(ApiResponse<PagedResult<EventSummaryDto>>.Ok(result));
    }

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> GetEventById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var currentUserId = User.TryGetUserId();
        var result = await _eventService.GetEventByIdAsync(id, currentUserId, cancellationToken);
        return Ok(ApiResponse<EventDetailDto>.Ok(result));
    }

    [HttpGet("my-events")]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<EventSummaryDto>>>> GetMyEvents(
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetMyEventsAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<EventSummaryDto>>.Ok(result));
    }

    [HttpGet("pending")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<EventSummaryDto>>>> GetPendingEvents(
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetPendingEventsAsync(cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<EventSummaryDto>>.Ok(result));
    }

    [HttpPost]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> CreateEvent(
        [FromBody] CreateEventRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.CreateEventAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        return CreatedAtAction(
            nameof(GetEventById),
            new { id = result.Id },
            ApiResponse<EventDetailDto>.Ok(result, "Tạo sự kiện thành công (đang chờ Admin duyệt)."));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> UpdateEvent(
        Guid id,
        [FromBody] UpdateEventRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.UpdateEventAsync(
            id,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        return Ok(ApiResponse<EventDetailDto>.Ok(result, "Cập nhật sự kiện thành công."));
    }

    [HttpPost("upload-poster")]
    [Authorize(Roles = "Organizer,Admin")]
    [RequestSizeLimit(MaxPosterSizeBytes)]
    public async Task<ActionResult<ApiResponse<UploadPosterResultDto>>> UploadPoster(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            throw new ValidationException("file", "Vui lòng chọn tệp ảnh poster.");
        }

        if (file.Length > MaxPosterSizeBytes)
        {
            throw new ValidationException("file", "Dung lượng ảnh poster tối đa 5MB.");
        }

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedPosterExtensions.Contains(ext))
        {
            throw new ValidationException("file", "Chỉ chấp nhận định dạng ảnh .jpg, .jpeg, .png hoặc .webp.");
        }

        await using var stream = file.OpenReadStream();
        var url = await _fileStorageService.SaveFileAsync(stream, file.FileName, "posters", cancellationToken);
        return Ok(ApiResponse<UploadPosterResultDto>.Ok(new UploadPosterResultDto(url), "Tải ảnh poster thành công."));
    }

    [HttpPatch("{id:guid}/approve")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<EventApprovalResultDto>>> ApproveEvent(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.ApproveEventAsync(id, User.GetRequiredUserId(), cancellationToken);
        var message = result.ScheduleConflictWarnings.Count > 0
            ? "Đã duyệt sự kiện (có cảnh báo trùng địa điểm/thời gian)."
            : "Phê duyệt sự kiện thành công.";

        return Ok(ApiResponse<EventApprovalResultDto>.Ok(result, message));
    }

    [HttpPatch("{id:guid}/reject")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> RejectEvent(
        Guid id,
        [FromBody] RejectEventRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.RejectEventAsync(id, User.GetRequiredUserId(), request, cancellationToken);
        return Ok(ApiResponse<EventDetailDto>.Ok(result, "Đã từ chối sự kiện và gửi thông báo cho đơn vị tổ chức."));
    }
}
