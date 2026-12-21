using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Application.Services;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Roles = "Admin")]
public class AdminMasterDataController : ControllerBase
{
    private readonly IAdminMasterDataService _masterDataService;

    public AdminMasterDataController(IAdminMasterDataService masterDataService)
    {
        _masterDataService = masterDataService;
    }

    // --- Faculties / University Units ---

    [HttpGet("faculties")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<FacultyDto>>>> GetFaculties(CancellationToken cancellationToken) =>
        Ok(ApiResponse<IReadOnlyList<FacultyDto>>.Ok(await _masterDataService.GetFacultiesAsync(cancellationToken)));

    [HttpPost("faculties")]
    public async Task<ActionResult<ApiResponse<FacultyDto>>> CreateFaculty(
        [FromBody] CreateFacultyRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.CreateFacultyAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<FacultyDto>.Ok(result, "Tạo Khoa / Đơn vị thành công."));
    }

    [HttpPut("faculties/{id:guid}")]
    public async Task<ActionResult<ApiResponse<FacultyDto>>> UpdateFaculty(
        Guid id,
        [FromBody] UpdateFacultyRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.UpdateFacultyAsync(id, request, cancellationToken);
        return Ok(ApiResponse<FacultyDto>.Ok(result, "Cập nhật Khoa / Đơn vị thành công."));
    }

    [HttpPatch("faculties/{id:guid}/status")]
    public async Task<ActionResult<ApiResponse<FacultyDto>>> ToggleFacultyStatus(
        Guid id,
        [FromBody] ToggleFacultyStatusRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.ToggleFacultyStatusAsync(id, request, cancellationToken);
        var msg = result.IsActive ? "Đã mở hoạt động Khoa / Đơn vị." : "Đã tạm ngừng Khoa / Đơn vị.";
        return Ok(ApiResponse<FacultyDto>.Ok(result, msg));
    }

    [HttpDelete("faculties/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteFaculty(Guid id, CancellationToken cancellationToken)
    {
        await _masterDataService.DeleteFacultyAsync(id, cancellationToken);
        return Ok(ApiResponse<object>.Ok(new { Deleted = true }, "Đã xóa Khoa / Đơn vị."));
    }

    // --- DRL Categories ---

    [HttpGet("drl-categories")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<DrlCategoryDto>>>> GetDrlCategories(CancellationToken cancellationToken) =>
        Ok(ApiResponse<IReadOnlyList<DrlCategoryDto>>.Ok(await _masterDataService.GetDrlCategoriesAsync(cancellationToken)));

    [HttpPost("drl-categories")]
    public async Task<ActionResult<ApiResponse<DrlCategoryDto>>> CreateDrlCategory(
        [FromBody] CreateDrlCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.CreateDrlCategoryAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<DrlCategoryDto>.Ok(result, "Tạo tiêu chí ĐRL thành công."));
    }

    [HttpPut("drl-categories/{id:guid}")]
    public async Task<ActionResult<ApiResponse<DrlCategoryDto>>> UpdateDrlCategory(
        Guid id,
        [FromBody] UpdateDrlCategoryRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.UpdateDrlCategoryAsync(id, request, cancellationToken);
        return Ok(ApiResponse<DrlCategoryDto>.Ok(result, "Cập nhật tiêu chí ĐRL thành công."));
    }

    [HttpDelete("drl-categories/{id:guid}")]
    public async Task<ActionResult<ApiResponse<object>>> DeleteDrlCategory(Guid id, CancellationToken cancellationToken)
    {
        await _masterDataService.DeleteDrlCategoryAsync(id, cancellationToken);
        return Ok(ApiResponse<object>.Ok(new { Deleted = true }, "Đã xóa tiêu chí ĐRL."));
    }

    // --- Semesters ---

    [HttpGet("semesters")]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SemesterDto>>>> GetSemesters(CancellationToken cancellationToken) =>
        Ok(ApiResponse<IReadOnlyList<SemesterDto>>.Ok(await _masterDataService.GetSemestersAsync(cancellationToken)));

    [HttpPost("semesters")]
    public async Task<ActionResult<ApiResponse<SemesterDto>>> CreateSemester(
        [FromBody] CreateSemesterRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.CreateSemesterAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<SemesterDto>.Ok(result, "Tạo học kỳ mới thành công."));
    }

    [HttpPut("semesters/{id:guid}")]
    public async Task<ActionResult<ApiResponse<SemesterDto>>> UpdateSemester(
        Guid id,
        [FromBody] UpdateSemesterRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.UpdateSemesterAsync(id, request, cancellationToken);
        return Ok(ApiResponse<SemesterDto>.Ok(result, "Cập nhật học kỳ thành công."));
    }

    [HttpPatch("semesters/{id:guid}/set-current")]
    public async Task<ActionResult<ApiResponse<SemesterDto>>> SetCurrentSemester(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.SetCurrentSemesterAsync(id, cancellationToken);
        return Ok(ApiResponse<SemesterDto>.Ok(result, $"Đã đặt \"{result.Name}\" làm học kỳ hiện tại."));
    }

    [HttpPatch("semesters/{id:guid}/lock")]
    public async Task<ActionResult<ApiResponse<SemesterDto>>> ToggleSemesterLock(
        Guid id,
        [FromBody] ToggleSemesterLockRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _masterDataService.ToggleSemesterLockAsync(id, request, cancellationToken);
        var msg = result.IsLocked
            ? $"Đã chốt sổ điểm rèn luyện cho \"{result.Name}\"."
            : $"Đã mở lại sổ điểm rèn luyện cho \"{result.Name}\".";
        return Ok(ApiResponse<SemesterDto>.Ok(result, msg));
    }
}
