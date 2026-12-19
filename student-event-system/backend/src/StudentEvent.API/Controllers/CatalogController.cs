using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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

    [HttpGet("organizations")]
    [AllowAnonymous]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<OrganizationDto>>>> GetOrganizations(
        CancellationToken cancellationToken) =>
        Ok(ApiResponse<IReadOnlyList<OrganizationDto>>.Ok(await _catalogService.GetOrganizationsAsync(cancellationToken)));
}
