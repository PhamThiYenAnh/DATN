using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Enums;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class RegistrationsController : ControllerBase
{
    private readonly IRegistrationService _registrationService;

    public RegistrationsController(IRegistrationService registrationService)
    {
        _registrationService = registrationService;
    }

    [HttpPost("events/{eventId:guid}/register")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<RegistrationDto>>> Register(
        Guid eventId,
        [FromBody] RegisterEventBody? body,
        CancellationToken cancellationToken)
    {
        var studentId = User.GetRequiredUserId();
        var request = new RegisterEventRequest(eventId, body?.RoleType ?? RegistrationRoleType.Participant);
        var result = await _registrationService.RegisterAsync(studentId, request, cancellationToken);

        var msg = result.Status == RegistrationStatus.Confirmed
            ? "Đăng ký sự kiện thành công! Vé điện tử đã được cấp."
            : "Sự kiện đã hết chỗ. Bạn đã được đưa vào danh sách chờ (Waitlist).";

        return StatusCode(StatusCodes.Status201Created, ApiResponse<RegistrationDto>.Ok(result, msg));
    }

    [HttpDelete("events/{eventId:guid}/register")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<RegistrationDto>>> Cancel(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var studentId = User.GetRequiredUserId();
        var result = await _registrationService.CancelByEventAsync(studentId, eventId, cancellationToken);
        return Ok(ApiResponse<RegistrationDto>.Ok(result, "Hủy đăng ký thành công."));
    }

    [HttpGet("registrations/my")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<RegistrationDto>>>> GetMyRegistrations(
        CancellationToken cancellationToken)
    {
        var studentId = User.GetRequiredUserId();
        var result = await _registrationService.GetMyRegistrationsAsync(studentId, cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<RegistrationDto>>.Ok(result));
    }

    [HttpGet("events/{eventId:guid}/registrations")]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<ActionResult<ApiResponse<EventRegistrationsSummaryDto>>> GetEventRegistrations(
        Guid eventId,
        [FromQuery] string? studentCode,
        CancellationToken cancellationToken)
    {
        var result = await _registrationService.GetEventRegistrationsAsync(eventId, studentCode, cancellationToken);
        return Ok(ApiResponse<EventRegistrationsSummaryDto>.Ok(result));
    }
}
