using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.API.Extensions;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Drl;
using StudentEvent.Application.Services;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class DrlController : ControllerBase
{
    private const string ExcelMimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private readonly IDrlService _drlService;

    public DrlController(IDrlService drlService)
    {
        _drlService = drlService;
    }

    [HttpGet("drl/my-summary")]
    [Authorize(Roles = "Student")]
    public async Task<ActionResult<ApiResponse<DrlSummaryDto>>> GetMySummary(CancellationToken cancellationToken)
    {
        var result = await _drlService.GetMySummaryAsync(User.GetRequiredUserId(), cancellationToken);
        return Ok(ApiResponse<DrlSummaryDto>.Ok(result));
    }

    [HttpGet("events/{eventId:guid}/export-drl")]
    [Authorize(Roles = "Organizer,Admin")]
    public async Task<IActionResult> ExportEventDrl(Guid eventId, CancellationToken cancellationToken)
    {
        var (bytes, fileName) = await _drlService.ExportEventDrlExcelAsync(eventId, cancellationToken);
        return File(bytes, ExcelMimeType, fileName);
    }

    [HttpGet("drl/export-all")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ExportAllDrl(CancellationToken cancellationToken)
    {
        var (bytes, fileName) = await _drlService.ExportAllDrlExcelAsync(cancellationToken);
        return File(bytes, ExcelMimeType, fileName);
    }
}
