using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StudentEvent.Application.Common;

namespace StudentEvent.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController : ControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    public ActionResult<ApiResponse<object>> Get() =>
        Ok(ApiResponse<object>.Ok(new
        {
            Service = "StudentEvent.API",
            Status = "Healthy",
            UtcNow = DateTimeOffset.UtcNow
        }));
}
