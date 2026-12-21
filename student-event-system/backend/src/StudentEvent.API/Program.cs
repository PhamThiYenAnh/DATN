using StudentEvent.API.Extensions;
using StudentEvent.API.Hubs;
using StudentEvent.API.Middlewares;
using StudentEvent.Application;
using StudentEvent.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddApiServices(builder.Configuration);

var app = builder.Build();

app.UseForwardedHeaders();
app.UseMiddleware<GlobalExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("/swagger/v1/swagger.json", "Student Event API v1");
    });

    await app.InitializeDatabaseInDevelopmentAsync();
}

app.UseStaticFiles();
app.UseCors(ServiceCollectionExtensions.CorsPolicyName);
app.UseAuthentication();
app.UseAuthorization();

app.ConfigureHangfirePipeline();

app.MapHealthChecks("/health");
app.MapHub<EventRealtimeHub>("/hubs/realtime");
app.MapControllers();

app.Run();
