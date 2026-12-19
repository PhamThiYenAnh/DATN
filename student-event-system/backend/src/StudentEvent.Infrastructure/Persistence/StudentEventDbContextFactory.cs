using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace StudentEvent.Infrastructure.Persistence;

/// <summary>
/// Enables EF Core CLI tooling (dotnet ef migrations add / script) without requiring
/// a live PostgreSQL instance or full API startup during migration generation.
/// </summary>
public class StudentEventDbContextFactory : IDesignTimeDbContextFactory<StudentEventDbContext>
{
    public StudentEventDbContext CreateDbContext(string[] args)
    {
        var connectionString =
            Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? "Host=localhost;Port=5432;Database=student_event_db;Username=postgres;Password=postgres_dev_password_change_me";

        var optionsBuilder = new DbContextOptionsBuilder<StudentEventDbContext>();
        optionsBuilder.UseNpgsql(connectionString, npgsql =>
            npgsql.MigrationsAssembly(typeof(StudentEventDbContext).Assembly.FullName));

        return new StudentEventDbContext(optionsBuilder.Options);
    }
}
