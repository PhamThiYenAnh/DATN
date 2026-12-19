using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Infrastructure.Persistence;

public static class DbInitializer
{
    // Deterministic GUIDs for idempotent Development seed data
    private static readonly Guid FacultyCnttId = Guid.Parse("10000000-0000-0000-0000-000000000001");
    private static readonly Guid FacultyKtId = Guid.Parse("10000000-0000-0000-0000-000000000002");
    private static readonly Guid FacultyNnId = Guid.Parse("10000000-0000-0000-0000-000000000003");

    private static readonly Guid OrgClbItId = Guid.Parse("20000000-0000-0000-0000-000000000001");
    private static readonly Guid OrgHsvId = Guid.Parse("20000000-0000-0000-0000-000000000002");

    private static readonly Guid UserAdminId = Guid.Parse("30000000-0000-0000-0000-000000000001");
    private static readonly Guid UserOrganizerId = Guid.Parse("30000000-0000-0000-0000-000000000002");
    private static readonly Guid UserStudent1Id = Guid.Parse("30000000-0000-0000-0000-000000000003");
    private static readonly Guid UserStudent2Id = Guid.Parse("30000000-0000-0000-0000-000000000004");

    private static readonly Guid DrlTc1Id = Guid.Parse("40000000-0000-0000-0000-000000000001");
    private static readonly Guid DrlTc2Id = Guid.Parse("40000000-0000-0000-0000-000000000002");
    private static readonly Guid DrlTc3Id = Guid.Parse("40000000-0000-0000-0000-000000000003");
    private static readonly Guid DrlTc4Id = Guid.Parse("40000000-0000-0000-0000-000000000004");

    private static readonly Guid EventWorkshopId = Guid.Parse("50000000-0000-0000-0000-000000000001");
    private static readonly Guid EventVolunteerId = Guid.Parse("50000000-0000-0000-0000-000000000002");

