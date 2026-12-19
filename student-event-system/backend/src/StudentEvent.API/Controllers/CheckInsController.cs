using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.Services;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class CheckInsController : ControllerBase
{
    private readonly ICheckInService _checkInService;

    public CheckInsController(ICheckInService checkInService)
    {
        _checkInService = checkInService;
    }

    [HttpGet("events/{eventId:guid}/dynamic-qr")]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<ActionResult<ApiResponse<DynamicQrResponseDto>>> GetDynamicQr(
        Guid eventId,
        [FromQuery] DynamicQrCheckType checkType = DynamicQrCheckType.CheckIn,
        CancellationToken cancellationToken = default)
    {
        var result = await _checkInService.GetDynamicQrAsync(eventId, checkType, cancellationToken);
        return Ok(ApiResponse<DynamicQrResponseDto>.Ok(result));
    }

    [HttpPost("checkins/scan-dynamic")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<CheckInActionResultDto>>> ScanDynamicQr(
        [FromBody] ScanDynamicQrRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.ScanDynamicQrAsync(User.GetRequiredUserId(), request, cancellationToken);
        var message = result.ActionPerformed == DynamicQrCheckType.CheckIn
            ? "Check-in thành công!"
            : "Check-out thành công!";
        return Ok(ApiResponse<CheckInActionResultDto>.Ok(result, message));
    }

    [HttpPost("checkins/scan-ticket")]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<ActionResult<ApiResponse<CheckInActionResultDto>>> ScanTicket(
        [FromBody] ScanTicketRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.ScanTicketOrManualAsync(User.GetRequiredUserId(), request, cancellationToken);
        return Ok(ApiResponse<CheckInActionResultDto>.Ok(result, $"Điểm danh thành công cho {result.StudentName}."));
    }

    [HttpGet("events/{eventId:guid}/attendance")]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<ActionResult<ApiResponse<EventAttendanceSummaryDto>>> GetAttendance(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.GetEventAttendanceAsync(eventId, cancellationToken);
        return Ok(ApiResponse<EventAttendanceSummaryDto>.Ok(result));
    }
}
