using FluentAssertions;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using StudentEvent.Application;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Application.DTOs.Appeals;
using StudentEvent.Application.DTOs.Auth;
using StudentEvent.Application.DTOs.Certificates;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.DTOs.Permissions;
using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Application.DTOs.VipGuests;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Tests;

public class ArchitectureTests
{
    private static readonly string[] ForbiddenAssemblies =
    {
        "Microsoft.EntityFrameworkCore",
        "Npgsql",
        "Hangfire",
        "MailKit",
        "Microsoft.AspNetCore.SignalR",
        "StudentEvent.Infrastructure",
        "StudentEvent.API"
    };

    [Fact]
    public void Domain_Should_Not_Reference_Infrastructure_Packages()
    {
        var referencedNames = typeof(Event).Assembly
            .GetReferencedAssemblies()
            .Select(a => a.Name ?? string.Empty)
            .ToList();

        foreach (var forbidden in ForbiddenAssemblies)
        {
            referencedNames.Should().NotContain(
                name => name.StartsWith(forbidden, StringComparison.OrdinalIgnoreCase),
                $"StudentEvent.Domain must never reference {forbidden}");
        }
    }

    [Fact]
    public void Application_Should_Not_Reference_Infrastructure_Packages()
    {
        var referencedNames = typeof(DependencyInjection).Assembly
            .GetReferencedAssemblies()
            .Select(a => a.Name ?? string.Empty)
            .ToList();

        foreach (var forbidden in ForbiddenAssemblies)
        {
            referencedNames.Should().NotContain(
                name => name.StartsWith(forbidden, StringComparison.OrdinalIgnoreCase),
                $"StudentEvent.Application must never reference {forbidden}");
        }
    }

    [Fact]
    public void AddApplication_Should_Register_FluentValidators_For_All_Core_Request_DTOs()
    {
        var services = new ServiceCollection();
        services.AddApplication();
        using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();

        var requiredRequestTypes = new[]
        {
            typeof(LoginRequest),
            typeof(RegisterRequest),
            typeof(RefreshTokenRequest),
            typeof(UpdateProfileRequest),
            typeof(ChangePasswordRequest),
            typeof(ForgotPasswordRequest),
            typeof(ResetPasswordRequest),
            typeof(CreateEventRequest),
            typeof(UpdateEventRequest),
            typeof(RejectEventRequest),
            typeof(CancelEventRequest),
            typeof(AssignEventManagerRequest),
            typeof(AssignEventScannersRequest),
            typeof(RegisterEventRequest),
            typeof(ScanDynamicQrRequest),
            typeof(ScanTicketRequest),
            typeof(ConfirmScanRequest),
            typeof(SubmitFeedbackRequest),
            typeof(CreateAbsenceAppealRequest),
            typeof(ApproveAppealRequest),
            typeof(RejectAppealRequest),
            typeof(CreateFacultyRequest),
            typeof(UpdateFacultyRequest),
            typeof(CreateDrlCategoryRequest),
            typeof(UpdateDrlCategoryRequest),
            typeof(CreateSemesterRequest),
            typeof(UpdateSemesterRequest),
            typeof(AdminCreateUserRequest),
            typeof(AdminUpdateUserRequest),
            typeof(AdjustReputationRequest),
            typeof(UpdateEventManagerPermissionsRequest),
            typeof(UpsertEventStaffPermissionRequest),
            typeof(CreateVipGuestRequest),
            typeof(UpdateVipGuestRequest),
            typeof(UpdateRegistrationTierRequest)
        };

        foreach (var dtoType in requiredRequestTypes)
        {
            var validatorType = typeof(IValidator<>).MakeGenericType(dtoType);
            var resolved = scope.ServiceProvider.GetService(validatorType);
            resolved.Should().NotBeNull($"A FluentValidation validator must be registered for {dtoType.Name}");
        }
    }
}
