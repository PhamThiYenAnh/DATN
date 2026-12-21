using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using StudentEvent.Application.Services;

namespace StudentEvent.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);

        services.AddSingleton<IQrSecurityService, QrSecurityService>();

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<ICatalogService, CatalogService>();
        services.AddScoped<IAdminMasterDataService, AdminMasterDataService>();
        services.AddScoped<IAdminUserService, AdminUserService>();
        services.AddScoped<IWaitlistPromotionService, WaitlistPromotionService>();
        services.AddScoped<IEventService, EventService>();
        services.AddScoped<IEventPermissionService, EventPermissionService>();
        services.AddScoped<IVipGuestService, VipGuestService>();
        services.AddScoped<IEventRecommendationService, EventRecommendationService>();
        services.AddScoped<IRegistrationService, RegistrationService>();
        services.AddScoped<ICheckInService, CheckInService>();
        services.AddScoped<IDrlService, DrlService>();
        services.AddScoped<ICertificateService, CertificateService>();
        services.AddScoped<IAbsenceAppealService, AbsenceAppealService>();

        return services;
    }
}
