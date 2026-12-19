using FluentAssertions;
using StudentEvent.Application;
using StudentEvent.Domain.Entities;

namespace StudentEvent.Tests;

public class ArchitectureTests
{
    private static readonly string[] ForbiddenAssemblies =
    {
        "Microsoft.EntityFrameworkCore",
        "Npgsql",
        "Hangfire",
        "MailKit"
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
}
