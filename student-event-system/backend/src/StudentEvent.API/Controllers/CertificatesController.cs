using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Certificates;
using StudentEvent.Application.Services;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
public class CertificatesController : ControllerBase
{
    private readonly ICertificateService _certificateService;
    private readonly IConfiguration _configuration;

    public CertificatesController(ICertificateService certificateService, IConfiguration configuration)
    {
        _certificateService = certificateService;
        _configuration = configuration;
    }

    [HttpPost("events/{eventId:guid}/feedback")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<FeedbackResultDto>>> SubmitFeedback(
        Guid eventId,
        [FromBody] SubmitFeedbackRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _certificateService.SubmitFeedbackAndIssueCertificateAsync(
            User.GetRequiredUserId(),
            eventId,
            request,
            cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<FeedbackResultDto>.Ok(result, "Gửi đánh giá thành công! Chứng nhận điện tử đã được mở khóa."));
    }

    [HttpGet("events/{eventId:guid}/feedbacks")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<EventFeedbackAnalyticsDto>>> GetEventFeedbackAnalytics(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var result = await _certificateService.GetEventFeedbackAnalyticsAsync(
            eventId,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            cancellationToken);

        return Ok(ApiResponse<EventFeedbackAnalyticsDto>.Ok(result));
    }

    [HttpGet("certificates/my")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<CertificateDto>>>> GetMyCertificates(
        CancellationToken cancellationToken)
    {
        var items = await _certificateService.GetMyCertificatesAsync(User.GetRequiredUserId(), cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<CertificateDto>>.Ok(items));
    }

    [HttpGet("certificates/{id:guid}/download")]
    [Authorize]
    public async Task<IActionResult> DownloadCertificate(Guid id, CancellationToken cancellationToken)
    {
        var configuredBaseUrl = _configuration["App:PublicBaseUrl"];
        var baseUrl = !string.IsNullOrWhiteSpace(configuredBaseUrl)
            ? configuredBaseUrl.TrimEnd('/')
            : $"{Request.Scheme}://{Request.Host}";

        var (bytes, fileName) = await _certificateService.DownloadCertificatePdfAsync(
            id,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            baseUrl,
            cancellationToken);

        return File(bytes, "application/pdf", fileName);
    }

    [HttpGet("public/certificates/verify/{verificationCode}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<PublicCertificateVerificationDto>>> VerifyPublic(
        string verificationCode,
        CancellationToken cancellationToken)
    {
        var result = await _certificateService.VerifyPublicAsync(verificationCode, cancellationToken);
        return Ok(ApiResponse<PublicCertificateVerificationDto>.Ok(result, "Chứng nhận hợp lệ."));
    }
}
