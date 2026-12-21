using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Application.Services;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
public class CatalogController : ControllerBase
{
    private readonly ICatalogService _catalogService;

    public CatalogController(ICatalogService catalogService)
    {
        _catalogService = catalogService;
    }

    [HttpGet("drl-categories")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<DrlCategoryDto>>>> GetDrlCategories(
        CancellationToken cancellationToken) =>
        Ok(ApiResponse<IReadOnlyList<DrlCategoryDto>>.Ok(await _catalogService.GetDrlCategoriesAsync(cancellationToken)));

    [HttpGet("faculties")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<FacultyDto>>>> GetFaculties(
        CancellationToken cancellationToken) =>
        Ok(ApiResponse<IReadOnlyList<FacultyDto>>.Ok(await _catalogService.GetFacultiesAsync(cancellationToken)));

    [HttpGet("catalog/faculties/{id:guid}")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<FacultyProfileDto>>> GetFacultyProfile(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetFacultyProfileAsync(
            id,
            User.TryGetUserId(),
            cancellationToken);
        return Ok(ApiResponse<FacultyProfileDto>.Ok(result));
    }

    [HttpPost("catalog/faculties/{id:guid}/follow")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<FacultyFollowResultDto>>> FollowFaculty(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _catalogService.FollowFacultyAsync(
            id,
            User.GetRequiredUserId(),
            cancellationToken);
        return Ok(ApiResponse<FacultyFollowResultDto>.Ok(result, "Đã theo dõi Khoa / Đơn vị thành công."));
    }

    [HttpDelete("catalog/faculties/{id:guid}/follow")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<FacultyFollowResultDto>>> UnfollowFaculty(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _catalogService.UnfollowFacultyAsync(
            id,
            User.GetRequiredUserId(),
            cancellationToken);
        return Ok(ApiResponse<FacultyFollowResultDto>.Ok(result, "Đã hủy theo dõi Khoa / Đơn vị."));
    }

    [HttpGet("semesters")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<SemesterDto>>>> GetSemesters(
        CancellationToken cancellationToken) =>
        Ok(ApiResponse<IReadOnlyList<SemesterDto>>.Ok(await _catalogService.GetSemestersAsync(cancellationToken)));
}
