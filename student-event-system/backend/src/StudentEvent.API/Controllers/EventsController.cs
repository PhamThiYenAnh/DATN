using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class EventsController : ControllerBase
{
    private static readonly string[] AllowedPosterExtensions = { ".jpg", ".jpeg", ".png", ".webp" };
    private const long MaxPosterSizeBytes = 5 * 1024 * 1024;

    private readonly IEventService _eventService;
    private readonly IEventRecommendationService _recommendationService;
    private readonly IFileStorageService _fileStorageService;

    public EventsController(
        IEventService eventService,
        IEventRecommendationService recommendationService,
        IFileStorageService fileStorageService)
    {
        _eventService = eventService;
        _recommendationService = recommendationService;
        _fileStorageService = fileStorageService;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<PagedResult<EventSummaryDto>>>> GetEvents(
        [FromQuery] EventFilterRequest filter,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetEventsAsync(
            filter,
            User.TryGetUserId(),
            User.TryGetRole(),
            cancellationToken);
        return Ok(ApiResponse<PagedResult<EventSummaryDto>>.Ok(result));
    }

    [HttpGet("recommendations")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<EventRecommendationsResponseDto>>> GetRecommendations(
        [FromQuery] int limit = 4,
        CancellationToken cancellationToken = default)
    {
        var result = await _recommendationService.GetRecommendationsAsync(
            User.GetRequiredUserId(),
            limit,
            cancellationToken);
        return Ok(ApiResponse<EventRecommendationsResponseDto>.Ok(result));
    }

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> GetEventById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetEventByIdAsync(
            id,
            User.TryGetUserId(),
            User.TryGetRole(),
            cancellationToken);
        return Ok(ApiResponse<EventDetailDto>.Ok(result));
    }

    [HttpGet("my-events")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<EventSummaryDto>>>> GetMyEvents(
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetMyEventsAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<EventSummaryDto>>.Ok(result));
    }

    [HttpGet("scanner-assigned")]
    [Authorize(Roles = "TicketScanner,EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<EventSummaryDto>>>> GetScannerAssignedEvents(
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetScannerAssignedEventsAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<EventSummaryDto>>.Ok(result));
    }

    [HttpGet("assignable-managers")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AssignableStaffDto>>>> GetAssignableManagers(
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetAssignableManagersAsync(cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<AssignableStaffDto>>.Ok(result));
    }

    [HttpGet("assignable-scanners")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AssignableStaffDto>>>> GetAssignableScanners(
        CancellationToken cancellationToken)
    {
        var result = await _eventService.GetAssignableScannersAsync(cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<AssignableStaffDto>>.Ok(result));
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
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> CreateEvent(
        [FromBody] CreateEventRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.CreateEventAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        var message = result.Status switch
        {
            EventStatus.Draft => "Lưu bản nháp sự kiện thành công.",
            EventStatus.Approved => "Khởi tạo và mở sự kiện cấp Trường thành công.",
            _ => "Tạo đề xuất sự kiện thành công (đang chờ Phòng CTSV duyệt)."
        };

        return CreatedAtAction(
            nameof(GetEventById),
            new { id = result.Id },
            ApiResponse<EventDetailDto>.Ok(result, message));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "EventManager,Admin")]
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

    [HttpPut("{id:guid}/manager")]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> AssignManager(
        Guid id,
        [FromBody] AssignEventManagerRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.AssignManagerAsync(
            id,
            User.GetRequiredUserId(),
            request,
            cancellationToken);

        return Ok(ApiResponse<EventDetailDto>.Ok(result, $"Đã phân công Chủ nhiệm sự kiện: {result.ManagerName}."));
    }

    [HttpPut("{id:guid}/scanners")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> AssignScanners(
        Guid id,
        [FromBody] AssignEventScannersRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.AssignScannersAsync(
            id,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        return Ok(ApiResponse<EventDetailDto>.Ok(result, $"Đã cập nhật danh sách Người Soát Vé ({result.AssignedScanners.Count} nhân sự)."));
    }

    [HttpPost("{id:guid}/submit")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> SubmitEvent(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.SubmitEventAsync(
            id,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);

        return Ok(ApiResponse<EventDetailDto>.Ok(result, "Đã gửi sự kiện chờ Phòng CTSV phê duyệt."));
    }

    [HttpPost("{id:guid}/cancel")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<EventDetailDto>>> CancelEvent(
        Guid id,
        [FromBody] CancelEventRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _eventService.CancelEventAsync(
            id,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        return Ok(ApiResponse<EventDetailDto>.Ok(result, "Đã hủy sự kiện và thông báo đến toàn bộ sinh viên đã đăng ký."));
    }

    [HttpPost("upload-poster")]
    [Authorize(Roles = "EventManager,Admin")]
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
        if (!ImageSignatureValidator.IsValidPosterSignature(stream, ext))
        {
            throw new ValidationException(
                "file",
                "Nội dung tệp không khớp với định dạng ảnh hợp lệ (.jpg, .jpeg, .png, .webp).");
        }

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
        return Ok(ApiResponse<EventDetailDto>.Ok(result, "Đã từ chối sự kiện và gửi thông báo cho Chủ nhiệm sự kiện."));
    }
}
