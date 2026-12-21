using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Appeals;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class AppealsController : ControllerBase
{
    private static readonly string[] AllowedEvidenceExtensions = { ".jpg", ".jpeg", ".png", ".webp", ".pdf" };
    private const long MaxEvidenceSizeBytes = 5 * 1024 * 1024;

    private readonly IAbsenceAppealService _appealService;
    private readonly IFileStorageService _fileStorageService;

    public AppealsController(IAbsenceAppealService appealService, IFileStorageService fileStorageService)
    {
        _appealService = appealService;
        _fileStorageService = fileStorageService;
    }

    [HttpPost("appeals/upload-evidence")]
    [Authorize(Roles = "Student")]
    [RequestSizeLimit(MaxEvidenceSizeBytes)]
    public async Task<ActionResult<ApiResponse<UploadEvidenceResultDto>>> UploadEvidence(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            throw new ValidationException("file", "Vui lòng chọn tệp minh chứng.");
        }

        if (file.Length > MaxEvidenceSizeBytes)
        {
            throw new ValidationException("file", "Dung lượng tệp minh chứng tối đa 5MB.");
        }

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedEvidenceExtensions.Contains(ext))
        {
            throw new ValidationException("file", "Chỉ chấp nhận tệp ảnh (.jpg, .jpeg, .png, .webp) hoặc .pdf.");
        }

        await using var stream = file.OpenReadStream();
        if (!ImageSignatureValidator.IsValidEvidenceSignature(stream, ext))
        {
            throw new ValidationException(
                "file",
                "Nội dung tệp minh chứng không khớp với định dạng ảnh hoặc PDF hợp lệ.");
        }

        var url = await _fileStorageService.SaveFileAsync(stream, file.FileName, "evidences", cancellationToken);
        return Ok(ApiResponse<UploadEvidenceResultDto>.Ok(new UploadEvidenceResultDto(url), "Tải tệp minh chứng thành công."));
    }

    [HttpPost("registrations/{registrationId:guid}/appeal")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<AbsenceAppealDto>>> SubmitAppeal(
        Guid registrationId,
        [FromBody] CreateAbsenceAppealRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _appealService.SubmitAppealAsync(
            User.GetRequiredUserId(),
            registrationId,
            request,
            cancellationToken);

        return StatusCode(
            StatusCodes.Status201Created,
            ApiResponse<AbsenceAppealDto>.Ok(result, "Đã gửi đơn giải trình xin vắng có phép thành công."));
    }

    [HttpGet("appeals")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<AbsenceAppealDto>>>> GetAppeals(
        [FromQuery] AppealStatus? status,
        [FromQuery] Guid? eventId,
        CancellationToken cancellationToken)
    {
        var result = await _appealService.GetAppealsAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            status,
            eventId,
            cancellationToken);

        return Ok(ApiResponse<IReadOnlyList<AbsenceAppealDto>>.Ok(result));
    }

    [HttpPost("appeals/{id:guid}/approve")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<AbsenceAppealDto>>> ApproveAppeal(
        Guid id,
        [FromBody] ApproveAppealRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await _appealService.ApproveAppealAsync(
            id,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request ?? new ApproveAppealRequest(),
            cancellationToken);

        return Ok(ApiResponse<AbsenceAppealDto>.Ok(result, "Đã chấp thuận đơn giải trình và hoàn lại điểm uy tín."));
    }

    [HttpPost("appeals/{id:guid}/reject")]
    [Authorize(Roles = "EventManager,Admin")]
    public async Task<ActionResult<ApiResponse<AbsenceAppealDto>>> RejectAppeal(
        Guid id,
        [FromBody] RejectAppealRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _appealService.RejectAppealAsync(
            id,
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            request,
            cancellationToken);

        return Ok(ApiResponse<AbsenceAppealDto>.Ok(result, "Đã từ chối đơn giải trình và gửi thông báo cho sinh viên."));
    }
}
