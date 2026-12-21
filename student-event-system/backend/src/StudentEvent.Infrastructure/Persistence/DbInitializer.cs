using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StudentEvent.Application.Common;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Infrastructure.Persistence;

public static class DbInitializer
{
    // Deterministic GUIDs for idempotent DNU 4-role seed data
    private static readonly Guid FacultyCnttId = Guid.Parse("10000000-0000-0000-0000-000000000001");
    private static readonly Guid FacultyQtkdId = Guid.Parse("10000000-0000-0000-0000-000000000002");
    private static readonly Guid FacultyYdId = Guid.Parse("10000000-0000-0000-0000-000000000003");
    private static readonly Guid FacultyCtsvId = Guid.Parse("10000000-0000-0000-0000-000000000004");

    private static readonly Guid UserAdminId = Guid.Parse("30000000-0000-0000-0000-000000000001");
    private static readonly Guid UserManagerCnttId = Guid.Parse("30000000-0000-0000-0000-000000000002");
    private static readonly Guid UserManagerCtsvId = Guid.Parse("30000000-0000-0000-0000-000000000003");
    private static readonly Guid UserScanner1Id = Guid.Parse("30000000-0000-0000-0000-000000000004");
    private static readonly Guid UserScanner2Id = Guid.Parse("30000000-0000-0000-0000-000000000005");
    private static readonly Guid UserStudent1Id = Guid.Parse("30000000-0000-0000-0000-000000000006");
    private static readonly Guid UserStudent2Id = Guid.Parse("30000000-0000-0000-0000-000000000007");

    private static readonly Guid DrlTc1Id = Guid.Parse("40000000-0000-0000-0000-000000000001");
    private static readonly Guid DrlTc2Id = Guid.Parse("40000000-0000-0000-0000-000000000002");
    private static readonly Guid DrlTc3Id = Guid.Parse("40000000-0000-0000-0000-000000000003");
    private static readonly Guid DrlTc4Id = Guid.Parse("40000000-0000-0000-0000-000000000004");

    private static readonly Guid EventChaoTanK20Id = Guid.Parse("50000000-0000-0000-0000-000000000001");
    private static readonly Guid EventChaoTanK19Id = Guid.Parse("50000000-0000-0000-0000-000000000002");
    private static readonly Guid EventGiotHongId = Guid.Parse("50000000-0000-0000-0000-000000000003");
    private static readonly Guid EventTamBanhId = Guid.Parse("50000000-0000-0000-0000-000000000004");
    private static readonly Guid EventJobFairId = Guid.Parse("50000000-0000-0000-0000-000000000005");
    private static readonly Guid EventHoiThaoCnttId = Guid.Parse("50000000-0000-0000-0000-000000000006");
    private static readonly Guid EventDaiNamGamesId = Guid.Parse("50000000-0000-0000-0000-000000000007");
    private static readonly Guid EventNckhSvId = Guid.Parse("50000000-0000-0000-0000-000000000008");

    private static readonly Guid SemesterHk1Id = Guid.Parse("60000000-0000-0000-0000-000000000001");
    private static readonly Guid SemesterHk2Id = Guid.Parse("60000000-0000-0000-0000-000000000002");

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

