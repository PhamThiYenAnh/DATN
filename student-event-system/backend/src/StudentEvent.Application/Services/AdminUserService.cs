using System.Net.Mail;
using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IAdminUserService
{
    Task<PagedResult<AdminUserDto>> GetUsersAsync(
        AdminUserFilterRequest filter,
        CancellationToken cancellationToken = default);

    Task<AdminUserDto> CreateUserAsync(
        AdminCreateUserRequest request,
        CancellationToken cancellationToken = default);

    Task<AdminUserDto> UpdateUserAsync(
        Guid id,
        Guid actorAdminId,
        AdminUpdateUserRequest request,
        CancellationToken cancellationToken = default);

    Task<AdminUserDto> UpdateUserStatusAsync(
        Guid id,
        Guid actorAdminId,
        UpdateUserStatusRequest request,
        CancellationToken cancellationToken = default);

    Task<AdminUserDto> AdjustReputationAsync(
        Guid id,
        AdjustReputationRequest request,
        CancellationToken cancellationToken = default);

    (byte[] FileBytes, string FileName) GenerateStudentImportTemplate();

    Task<StudentImportResultDto> ImportStudentsFromExcelAsync(
        Stream excelStream,
        CancellationToken cancellationToken = default);
}

public class AdminUserService : IAdminUserService
{
    private const string DefaultImportedStudentPassword = "Student@123";

    private readonly IUserRepository _userRepository;
    private readonly IFacultyRepository _facultyRepository;
    private readonly IRefreshTokenRepository _refreshTokenRepository;
    private readonly IReputationLogRepository _reputationLogRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IExcelExportService _excelService;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<AdminCreateUserRequest> _createValidator;
    private readonly IValidator<AdminUpdateUserRequest> _updateValidator;
    private readonly IValidator<AdjustReputationRequest> _adjustReputationValidator;
    private readonly IRealtimeNotifier _realtimeNotifier;

    public AdminUserService(
        IUserRepository userRepository,
        IFacultyRepository facultyRepository,
        IRefreshTokenRepository refreshTokenRepository,
        IReputationLogRepository reputationLogRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IPasswordHasher passwordHasher,
        IExcelExportService excelService,
        IDateTimeProvider clock,
        IValidator<AdminCreateUserRequest> createValidator,
        IValidator<AdminUpdateUserRequest> updateValidator,
        IValidator<AdjustReputationRequest> adjustReputationValidator,
        IRealtimeNotifier? realtimeNotifier = null)
    {
        _userRepository = userRepository;
        _facultyRepository = facultyRepository;
        _refreshTokenRepository = refreshTokenRepository;
        _reputationLogRepository = reputationLogRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _passwordHasher = passwordHasher;
        _excelService = excelService;
        _clock = clock;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _adjustReputationValidator = adjustReputationValidator;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
    }

    public async Task<PagedResult<AdminUserDto>> GetUsersAsync(
        AdminUserFilterRequest filter,
        CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 100);

        var (items, totalCount) = await _userRepository.GetPagedAdminAsync(
            filter.Search,
            filter.Role,
            filter.FacultyId,
            filter.IsActive,
            page,
            pageSize,
            cancellationToken);

