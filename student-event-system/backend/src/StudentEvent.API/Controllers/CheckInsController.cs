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
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<DynamicQrResponseDto>>> GetDynamicQr(
        Guid eventId,
        [FromQuery] DynamicQrCheckType checkType = DynamicQrCheckType.CheckIn,
        CancellationToken cancellationToken = default)
    {
        var result = await _checkInService.GetDynamicQrAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            checkType,
            cancellationToken);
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

    [HttpGet("checkins/inspect-ticket")]
    [Authorize(Roles = "TicketScanner,EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<TicketInspectionDto>>> InspectTicket(
        [FromQuery] Guid eventId,
        [FromQuery] string query,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.InspectTicketAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            eventId,
            query,
            cancellationToken);
        return Ok(ApiResponse<TicketInspectionDto>.Ok(result, result.VerdictMessage));
    }

    [HttpPost("checkins/confirm-scan")]
    [Authorize(Roles = "TicketScanner,EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<CheckInActionResultDto>>> ConfirmScan(
        [FromBody] ConfirmScanRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.ConfirmScanAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);
        var actionLabel = result.ActionPerformed == DynamicQrCheckType.CheckIn ? "Check-in" : "Check-out";
        return Ok(ApiResponse<CheckInActionResultDto>.Ok(result, $"Xác nhận {actionLabel} thành công cho {result.StudentName}."));
    }

    [HttpPost("checkins/scan-ticket")]
    [Authorize(Roles = "TicketScanner,EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<CheckInActionResultDto>>> ScanTicket(
        [FromBody] ScanTicketRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.ScanTicketOrManualAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);
        return Ok(ApiResponse<CheckInActionResultDto>.Ok(result, $"Điểm danh thành công cho {result.StudentName}."));
    }

    [HttpGet("events/{eventId:guid}/attendance")]
    [Authorize(Roles = "TicketScanner,EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<EventAttendanceSummaryDto>>> GetAttendance(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.GetEventAttendanceAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);
        return Ok(ApiResponse<EventAttendanceSummaryDto>.Ok(result));
    }

    [HttpGet("events/{eventId:guid}/suspicious-checkins")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SuspiciousCheckInLogDto>>>> GetSuspiciousCheckIns(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var result = await _checkInService.GetSuspiciousCheckInsAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<SuspiciousCheckInLogDto>>.Ok(result));
    }
}