    public static async Task SeedAsync(
        StudentEventDbContext context,
        IPasswordHasher passwordHasher,
        ILogger? logger = null,
        CancellationToken cancellationToken = default)
    {
        if (context.Database.IsRelational())
        {
            await context.Database.MigrateAsync(cancellationToken);
        }
        else
        {
            await context.Database.EnsureCreatedAsync(cancellationToken);
        }

        // 1. Seed 3 Faculties
        if (!await context.Faculties.AnyAsync(cancellationToken))
        {
            context.Faculties.AddRange(
                new Faculty
                {
                    Id = FacultyCnttId,
                    Code = "CNTT",
                    Name = "Khoa Công nghệ Thông tin",
                    Description = "Đào tạo kỹ sư Phần mềm, Trí tuệ nhân tạo, Hệ thống thông tin và An toàn thông tin."
                },
                new Faculty
                {
                    Id = FacultyKtId,
                    Code = "KT",
                    Name = "Khoa Kinh tế & Quản trị Kinh doanh",
                    Description = "Đào tạo Quản trị kinh doanh, Tài chính - Ngân hàng và Thương mại điện tử."
                },
                new Faculty
                {
                    Id = FacultyNnId,
                    Code = "NN",
                    Name = "Khoa Ngoại ngữ",
                    Description = "Đào tạo Ngôn ngữ Anh, Ngôn ngữ Nhật và Ngôn ngữ Hàn Quốc."
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 3 sample faculties.");
        }

        // 2. Seed 2 Organizations (CLB / Đơn vị tổ chức)
        if (!await context.Organizations.AnyAsync(cancellationToken))
        {
            context.Organizations.AddRange(
                new Organization
                {
                    Id = OrgClbItId,
                    Code = "CLB-IT",
                    Name = "Câu lạc bộ Lập trình & Công nghệ (IT Club)",
                    Description = "CLB học thuật trực thuộc Khoa CNTT, tổ chức workshop kỹ thuật và hackathon.",
                    ContactEmail = "clb.it@university.edu.vn",
                    FacultyId = FacultyCnttId,
                    IsActive = true
                },
                new Organization
                {
                    Id = OrgHsvId,
                    Code = "HSV",
                    Name = "Hội Sinh viên Trường",
                    Description = "Đơn vị tổ chức các hoạt động phong trào, tình nguyện và rèn luyện cấp Trường.",
                    ContactEmail = "hoisinhvien@university.edu.vn",
                    FacultyId = null,
                    IsActive = true
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 2 sample organizations.");
        }

        // 3. Seed Sample Accounts (1 Admin, 1 Organizer CLB, 2 Students)
        if (!await context.Users.AnyAsync(cancellationToken))
        {
            context.Users.AddRange(
                new User
                {
                    Id = UserAdminId,
                    StudentCode = null,
                    Email = "admin@university.edu.vn",
                    PasswordHash = passwordHasher.Hash("Admin@123"),
                    FullName = "Quản trị viên Phòng CTSV",
                    Role = UserRole.Admin,
                    FacultyId = null,
                    OrganizationId = null,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserOrganizerId,
                    StudentCode = "CLB2024001",
                    Email = "organizer.it@university.edu.vn",
                    PasswordHash = passwordHasher.Hash("Organizer@123"),
                    FullName = "Nguyễn Minh Quân (Chủ nhiệm CLB IT)",
                    Role = UserRole.Organizer,
                    FacultyId = FacultyCnttId,
                    OrganizationId = OrgClbItId,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserStudent1Id,
                    StudentCode = "SV20240001",
                    Email = "sv01@university.edu.vn",
                    PasswordHash = passwordHasher.Hash("Student@123"),
                    FullName = "Trần Hoàng Anh",
                    Role = UserRole.Student,
                    FacultyId = FacultyCnttId,
                    OrganizationId = null,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserStudent2Id,
                    StudentCode = "SV20240002",
                    Email = "sv02@university.edu.vn",
                    PasswordHash = passwordHasher.Hash("Student@123"),
                    FullName = "Lê Thị Thu Hà",
                    Role = UserRole.Student,
                    FacultyId = FacultyKtId,
                    OrganizationId = null,
                    ReputationScore = 100,
                    IsActive = true
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 4 sample accounts (1 Admin, 1 Organizer, 2 Students).");
        }

        // 4. Seed 4 DRL Categories (Tiêu chí điểm rèn luyện)
        if (!await context.DrlCategories.AnyAsync(cancellationToken))
        {
            context.DrlCategories.AddRange(
                new DrlCategory
                {
                    Id = DrlTc1Id,
                    Code = "TC1",
                    Name = "Ý thức tham gia học tập & Nghiên cứu khoa học",
                    Description = "Hội thảo chuyên môn, workshop kỹ thuật, cuộc thi học thuật và NCKH sinh viên.",
                    MaxPoints = 20
                },
                new DrlCategory
                {
                    Id = DrlTc2Id,
                    Code = "TC2",
                    Name = "Ý thức chấp hành nội quy, quy chế nhà trường",
                    Description = "Tuần sinh hoạt công dân, phổ biến pháp luật và quy chế đào tạo.",
                    MaxPoints = 25
                },
                new DrlCategory
                {
                    Id = DrlTc3Id,
                    Code = "TC3",
                    Name = "Hoạt động Chính trị - Xã hội, Văn hóa, Văn nghệ, Thể thao",
                    Description = "Hội thao sinh viên, liên hoan văn nghệ, giao lưu CLB - Đội - Nhóm.",
                    MaxPoints = 20
                },
                new DrlCategory
                {
                    Id = DrlTc4Id,
                    Code = "TC4",
                    Name = "Ý thức công dân & Hoạt động Tình nguyện cộng đồng",
                    Description = "Hiến máu nhân đạo, Mùa hè xanh, Tiếp sức mùa thi và công tác xã hội.",
                    MaxPoints = 25
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 4 DRL categories.");
        }

        // 5. Seed 2 Sample Events
        if (!await context.Events.AnyAsync(cancellationToken))
        {
            var now = DateTimeOffset.UtcNow;

            context.Events.AddRange(
                new Event
                {
                    Id = EventWorkshopId,
                    Title = "Workshop: Clean Architecture với .NET 8, React & PostgreSQL",
                    Description = "Chia sẻ thực chiến thiết kế hệ thống web quy mô lớn, xử lý concurrency trên PostgreSQL và triển khai Docker Compose dành cho sinh viên CNTT.",
                    PosterUrl = "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200",
                    StartTime = now.AddDays(7),
                    EndTime = now.AddDays(7).AddHours(3),
                    RegistrationDeadline = now.AddDays(6),
                    LocationName = "Hội trường A1 - Cơ sở chính",
                    Latitude = 10.776889,
                    Longitude = 106.700806,
                    CheckInRadiusMeters = 150,
                    MaxCapacity = 120,
                    RegisteredCount = 0,
                    DrlPoints = 5,
                    Status = EventStatus.Approved,
                    RequireCheckOut = true,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    OrganizationId = OrgClbItId,
                    DrlCategoryId = DrlTc1Id,
                    CreatedByUserId = UserOrganizerId
                },
                new Event
                {
                    Id = EventVolunteerId,
                    Title = "Ngày hội Hiến máu Nhân đạo & Tình nguyện Cộng đồng 2026",
                    Description = "Chương trình hiến máu tình nguyện phối hợp cùng Hội Chữ thập đỏ, ghi nhận điểm rèn luyện tiêu chí tình nguyện và cấp giấy chứng nhận điện tử.",
                    PosterUrl = "https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=1200",
                    StartTime = now.AddDays(14),
                    EndTime = now.AddDays(14).AddHours(5),
                    RegistrationDeadline = now.AddDays(12),
                    LocationName = "Sảnh trung tâm Nhà B",
                    Latitude = 10.777210,
                    Longitude = 106.701420,
                    CheckInRadiusMeters = 200,
                    MaxCapacity = 200,
                    RegisteredCount = 0,
                    DrlPoints = 10,
                    Status = EventStatus.Approved,
                    RequireCheckOut = false,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    OrganizationId = OrgHsvId,
                    DrlCategoryId = DrlTc4Id,
                    CreatedByUserId = UserAdminId
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 2 sample events.");
        }
    }
}
