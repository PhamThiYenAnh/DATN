using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Application.Services;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Roles = "Admin")]
public class AdminUsersController : ControllerBase
{
    private const string ExcelMimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private const long MaxExcelSizeBytes = 5 * 1024 * 1024;

    private readonly IAdminUserService _adminUserService;

    public AdminUsersController(IAdminUserService adminUserService)
    {
        _adminUserService = adminUserService;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponse<PagedResult<AdminUserDto>>>> GetUsers(
        [FromQuery] AdminUserFilterRequest filter,
        CancellationToken cancellationToken)
    {
        var result = await _adminUserService.GetUsersAsync(filter, cancellationToken);
        return Ok(ApiResponse<PagedResult<AdminUserDto>>.Ok(result));
    }

    [HttpPost]
    public async Task<ActionResult<ApiResponse<AdminUserDto>>> CreateUser(
        [FromBody] AdminCreateUserRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _adminUserService.CreateUserAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<AdminUserDto>.Ok(result, "Tạo tài khoản mới thành công."));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponse<AdminUserDto>>> UpdateUser(
        Guid id,
        [FromBody] AdminUpdateUserRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _adminUserService.UpdateUserAsync(id, User.GetRequiredUserId(), request, cancellationToken);
        return Ok(ApiResponse<AdminUserDto>.Ok(result, "Cập nhật thông tin tài khoản thành công."));
    }

    [HttpPatch("{id:guid}/status")]
    public async Task<ActionResult<ApiResponse<AdminUserDto>>> UpdateUserStatus(
        Guid id,
        [FromBody] UpdateUserStatusRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _adminUserService.UpdateUserStatusAsync(id, User.GetRequiredUserId(), request, cancellationToken);
        var msg = result.IsActive ? "Đã mở khóa tài khoản." : "Đã khóa tài khoản và thu hồi toàn bộ phiên đăng nhập.";
        return Ok(ApiResponse<AdminUserDto>.Ok(result, msg));
    }

    [HttpPost("{id:guid}/adjust-reputation")]
    public async Task<ActionResult<ApiResponse<AdminUserDto>>> AdjustReputation(
        Guid id,
        [FromBody] AdjustReputationRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _adminUserService.AdjustReputationAsync(id, request, cancellationToken);
        return Ok(ApiResponse<AdminUserDto>.Ok(result, "Đã điều chỉnh điểm uy tín sinh viên thành công."));
    }

    [HttpGet("import-template")]
    public IActionResult DownloadImportTemplate()
    {
        var (bytes, fileName) = _adminUserService.GenerateStudentImportTemplate();
        return File(bytes, ExcelMimeType, fileName);
    }

    [HttpPost("import-students")]
    [RequestSizeLimit(MaxExcelSizeBytes)]
    public async Task<ActionResult<ApiResponse<StudentImportResultDto>>> ImportStudents(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
        {
            throw new ValidationException("file", "Vui lòng chọn tệp Excel (.xlsx) danh sách sinh viên.");
        }

        if (file.Length > MaxExcelSizeBytes)
        {
            throw new ValidationException("file", "Dung lượng file Excel tối đa 5MB.");
        }

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (ext != ".xlsx")
        {
            throw new ValidationException("file", "Chỉ hỗ trợ định dạng file Excel .xlsx.");
        }

        await using var stream = file.OpenReadStream();
        var result = await _adminUserService.ImportStudentsFromExcelAsync(stream, cancellationToken);
        var message = $"Hoàn tất import: thành công {result.SuccessCount}/{result.TotalRows} sinh viên.";
        return Ok(ApiResponse<StudentImportResultDto>.Ok(result, message));
    }
}
