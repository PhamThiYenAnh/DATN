using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Auth;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private static readonly string[] AllowedAvatarExtensions = { ".jpg", ".jpeg", ".png", ".webp" };
    private const long MaxAvatarSizeBytes = 5 * 1024 * 1024;

    private readonly IAuthService _authService;

    public AuthController(IAuthService authService)
    {
        _authService = authService;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Login(
        [FromBody] LoginRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _authService.LoginAsync(request, cancellationToken);
        return Ok(ApiResponse<AuthResponse>.Ok(result, "Đăng nhập thành công."));
    }

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _authService.RegisterAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<AuthResponse>.Ok(result, "Đăng ký tài khoản thành công."));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Refresh(
        [FromBody] RefreshTokenRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _authService.RefreshTokenAsync(request, cancellationToken);
        return Ok(ApiResponse<AuthResponse>.Ok(result, "Làm mới phiên đăng nhập thành công."));
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> Logout(
        [FromBody] RefreshTokenRequest request,
        CancellationToken cancellationToken)
    {
        await _authService.RevokeRefreshTokenAsync(request, cancellationToken);
        return Ok(ApiResponse<object>.Ok(new { Revoked = true }, "Đăng xuất thành công."));
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<UserSummaryDto>>> Me(CancellationToken cancellationToken)
    {
        var userId = User.GetRequiredUserId();
        var result = await _authService.GetCurrentUserAsync(userId, cancellationToken);
        return Ok(ApiResponse<UserSummaryDto>.Ok(result));
    }

    [HttpGet("reputation-logs")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ReputationLogDto>>>> GetReputationLogs(
        [FromQuery] Guid? userId,
        CancellationToken cancellationToken)
    {
        var result = await _authService.GetReputationLogsAsync(
            User.GetRequiredUserId(),
            User.GetRequiredRole(),
            userId,
            cancellationToken);
        return Ok(ApiResponse<IReadOnlyList<ReputationLogDto>>.Ok(result));
    }

    [HttpPut("profile")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<UserSummaryDto>>> UpdateProfile(
        [FromBody] UpdateProfileRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _authService.UpdateProfileAsync(User.GetRequiredUserId(), request, cancellationToken);
        return Ok(ApiResponse<UserSummaryDto>.Ok(result, "Cập nhật hồ sơ cá nhân thành công."));
    }

    [HttpPost("avatar")]
    [Authorize]
    [RequestSizeLimit(MaxAvatarSizeBytes)]
    public async Task<ActionResult<ApiResponse<UserSummaryDto>>> UploadAvatar(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            throw new ValidationException("file", "Vui lòng chọn tệp ảnh đại diện.");
        }

        if (file.Length > MaxAvatarSizeBytes)
        {
            throw new ValidationException("file", "Dung lượng ảnh đại diện tối đa 5MB.");
        }

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedAvatarExtensions.Contains(ext))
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

        var result = await _authService.UpdateAvatarAsync(User.GetRequiredUserId(), stream, file.FileName, cancellationToken);
        return Ok(ApiResponse<UserSummaryDto>.Ok(result, "Cập nhật ảnh đại diện thành công."));
    }

    [HttpPost("change-password")]
    [Authorize]
    public async Task<ActionResult<ApiResponse<object>>> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        await _authService.ChangePasswordAsync(User.GetRequiredUserId(), request, cancellationToken);
        return Ok(ApiResponse<object>.Ok(new { Changed = true }, "Đổi mật khẩu thành công. Các phiên đăng nhập cũ đã được thu hồi."));
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> ForgotPassword(
        [FromBody] ForgotPasswordRequest request,
        CancellationToken cancellationToken)
    {
        await _authService.ForgotPasswordAsync(request, cancellationToken);
        return Ok(ApiResponse<object>.Ok(
            new { Sent = true },
            "Nếu email tồn tại trong hệ thống, mã xác nhận khôi phục mật khẩu đã được gửi tới hộp thư của bạn."));
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<object>>> ResetPassword(
        [FromBody] ResetPasswordRequest request,
        CancellationToken cancellationToken)
    {
        await _authService.ResetPasswordAsync(request, cancellationToken);
        return Ok(ApiResponse<object>.Ok(new { Reset = true }, "Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại."));
    }
}