        // 1. Seed 4 DNU Faculties / Units
        if (!await context.Faculties.AnyAsync(cancellationToken))
        {
            context.Faculties.AddRange(
                new Faculty
                {
                    Id = FacultyCnttId,
                    Code = "CNTT",
                    Name = "Khoa Công nghệ Thông tin",
                    Description = "Đào tạo kỹ sư Công nghệ phần mềm, Trí tuệ nhân tạo, Hệ thống thông tin và An toàn thông tin tại Đại học Đại Nam.",
                    ContactEmail = "cntt@dainam.edu.vn",
                    IsActive = true
                },
                new Faculty
                {
                    Id = FacultyQtkdId,
                    Code = "QTKD",
                    Name = "Khoa Quản trị Kinh doanh",
                    Description = "Đào tạo Quản trị kinh doanh, Digital Marketing, Thương mại điện tử và Khởi nghiệp đổi mới sáng tạo.",
                    ContactEmail = "qtkd@dainam.edu.vn",
                    IsActive = true
                },
                new Faculty
                {
                    Id = FacultyYdId,
                    Code = "YD",
                    Name = "Khoa Y - Dược",
                    Description = "Khối ngành Sức khỏe Trường Đại học Đại Nam: Y khoa, Dược học, Điều dưỡng và hoạt động y tế cộng đồng.",
                    ContactEmail = "yduoc@dainam.edu.vn",
                    IsActive = true
                },
                new Faculty
                {
                    Id = FacultyCtsvId,
                    Code = "CTSV",
                    Name = "Phòng Công tác Sinh viên & Đoàn Trường",
                    Description = "Đơn vị chủ trì tổ chức hoạt động rèn luyện, phong trào sinh viên, thiện nguyện và kết nối cộng đồng toàn Trường ĐH Đại Nam.",
                    ContactEmail = "ctsv@dainam.edu.vn",
                    IsActive = true
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 4 DNU faculties/units.");
        }

        // 2. Seed 7 Canonical Accounts covering all 4 DNU Roles
        if (!await context.Users.AnyAsync(cancellationToken))
        {
            context.Users.AddRange(
                new User
                {
                    Id = UserAdminId,
                    StudentCode = "ADMIN",
                    Email = "admin@dainam.edu.vn",
                    PasswordHash = passwordHasher.Hash("admin123"),
                    FullName = "Quản trị viên Phòng CTSV",
                    PhoneNumber = "02435577799",
                    Role = UserRole.Admin,
                    FacultyId = FacultyCtsvId,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserManagerCnttId,
                    StudentCode = "CHUNHIEM",
                    Email = "chunhiem@dainam.edu.vn",
                    PasswordHash = passwordHasher.Hash("chunhiem123"),
                    FullName = "ThS. Nguyễn Minh Quân",
                    PhoneNumber = "0912345601",
                    Role = UserRole.EventManager,
                    FacultyId = FacultyCnttId,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserManagerCtsvId,
                    StudentCode = "CHUNHIEM2",
                    Email = "chunhiem2@dainam.edu.vn",
                    PasswordHash = passwordHasher.Hash("chunhiem123"),
                    FullName = "ThS. Lê Thu Hà",
                    PhoneNumber = "0912345602",
                    Role = UserRole.EventManager,
                    FacultyId = FacultyCtsvId,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserScanner1Id,
                    StudentCode = "SOATVE",
                    Email = "soatve@dainam.edu.vn",
                    PasswordHash = passwordHasher.Hash("soatve123"),
                    FullName = "Phạm Quốc Bảo",
                    PhoneNumber = "0912345611",
                    Role = UserRole.TicketScanner,
                    FacultyId = FacultyCtsvId,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserScanner2Id,
                    StudentCode = "SOATVE2",
                    Email = "soatve2@dainam.edu.vn",
                    PasswordHash = passwordHasher.Hash("soatve123"),
                    FullName = "Đỗ Khánh Linh",
                    PhoneNumber = "0912345612",
                    Role = UserRole.TicketScanner,
                    FacultyId = FacultyCnttId,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserStudent1Id,
                    StudentCode = "SINHVIEN",
                    Email = "sinhvien@dainam.edu.vn",
                    PasswordHash = passwordHasher.Hash("sinhvien123"),
                    FullName = "Trần Hoàng Anh",
                    PhoneNumber = "0988123401",
                    Role = UserRole.Student,
                    FacultyId = FacultyCnttId,
                    ReputationScore = 100,
                    IsActive = true
                },
                new User
                {
                    Id = UserStudent2Id,
                    StudentCode = "1671020002",
                    Email = "sv02@dainam.edu.vn",
                    PasswordHash = passwordHasher.Hash("sinhvien123"),
                    FullName = "Nguyễn Mai Phương",
                    PhoneNumber = "0988123402",
                    Role = UserRole.Student,
                    FacultyId = FacultyQtkdId,
                    ReputationScore = 100,
                    IsActive = true
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 7 DNU accounts across all 4 roles.");
        }

        // 3. Seed 4 DRL Categories
        if (!await context.DrlCategories.AnyAsync(cancellationToken))
        {
            context.DrlCategories.AddRange(
                new DrlCategory
                {
                    Id = DrlTc1Id,
                    Code = "TC1",
                    Name = "Ý thức tham gia học tập & Nghiên cứu khoa học",
                    Description = "Hội thảo chuyên môn, workshop kỹ thuật, cuộc thi học thuật và NCKH sinh viên DNU.",
                    MaxPoints = 20
                },
                new DrlCategory
                {
                    Id = DrlTc2Id,
                    Code = "TC2",
                    Name = "Ý thức chấp hành nội quy, quy chế nhà trường",
                    Description = "Tuần sinh hoạt công dân, phổ biến pháp luật, an toàn thông tin và quy chế đào tạo.",
                    MaxPoints = 25
                },
                new DrlCategory
                {
                    Id = DrlTc3Id,
                    Code = "TC3",
                    Name = "Hoạt động Chính trị - Xã hội, Văn hóa, Văn nghệ, Thể thao",
                    Description = "Hội thao sinh viên, đêm nhạc Acoustic, liên hoan văn nghệ và giao lưu toàn Trường.",
                    MaxPoints = 20
                },
                new DrlCategory
                {
                    Id = DrlTc4Id,
                    Code = "TC4",
                    Name = "Ý thức công dân & Hoạt động Tình nguyện cộng đồng",
                    Description = "Hiến máu nhân đạo, Chủ nhật Xanh, Tiếp sức mùa thi và công tác xã hội vì cộng đồng.",
                    MaxPoints = 25
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 4 DRL categories.");
        }

        // 4. Seed 2 Semesters (2026-2027-HK1 current, 2026-2027-HK2)
        if (!await context.Semesters.AnyAsync(cancellationToken))
        {
            var now = DateTimeOffset.UtcNow;
            var hk1Start = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero).AddMonths(-2);
            var hk1End = hk1Start.AddMonths(5).AddSeconds(-1);
            var hk2Start = hk1End.AddSeconds(1);
            var hk2End = hk2Start.AddMonths(5).AddSeconds(-1);

            context.Semesters.AddRange(
                new Semester
                {
                    Id = SemesterHk1Id,
                    Code = "2026-2027-HK1",
                    Name = "Học kỳ 1 - Năm học 2026-2027",
                    StartDate = hk1Start,
                    EndDate = hk1End,
                    IsCurrent = true,
                    IsLocked = false
                },
                new Semester
                {
                    Id = SemesterHk2Id,
                    Code = "2026-2027-HK2",
                    Name = "Học kỳ 2 - Năm học 2026-2027",
                    StartDate = hk2Start,
                    EndDate = hk2End,
                    IsCurrent = false,
                    IsLocked = false
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 2 DNU semesters.");
        }

        // 5. Seed 8 Authentic DNU Events with real Phố Xốm GPS coordinates, Manager/TicketScanner assignments & sample tickets
        if (!await context.Events.AnyAsync(cancellationToken))
        {
            var now = DateTimeOffset.UtcNow;

            // Real GPS coordinates of Dai Nam University — Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội
            const double plazaLat = 20.94711;
            const double plazaLng = 105.75925;
            const double gd1Lat = 20.94745;
            const double gd1Lng = 105.75895;
            const double gd2CnttLat = 20.94685;
            const double gd2CnttLng = 105.75955;
            const double stadiumLat = 20.94650;
            const double stadiumLng = 105.75840;

            var events = new[]
            {
                new Event
                {
                    Id = EventHoiThaoCnttId,
                    Title = "Hội thảo Khoa CNTT: Ứng dụng AI, Cloud Native & An toàn thông tin Kỷ nguyên số",
                    Description = "Chương trình giao lưu chuyên đề cùng chuyên gia công nghệ & doanh nghiệp phần mềm dành cho sinh viên Khoa Công nghệ Thông tin Trường Đại học Đại Nam. Nội dung xoay quanh kỹ năng làm việc cùng trợ lý AI, thiết kế hệ thống Cloud Native, bảo mật ứng dụng và định hướng nghề nghiệp kỹ sư phần mềm trong kỷ nguyên số. Sinh viên tham dự đầy đủ Check-in & Check-out được cộng +6 ĐRL Tiêu chí Học tập và cấp chứng nhận điện tử.",
                    PosterUrl = "/assets/dnu/real/hoi-thao-cntt-ai.jpg",
                    // Starts in 40 minutes so TicketScanner & Dynamic QR check-in window (StartTime - 60m) is immediately live!
                    StartTime = now.AddMinutes(40),
                    EndTime = now.AddHours(4),
                    RegistrationDeadline = now.AddMinutes(40),
                    LocationName = "Hội trường Lớn Tòa GD1 - Khoa CNTT DNU",
                    Latitude = gd2CnttLat,
                    Longitude = gd2CnttLng,
                    CheckInRadiusMeters = 150,
                    MaxCapacity = 200,
                    RegisteredCount = 2,
                    DrlPoints = 6,
                    Status = EventStatus.Approved,
                    RequireCheckOut = true,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyCnttId,
                    DrlCategoryId = DrlTc1Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserAdminId,
                    ManagerUserId = UserManagerCnttId
                },
                new Event
                {
                    Id = EventChaoTanK20Id,
                    Title = "Đại nhạc hội Chào tân sinh viên K20 — \"Bừng sắc Đại Nam\"",
                    Description = "Sự kiện nghệ thuật thường niên quy mô lớn nhất năm học do Trường Đại học Đại Nam tổ chức chào đón thế hệ tân sinh viên K20. Không gian sân khấu 360 độ hoành tráng tại Quảng trường Trung tâm với hệ thống âm thanh ánh sáng hiện đại, màn trình diễn bùng nổ của dàn nghệ sĩ khách mời và các tiết mục đặc sắc mang đậm sắc cam Đại Nam. Sinh viên đăng ký vé QR điện tử để soát vé tại cổng và ghi nhận +10 ĐRL.",
                    PosterUrl = "/assets/dnu/real/chao-tan-k20.jpg",
                    StartTime = now.AddDays(3),
                    EndTime = now.AddDays(3).AddHours(4),
                    RegistrationDeadline = now.AddDays(2),
                    LocationName = "Quảng trường Trung tâm - Số 1 Phố Xốm, Hà Đông",
                    Latitude = plazaLat,
                    Longitude = plazaLng,
                    CheckInRadiusMeters = 250,
                    MaxCapacity = 500,
                    RegisteredCount = 2,
                    DrlPoints = 10,
                    Status = EventStatus.Approved,
                    RequireCheckOut = false,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyCtsvId,
                    DrlCategoryId = DrlTc3Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserAdminId,
                    ManagerUserId = UserManagerCtsvId
                },
                new Event
                {
                    Id = EventChaoTanK19Id,
                    Title = "Đại nhạc hội Chào tân sinh viên K19 — \"Đánh thức khát vọng – Kiến tạo tương lai\"",
                    Description = "Chuỗi lễ hội giao lưu kết nối các thế hệ sinh viên Đại học Đại Nam với điểm nhấn nghi thức rước đuốc truyền lửa và thắp sáng Đài lửa tri thức đầy tự hào. Chương trình mang đến bầu không khí gắn kết giữa hơn 10.000 sinh viên và giảng viên với thông điệp \"Học để thay đổi\", mở màn rực rỡ cho hành trình thanh xuân tại ngôi nhà chung DNU.",
                    PosterUrl = "/assets/dnu/real/chao-tan-k19.jpg",
                    StartTime = now.AddDays(5),
                    EndTime = now.AddDays(5).AddHours(4),
                    RegistrationDeadline = now.AddDays(4),
                    LocationName = "Quảng trường Đại Nam - Cơ sở Phú Lãm",
                    Latitude = plazaLat,
                    Longitude = plazaLng,
                    CheckInRadiusMeters = 250,
                    MaxCapacity = 450,
                    RegisteredCount = 0,
                    DrlPoints = 10,
                    Status = EventStatus.Approved,
                    RequireCheckOut = false,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyCtsvId,
                    DrlCategoryId = DrlTc3Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserAdminId,
                    ManagerUserId = UserManagerCtsvId
                },
                new Event
                {
                    Id = EventGiotHongId,
                    Title = "Ngày hội Hiến máu tình nguyện \"Giọt hồng Đại Nam\"",
                    Description = "Ngày hội hiến máu nhân đạo thường niên do Phòng Công tác Sinh viên, Đoàn Thanh niên và Khoa Y - Dược Đại học Đại Nam phối hợp cùng Viện Huyết học - Truyền máu Trung ương tổ chức. Với thông điệp \"Mỗi giọt máu cho đi, một cuộc đời ở lại\", sinh viên tham gia được khám sàng lọc sức khỏe miễn phí, nhận Giấy chứng nhận hiến máu tình nguyện và cộng +10 ĐRL hoạt động cộng đồng.",
                    PosterUrl = "/assets/dnu/real/giot-hong-dai-nam.jpg",
                    StartTime = now.AddDays(7),
                    EndTime = now.AddDays(7).AddHours(6),
                    RegistrationDeadline = now.AddDays(6),
                    LocationName = "Sảnh Tòa nhà Trung tâm GD1 - Đại học Đại Nam",
                    Latitude = gd1Lat,
                    Longitude = gd1Lng,
                    CheckInRadiusMeters = 150,
                    MaxCapacity = 300,
                    RegisteredCount = 1,
                    DrlPoints = 10,
                    Status = EventStatus.Approved,
                    RequireCheckOut = false,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyYdId,
                    DrlCategoryId = DrlTc4Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserAdminId,
                    ManagerUserId = UserManagerCtsvId
                },
                new Event
                {
                    Id = EventTamBanhId,
                    Title = "Chương trình Thiện nguyện Tết \"Tấm bánh nghĩa tình — Xuân gắn kết, Tết sẻ chia\"",
                    Description = "Hoạt động thiện nguyện truyền thống giàu bản sắc hơn 14 năm của thầy và trò Trường Đại học Đại Nam mỗi dịp Tết đến Xuân về. Sinh viên các Khoa cùng nhau tự tay gói hàng nghìn chiếc bánh chưng xanh, tham gia không gian văn hóa Tết xưa và trực tiếp trao tặng các phần quà Tết ấm áp đến bệnh nhân khó khăn tại Bệnh viện Đa khoa Hà Đông, Bệnh viện K và các trung tâm bảo trợ xã hội.",
                    PosterUrl = "/assets/dnu/real/tam-banh-nghia-tinh.jpg",
                    StartTime = now.AddDays(10),
                    EndTime = now.AddDays(10).AddHours(6),
                    RegistrationDeadline = now.AddDays(9),
                    LocationName = "Sân trung tâm Khuôn viên Phố Xốm",
                    Latitude = plazaLat,
                    Longitude = plazaLng,
                    CheckInRadiusMeters = 200,
                    MaxCapacity = 250,
                    RegisteredCount = 0,
                    DrlPoints = 8,
                    Status = EventStatus.Approved,
                    RequireCheckOut = false,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyCtsvId,
                    DrlCategoryId = DrlTc4Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserAdminId,
                    ManagerUserId = UserManagerCtsvId
                },
                new Event
                {
                    Id = EventJobFairId,
                    Title = "Ngày hội Việc làm & Kết nối Doanh nghiệp — DNU Job Fair 2026",
                    Description = "Ngày hội tuyển dụng thường niên quy tụ hơn 75 doanh nghiệp, tập đoàn lớn trong các lĩnh vực Công nghệ thông tin, Tài chính - Ngân hàng, Quản trị Kinh doanh, Y - Dược và Ngôn ngữ với hơn 2.500 vị trí thực tập và việc làm chính thức. Sinh viên được trực tiếp nộp hồ sơ, phỏng vấn thử 1:1 cùng chuyên gia nhân sự và thẩm định CV ngay tại khuôn viên Phố Xốm.",
                    PosterUrl = "/assets/dnu/real/dnu-job-fair.jpg",
                    StartTime = now.AddDays(12),
                    EndTime = now.AddDays(12).AddHours(6),
                    RegistrationDeadline = now.AddDays(11),
                    LocationName = "Khuôn viên Giảng đường GD1 - GD2, Đại học Đại Nam",
                    Latitude = gd1Lat,
                    Longitude = gd1Lng,
                    CheckInRadiusMeters = 200,
                    MaxCapacity = 400,
                    RegisteredCount = 1,
                    DrlPoints = 6,
                    Status = EventStatus.Approved,
                    RequireCheckOut = false,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyQtkdId,
                    DrlCategoryId = DrlTc2Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserAdminId,
                    ManagerUserId = UserManagerCtsvId
                },
                new Event
                {
                    Id = EventDaiNamGamesId,
                    Title = "Hội thao Sinh viên Truyền thống — DaiNam Games",
                    Description = "Giải thể thao sinh viên quy mô toàn trường thuộc chuỗi Đại Nam Uni Sports Festival, quy tụ hàng trăm vận động viên sinh viên tranh tài ở các bộ môn: Bóng đá nam/nữ 7 người, Bóng rổ, Bóng chuyền, Cầu lông, Pickleball, Cờ vua và Esports. Sân chơi lành mạnh rèn luyện thể chất, nâng cao tinh thần đồng đội và bản lĩnh sinh viên Đại Nam.",
                    PosterUrl = "/assets/dnu/real/dainam-games.jpg",
                    StartTime = now.AddDays(15),
                    EndTime = now.AddDays(15).AddHours(5),
                    RegistrationDeadline = now.AddDays(14),
                    LocationName = "Tổ hợp Sân vận động Trường Đại học Đại Nam",
                    Latitude = stadiumLat,
                    Longitude = stadiumLng,
                    CheckInRadiusMeters = 220,
                    MaxCapacity = 350,
                    RegisteredCount = 0,
                    DrlPoints = 5,
                    Status = EventStatus.Approved,
                    RequireCheckOut = false,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyCtsvId,
                    DrlCategoryId = DrlTc3Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserAdminId,
                    ManagerUserId = UserManagerCtsvId
                },
                new Event
                {
                    Id = EventNckhSvId,
                    Title = "Hội nghị Nghiên cứu Khoa học & Khởi nghiệp Đổi mới Sáng tạo Sinh viên DNU",
                    Description = "Diễn đàn học thuật thường niên vinh danh và trình bày các công trình nghiên cứu khoa học, sản phẩm AI/IoT và dự án khởi nghiệp sáng tạo tiêu biểu của sinh viên Đại học Đại Nam trước Hội đồng giám khảo chuyên môn và đại diện doanh nghiệp. Sinh viên tham dự và hoàn tất Check-in/Check-out được ghi nhận +8 ĐRL Tiêu chí Nghiên cứu khoa học.",
                    PosterUrl = "/assets/dnu/real/nckh-sinh-vien-dnu.jpg",
                    StartTime = now.AddDays(18),
                    EndTime = now.AddDays(18).AddHours(4),
                    RegistrationDeadline = now.AddDays(17),
                    LocationName = "Hội trường Quốc tế Tòa nhà Trung tâm, Số 1 Phố Xốm",
                    Latitude = gd1Lat,
                    Longitude = gd1Lng,
                    CheckInRadiusMeters = 150,
                    MaxCapacity = 180,
                    RegisteredCount = 0,
                    DrlPoints = 8,
                    Status = EventStatus.Approved,
                    RequireCheckOut = true,
                    HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
                    FacultyId = FacultyCnttId,
                    DrlCategoryId = DrlTc1Id,
                    SemesterId = SemesterHk1Id,
                    CreatedByUserId = UserManagerCnttId,
                    ManagerUserId = UserManagerCnttId
                }
            };

            context.Events.AddRange(events);

            // Assign TicketScanner 1 to all 8 events, TicketScanner 2 to Khoa CNTT events
            var scannerAssignments = new List<EventScannerAssignment>();
            foreach (var ev in events)
            {
                scannerAssignments.Add(new EventScannerAssignment
                {
                    EventId = ev.Id,
                    ScannerUserId = UserScanner1Id,
                    AssignedByUserId = UserAdminId,
                    CreatedAt = now
                });

                if (ev.FacultyId == FacultyCnttId)
                {
                    scannerAssignments.Add(new EventScannerAssignment
                    {
                        EventId = ev.Id,
                        ScannerUserId = UserScanner2Id,
                        AssignedByUserId = UserManagerCnttId,
                        CreatedAt = now
                    });
                }
            }

            context.EventScannerAssignments.AddRange(scannerAssignments);

            // Seed initial Confirmed tickets so Student & TicketScanner portals work immediately on first login
            context.Registrations.AddRange(
                new Registration
                {
                    EventId = EventHoiThaoCnttId,
                    StudentId = UserStudent1Id,
                    Status = RegistrationStatus.Confirmed,
                    TicketCode = "DNU-26AI-0001",
                    RegisteredAt = now.AddHours(-12)
                },
                new Registration
                {
                    EventId = EventHoiThaoCnttId,
                    StudentId = UserStudent2Id,
                    Status = RegistrationStatus.Confirmed,
                    TicketCode = "DNU-26AI-0002",
                    RegisteredAt = now.AddHours(-10)
                },
                new Registration
                {
                    EventId = EventChaoTanK20Id,
                    StudentId = UserStudent1Id,
                    Status = RegistrationStatus.Confirmed,
                    TicketCode = "DNU-26K20-0001",
                    RegisteredAt = now.AddHours(-8)
                },
                new Registration
                {
                    EventId = EventChaoTanK20Id,
                    StudentId = UserStudent2Id,
                    Status = RegistrationStatus.Confirmed,
                    TicketCode = "DNU-26K20-0002",
                    RegisteredAt = now.AddHours(-6)
                },
                new Registration
                {
                    EventId = EventGiotHongId,
                    StudentId = UserStudent2Id,
                    Status = RegistrationStatus.Confirmed,
                    TicketCode = "DNU-26GH-0001",
                    RegisteredAt = now.AddHours(-5)
                },
                new Registration
                {
                    EventId = EventJobFairId,
                    StudentId = UserStudent1Id,
                    Status = RegistrationStatus.Confirmed,
                    TicketCode = "DNU-26JF-0001",
                    RegisteredAt = now.AddHours(-4)
                });

            await context.SaveChangesAsync(cancellationToken);
            logger?.LogInformation("Seeded 8 authentic DNU events with real Phố Xốm GPS coordinates, Manager/TicketScanner assignments and sample tickets.");
        }

        // 6. Idempotent VIP Capacity, 4 DNU VIP Guests, 1 Upgraded VIP Student Ticket & Per-Event Staff Permission Seed
        var allEvents = await context.Events.ToListAsync(cancellationToken);
        if (allEvents.Count > 0)
        {
            var eventAi = allEvents.FirstOrDefault(e => e.Id == EventHoiThaoCnttId)
                          ?? allEvents.FirstOrDefault(e => e.Title.Contains("AI", StringComparison.OrdinalIgnoreCase));
            var eventK20 = allEvents.FirstOrDefault(e => e.Id == EventChaoTanK20Id)
                           ?? allEvents.FirstOrDefault(e => e.Title.Contains("K20", StringComparison.OrdinalIgnoreCase));
            var eventJobFair = allEvents.FirstOrDefault(e => e.Id == EventJobFairId)
                               ?? allEvents.FirstOrDefault(e => e.Title.Contains("Job Fair", StringComparison.OrdinalIgnoreCase));

            var vipEnabledEvents = new[] { eventAi, eventK20, eventJobFair }.Where(e => e is not null).Cast<Event>().ToList();
            var updatedVipCap = false;
            foreach (var ev in vipEnabledEvents)
            {
                if (ev.VipCapacity == 0)
                {
                    ev.VipCapacity = 20;
                    updatedVipCap = true;
                }
            }

            if (updatedVipCap)
            {
                await context.SaveChangesAsync(cancellationToken);
            }

            var adminUser = await context.Users.FirstOrDefaultAsync(u => u.Role == UserRole.Admin, cancellationToken);
            var creatorId = adminUser?.Id ?? allEvents[0].CreatedByUserId;

            if (!await context.EventVipGuests.AnyAsync(cancellationToken))
            {
                var now = DateTimeOffset.UtcNow;
                var vipSeed = new List<EventVipGuest>();

                if (eventAi is not null)
                {
                    vipSeed.Add(new EventVipGuest
                    {
                        EventId = eventAi.Id,
                        FullName = "PGS.TS. Phạm Văn Hồng",
                        TitleOrOrganization = "Hiệu trưởng Trường Đại học Đại Nam",
                        Email = "hieutruong@dainam.edu.vn",
                        PhoneNumber = "02435577799",
                        SeatLabel = "VIP-A01",
                        ReceptionNote = "Đón tại sảnh trung tâm GD1, dẫn lên hàng ghế Danh dự 1.",
                        TicketCode = "DNU-VIP-26AI-0001",
                        Status = VipGuestStatus.Invited,
                        CreatedByUserId = creatorId,
                        CreatedAt = now
                    });
                    vipSeed.Add(new EventVipGuest
                    {
                        EventId = eventAi.Id,
                        FullName = "Ông Nguyễn Thành Nam",
                        TitleOrOrganization = "Giám đốc Khối Công nghệ — FPT Software",
                        Email = "nam.nt@fpt.com.vn",
                        PhoneNumber = "0904123888",
                        SeatLabel = "VIP-A02",
                        ReceptionNote = "Diễn giả chính — mời trà tại phòng Khách VIP tầng 2 trước giờ G 15 phút.",
                        TicketCode = "DNU-VIP-26AI-0002",
                        Status = VipGuestStatus.Invited,
                        CreatedByUserId = creatorId,
                        CreatedAt = now
                    });
                }

                if (eventK20 is not null)
                {
                    vipSeed.Add(new EventVipGuest
                    {
                        EventId = eventK20.Id,
                        FullName = "TS. Lê Đắc Sơn",
                        TitleOrOrganization = "Chủ tịch Hội đồng Trường Đại học Đại Nam",
                        Email = "chutich.hdt@dainam.edu.vn",
                        PhoneNumber = "02435577798",
                        SeatLabel = "VIP-S01",
                        ReceptionNote = "Khách mời Danh dự — Đón tại cổng VIP Quảng trường Trung tâm.",
                        TicketCode = "DNU-VIP-26K20-001",
                        Status = VipGuestStatus.Invited,
                        CreatedByUserId = creatorId,
                        CreatedAt = now
                    });
                }

                if (eventJobFair is not null)
                {
                    vipSeed.Add(new EventVipGuest
                    {
                        EventId = eventJobFair.Id,
                        FullName = "Bà Trần Minh Ngọc",
                        TitleOrOrganization = "Giám đốc Nhân sự — Viettel Digital",
                        Email = "ngoc.tm@viettel.com.vn",
                        PhoneNumber = "0989668899",
                        SeatLabel = "VIP-B01",
                        ReceptionNote = "Đối tác chiến lược — bàn Đại biểu Doanh nghiệp hàng 1.",
                        TicketCode = "DNU-VIP-26JF-0001",
                        Status = VipGuestStatus.Invited,
                        CreatedByUserId = creatorId,
                        CreatedAt = now
                    });
                }

                if (vipSeed.Count > 0)
                {
                    context.EventVipGuests.AddRange(vipSeed);
                    await context.SaveChangesAsync(cancellationToken);
                    logger?.LogInformation("Seeded {Count} DNU VIP Guests.", vipSeed.Count);
                }
            }

            // Upgrade 1 sample registration of SINHVIEN on Hội thảo AI to VIP tier (idempotent)
            if (eventAi is not null)
            {
                var sv1 = await context.Users.FirstOrDefaultAsync(u => u.StudentCode == "SINHVIEN", cancellationToken);
                if (sv1 is not null)
                {
                    var sv1AiReg = await context.Registrations
                        .FirstOrDefaultAsync(
                            r => r.EventId == eventAi.Id &&
                                 r.StudentId == sv1.Id &&
                                 r.Status != RegistrationStatus.Cancelled,
                            cancellationToken);

                    if (sv1AiReg is not null && sv1AiReg.Tier == TicketTier.Standard && string.IsNullOrWhiteSpace(sv1AiReg.SeatLabel))
                    {
                        sv1AiReg.Tier = TicketTier.Vip;
                        sv1AiReg.SeatLabel = "VIP-SV01";
                        await context.SaveChangesAsync(cancellationToken);
                        logger?.LogInformation("Upgraded sample ticket {TicketCode} of SINHVIEN to VIP (Seat VIP-SV01).", sv1AiReg.TicketCode);
                    }
                }
            }

            // Seed sample per-event scoped staff permission records (idempotent)
            if (!await context.EventStaffAssignments.AnyAsync(cancellationToken) && eventAi is not null)
            {
                var scanner1 = await context.Users.FirstOrDefaultAsync(u => u.StudentCode == "SOATVE", cancellationToken);
                var scanner2 = await context.Users.FirstOrDefaultAsync(u => u.StudentCode == "SOATVE2", cancellationToken);
                var staffSeed = new List<EventStaffAssignment>();
                var now = DateTimeOffset.UtcNow;

                if (scanner1 is not null)
                {
                    staffSeed.Add(new EventStaffAssignment
                    {
                        EventId = eventAi.Id,
                        UserId = scanner1.Id,
                        RoleLabel = "Người Soát Vé Cổng",
                        Permissions = EventPermission.OperateScanner,
                        AssignedByUserId = eventAi.ManagerUserId,
                        CreatedAt = now
                    });
                }

                if (scanner2 is not null)
                {
                    staffSeed.Add(new EventStaffAssignment
                    {
                        EventId = eventAi.Id,
                        UserId = scanner2.Id,
                        RoleLabel = "Lễ tân Đón VIP & Soát vé",
                        Permissions = EventPermission.OperateScanner | EventPermission.ManageVip,
                        AssignedByUserId = eventAi.ManagerUserId,
                        CreatedAt = now
                    });
                }

                if (staffSeed.Count > 0)
                {
                    context.EventStaffAssignments.AddRange(staffSeed);
                    await context.SaveChangesAsync(cancellationToken);
                    logger?.LogInformation("Seeded {Count} sample per-event staff permission assignments.", staffSeed.Count);
                }
            }
        }
    }
}
