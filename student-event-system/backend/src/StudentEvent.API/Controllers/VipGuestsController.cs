using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.DTOs.VipGuests;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Enums;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
public class VipGuestsController : ControllerBase
{
    private readonly IVipGuestService _vipGuestService;
    private readonly IConfiguration _configuration;

    public VipGuestsController(IVipGuestService vipGuestService, IConfiguration configuration)
    {
        _vipGuestService = vipGuestService;
        _configuration = configuration;
    }

    [HttpGet("events/{eventId:guid}/vip-guests")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<EventVipGuestListDto>>> GetEventVipGuests(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var result = await _vipGuestService.GetEventVipGuestsAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);

        return Ok(ApiResponse<EventVipGuestListDto>.Ok(result));
    }

    [HttpPost("events/{eventId:guid}/vip-guests")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<EventVipGuestDto>>> CreateVipGuest(
        Guid eventId,
        [FromBody] CreateVipGuestRequest request,
        CancellationToken cancellationToken)
    {
        var configuredBaseUrl = _configuration["App:PublicBaseUrl"];
        var baseUrl = !string.IsNullOrWhiteSpace(configuredBaseUrl)
            ? configuredBaseUrl.TrimEnd('/')
            : $"{Request.Scheme}://{Request.Host}";

        var result = await _vipGuestService.CreateVipGuestAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            baseUrl,
            cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<EventVipGuestDto>.Ok(result, $"Đã phát hành Thiệp mời VIP cho {result.FullName} ({result.TicketCode})."));
    }

    [HttpPut("events/{eventId:guid}/vip-guests/{vipGuestId:guid}")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<EventVipGuestDto>>> UpdateVipGuest(
        Guid eventId,
        Guid vipGuestId,
        [FromBody] UpdateVipGuestRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _vipGuestService.UpdateVipGuestAsync(
            eventId,
            vipGuestId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        return Ok(ApiResponse<EventVipGuestDto>.Ok(result, "Đã cập nhật thông tin Khách VIP."));
    }

    [HttpDelete("events/{eventId:guid}/vip-guests/{vipGuestId:guid}")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<EventVipGuestDto>>> CancelVipGuest(
        Guid eventId,
        Guid vipGuestId,
        CancellationToken cancellationToken)
    {
        var result = await _vipGuestService.CancelVipGuestAsync(
            eventId,
            vipGuestId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);

        return Ok(ApiResponse<EventVipGuestDto>.Ok(result, "Đã hủy Thiệp mời VIP và giải phóng ghế VIP."));
    }

    [HttpPatch("registrations/{registrationId:guid}/tier")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<EventParticipantDto>>> UpdateRegistrationTier(
        Guid registrationId,
        [FromBody] UpdateRegistrationTierRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _vipGuestService.UpdateRegistrationTierAsync(
            registrationId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        var msg = result.Tier == TicketTier.Vip
            ? $"Đã nâng hạng vé của {result.FullName} lên ★ VIP ({result.SeatLabel})."
            : $"Đã chuyển vé của {result.FullName} về hạng Phổ thông.";

        return Ok(ApiResponse<EventParticipantDto>.Ok(result, msg));
    }

    [HttpGet("vip-tickets/{ticketCode}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<PublicVipTicketDto>>> GetPublicVipTicket(
        string ticketCode,
        CancellationToken cancellationToken)
    {
        var result = await _vipGuestService.GetPublicVipTicketAsync(ticketCode, cancellationToken);
        return Ok(ApiResponse<PublicVipTicketDto>.Ok(result));
    }
}