        return new PagedResult<AdminUserDto>
        {
            Items = items.Select(MapDto).ToList(),
            TotalCount = totalCount,
            PageNumber = page,
            PageSize = pageSize
        };
    }

    public async Task<AdminUserDto> CreateUserAsync(
        AdminCreateUserRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, cancellationToken);

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var normalizedCode = string.IsNullOrWhiteSpace(request.StudentCode)
            ? null
            : request.StudentCode.Trim().ToUpperInvariant();

        if (await _userRepository.ExistsByEmailAsync(normalizedEmail, cancellationToken))
        {
            throw new ConflictException($"Email '{normalizedEmail}' đã tồn tại trong hệ thống.", "EMAIL_EXISTS");
        }

        if (normalizedCode is not null && await _userRepository.ExistsByStudentCodeAsync(normalizedCode, cancellationToken))
        {
            throw new ConflictException($"Mã số '{normalizedCode}' đã tồn tại trong hệ thống.", "STUDENT_CODE_EXISTS");
        }

        if (request.FacultyId.HasValue && await _facultyRepository.GetByIdAsync(request.FacultyId.Value, cancellationToken) is null)
        {
            throw new NotFoundException("Không tìm thấy Khoa / Đơn vị.", "FACULTY_NOT_FOUND");
        }

        var user = new User
        {
            StudentCode = normalizedCode,
            Email = normalizedEmail,
            PasswordHash = _passwordHasher.Hash(request.Password),
            FullName = request.FullName.Trim(),
            PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
            Role = request.Role,
            FacultyId = request.FacultyId,
            ReputationScore = 100,
            IsActive = true,
            CreatedAt = _clock.UtcNow
        };

        await _userRepository.AddAsync(user, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _userRepository.GetByIdWithDetailsAsync(user.Id, cancellationToken) ?? user;
        return MapDto(loaded);
    }

    public async Task<AdminUserDto> UpdateUserAsync(
        Guid id,
        Guid actorAdminId,
        AdminUpdateUserRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, cancellationToken);

        var user = await _userRepository.GetByIdWithDetailsAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy người dùng.", "USER_NOT_FOUND");

        if (id == actorAdminId && !request.IsActive)
        {
            throw new ConflictException("Không thể tự vô hiệu hóa tài khoản Admin đang đăng nhập.", "CANNOT_DISABLE_SELF");
        }

        var normalizedCode = string.IsNullOrWhiteSpace(request.StudentCode)
            ? null
            : request.StudentCode.Trim().ToUpperInvariant();

        if (normalizedCode is not null &&
            await _userRepository.ExistsByStudentCodeExcludingAsync(normalizedCode, id, cancellationToken))
        {
            throw new ConflictException($"Mã số '{normalizedCode}' đã thuộc về tài khoản khác.", "STUDENT_CODE_EXISTS");
        }

        if (request.FacultyId.HasValue && await _facultyRepository.GetByIdAsync(request.FacultyId.Value, cancellationToken) is null)
        {
            throw new NotFoundException("Không tìm thấy Khoa / Đơn vị.", "FACULTY_NOT_FOUND");
        }

        var now = _clock.UtcNow;
        var deactivated = user.IsActive && !request.IsActive;

        user.StudentCode = normalizedCode;
        user.FullName = request.FullName.Trim();
        user.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        user.Role = request.Role;
        user.FacultyId = request.FacultyId;
        user.IsActive = request.IsActive;
        user.UpdatedAt = now;
        _userRepository.Update(user);

        if (deactivated)
        {
            await _refreshTokenRepository.RevokeAllActiveByUserIdAsync(user.Id, now, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _userRepository.GetByIdWithDetailsAsync(user.Id, cancellationToken) ?? user;
        return MapDto(loaded);
    }

    public async Task<AdminUserDto> UpdateUserStatusAsync(
        Guid id,
        Guid actorAdminId,
        UpdateUserStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var user = await _userRepository.GetByIdWithDetailsAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy người dùng.", "USER_NOT_FOUND");

        if (id == actorAdminId && !request.IsActive)
        {
            throw new ConflictException("Không thể tự vô hiệu hóa tài khoản Admin đang đăng nhập.", "CANNOT_DISABLE_SELF");
        }

        var now = _clock.UtcNow;
        user.IsActive = request.IsActive;
        user.UpdatedAt = now;
        _userRepository.Update(user);

        if (!request.IsActive)
        {
            await _refreshTokenRepository.RevokeAllActiveByUserIdAsync(user.Id, now, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return MapDto(user);
    }

    public async Task<AdminUserDto> AdjustReputationAsync(
        Guid id,
        AdjustReputationRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_adjustReputationValidator, request, cancellationToken);

        var user = await _userRepository.GetByIdWithDetailsAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy người dùng.", "USER_NOT_FOUND");

        var now = _clock.UtcNow;
        var reason = request.Reason.Trim();
        user.ReputationScore = Math.Clamp(user.ReputationScore + request.Delta, 0, 100);

        if (request.UnlockAccount)
        {
            user.LockedUntil = null;
        }
        else if (request.Delta < 0 && user.ReputationScore < 55)
        {
            user.LockedUntil = now.AddDays(14);
        }

        user.UpdatedAt = now;
        _userRepository.Update(user);

        await _reputationLogRepository.AddAsync(new ReputationLog
        {
            UserId = user.Id,
            Delta = request.Delta,
            ScoreAfter = user.ReputationScore,
            ReasonType = ReputationReasonType.AdminAdjustment,
            Note = reason,
            CreatedAt = now
        }, cancellationToken);

        var deltaStr = request.Delta > 0 ? $"+{request.Delta}" : request.Delta.ToString();
        var unlockNote = request.UnlockAccount ? " Tài khoản đã được mở khóa quyền đăng ký." : string.Empty;

        var repNotif = new Notification
        {
            UserId = user.Id,
            Title = "Điều chỉnh điểm uy tín từ Quản trị viên",
            Content = $"Quản trị viên đã điều chỉnh {deltaStr} điểm uy tín (hiện tại: {user.ReputationScore}/100). Lý do: {reason}.{unlockNote}",
            Type = NotificationType.ReputationUpdated,
            ReferenceUrl = "/student/profile",
            CreatedAt = now
        };
        await _notificationRepository.AddAsync(repNotif, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyUserAsync(
            repNotif.UserId,
            new RealtimeNotificationPayload(
                repNotif.Id,
                repNotif.Title,
                repNotif.Content,
                repNotif.Type,
                repNotif.ReferenceUrl,
                repNotif.CreatedAt),
            cancellationToken);

        return MapDto(user);
    }

    public (byte[] FileBytes, string FileName) GenerateStudentImportTemplate()
    {
        var bytes = _excelService.GenerateStudentImportTemplate();
        return (bytes, "Mau_Import_SinhVien_DNU.xlsx");
    }

    public async Task<StudentImportResultDto> ImportStudentsFromExcelAsync(
        Stream excelStream,
        CancellationToken cancellationToken = default)
    {
        var rows = _excelService.ParseStudentImportExcel(excelStream);
        if (rows.Count == 0)
        {
            return new StudentImportResultDto(0, 0, 0, Array.Empty<StudentImportRowErrorDto>());
        }

        var (existingEmails, existingCodes) = await _userRepository.GetExistingIdentifiersAsync(cancellationToken);
        var faculties = await _facultyRepository.ListAllAsync(cancellationToken);
        var facultyByCode = faculties.ToDictionary(f => f.Code.Trim().ToUpperInvariant(), f => f.Id);

        var errors = new List<StudentImportRowErrorDto>();
        var insertedCount = 0;
        var now = _clock.UtcNow;

        foreach (var row in rows)
        {
            var code = row.StudentCode.Trim().ToUpperInvariant();
            var fullName = row.FullName.Trim();
            var email = row.Email.Trim().ToLowerInvariant();
            var password = string.IsNullOrWhiteSpace(row.InitialPassword)
                ? DefaultImportedStudentPassword
                : row.InitialPassword.Trim();

            if (string.IsNullOrWhiteSpace(code))
            {
                errors.Add(new StudentImportRowErrorDto(row.RowNumber, row.StudentCode, row.Email, "Thiếu mã số sinh viên (StudentCode)."));
                continue;
            }

            if (code.Length > 32)
            {
                errors.Add(new StudentImportRowErrorDto(row.RowNumber, code, email, "MSSV vượt quá 32 ký tự."));
                continue;
            }

            if (string.IsNullOrWhiteSpace(fullName))
            {
                errors.Add(new StudentImportRowErrorDto(row.RowNumber, code, email, "Thiếu họ và tên (FullName)."));
                continue;
            }

            if (string.IsNullOrWhiteSpace(email) || !IsValidEmail(email))
            {
                errors.Add(new StudentImportRowErrorDto(row.RowNumber, code, row.Email, "Email không hợp lệ."));
                continue;
            }

            if (password.Length < 8)
            {
                errors.Add(new StudentImportRowErrorDto(row.RowNumber, code, email, "Mật khẩu khởi tạo phải có ít nhất 8 ký tự."));
                continue;
            }

            if (existingCodes.Contains(code))
            {
                errors.Add(new StudentImportRowErrorDto(row.RowNumber, code, email, $"MSSV '{code}' đã tồn tại hoặc bị trùng lặp."));
                continue;
            }

            if (existingEmails.Contains(email))
            {
                errors.Add(new StudentImportRowErrorDto(row.RowNumber, code, email, $"Email '{email}' đã tồn tại hoặc bị trùng lặp."));
                continue;
            }

            Guid? facultyId = null;
            if (!string.IsNullOrWhiteSpace(row.FacultyCode))
            {
                var facCode = row.FacultyCode.Trim().ToUpperInvariant();
                if (!facultyByCode.TryGetValue(facCode, out var resolvedFacultyId))
                {
                    errors.Add(new StudentImportRowErrorDto(row.RowNumber, code, email, $"Không tìm thấy mã Khoa '{row.FacultyCode}'."));
                    continue;
                }

                facultyId = resolvedFacultyId;
            }

            var student = new User
            {
                StudentCode = code,
                Email = email,
                PasswordHash = _passwordHasher.Hash(password),
                FullName = fullName,
                PhoneNumber = string.IsNullOrWhiteSpace(row.PhoneNumber) ? null : row.PhoneNumber.Trim(),
                Role = UserRole.Student,
                FacultyId = facultyId,
                ReputationScore = 100,
                IsActive = true,
                CreatedAt = now
            };

            await _userRepository.AddAsync(student, cancellationToken);
            existingCodes.Add(code);
            existingEmails.Add(email);
            insertedCount++;
        }

        if (insertedCount > 0)
        {
            await _unitOfWork.SaveChangesAsync(cancellationToken);
        }

        return new StudentImportResultDto(
            TotalRows: rows.Count,
            SuccessCount: insertedCount,
            FailureCount: errors.Count,
            Errors: errors);
    }

    private static bool IsValidEmail(string email)
    {
        try
        {
            var addr = new MailAddress(email);
            return string.Equals(addr.Address, email, StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    private static AdminUserDto MapDto(User u) => new(
        u.Id,
        u.StudentCode,
        u.Email,
        u.FullName,
        u.PhoneNumber,
        u.AvatarUrl,
        u.Role,
        u.FacultyId,
        u.Faculty?.Name,
        u.ReputationScore,
        u.LockedUntil,
        u.IsActive,
        u.CreatedAt);
}
