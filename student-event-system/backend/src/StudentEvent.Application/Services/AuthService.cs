using System.Security.Cryptography;
using System.Text;
using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Auth;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public class AuthService : IAuthService
{
    private const int RefreshTokenLifetimeDays = 14;
    private const int PasswordResetExpiryMinutes = 15;

    private readonly IUserRepository _userRepository;
    private readonly IFacultyRepository _facultyRepository;
    private readonly IRefreshTokenRepository _refreshTokenRepository;
    private readonly IReputationLogRepository _reputationLogRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IJwtTokenGenerator _jwtTokenGenerator;
    private readonly IFileStorageService _fileStorageService;
    private readonly IEmailService _emailService;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<LoginRequest> _loginValidator;
    private readonly IValidator<RegisterRequest> _registerValidator;
    private readonly IValidator<RefreshTokenRequest> _refreshValidator;
    private readonly IValidator<UpdateProfileRequest> _updateProfileValidator;
    private readonly IValidator<ChangePasswordRequest> _changePasswordValidator;
    private readonly IValidator<ForgotPasswordRequest> _forgotPasswordValidator;
    private readonly IValidator<ResetPasswordRequest> _resetPasswordValidator;

    public AuthService(
        IUserRepository userRepository,
        IFacultyRepository facultyRepository,
        IRefreshTokenRepository refreshTokenRepository,
        IReputationLogRepository reputationLogRepository,
        IUnitOfWork unitOfWork,
        IPasswordHasher passwordHasher,
        IJwtTokenGenerator jwtTokenGenerator,
        IFileStorageService fileStorageService,
        IEmailService emailService,
        IDateTimeProvider clock,
        IValidator<LoginRequest> loginValidator,
        IValidator<RegisterRequest> registerValidator,
        IValidator<RefreshTokenRequest> refreshValidator,
        IValidator<UpdateProfileRequest> updateProfileValidator,
        IValidator<ChangePasswordRequest> changePasswordValidator,
        IValidator<ForgotPasswordRequest> forgotPasswordValidator,
        IValidator<ResetPasswordRequest> resetPasswordValidator)
    {
        _userRepository = userRepository;
        _facultyRepository = facultyRepository;
        _refreshTokenRepository = refreshTokenRepository;
        _reputationLogRepository = reputationLogRepository;
        _unitOfWork = unitOfWork;
        _passwordHasher = passwordHasher;
        _jwtTokenGenerator = jwtTokenGenerator;
        _fileStorageService = fileStorageService;
        _emailService = emailService;
        _clock = clock;
        _loginValidator = loginValidator;
        _registerValidator = registerValidator;
        _refreshValidator = refreshValidator;
        _updateProfileValidator = updateProfileValidator;
        _changePasswordValidator = changePasswordValidator;
        _forgotPasswordValidator = forgotPasswordValidator;
        _resetPasswordValidator = resetPasswordValidator;
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_loginValidator, request, cancellationToken);

        var user = await _userRepository.GetByEmailOrStudentCodeAsync(request.EmailOrStudentCode, cancellationToken);

        if (user is null || !_passwordHasher.Verify(request.Password, user.PasswordHash))
        {
            throw new UnauthorizedException("Email/MSSV hoặc mật khẩu không chính xác.", "INVALID_CREDENTIALS");
        }

        if (!user.IsActive)
        {
            throw new ForbiddenException("Tài khoản đã bị vô hiệu hóa.", "ACCOUNT_DISABLED");
        }

        return await IssueTokenPairAsync(user, cancellationToken);
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_registerValidator, request, cancellationToken);

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var normalizedStudentCode = request.StudentCode.Trim().ToUpperInvariant();

        if (await _userRepository.ExistsByEmailAsync(normalizedEmail, cancellationToken))
        {
            throw new ConflictException("Email đã được đăng ký.", "EMAIL_EXISTS");
        }

        if (await _userRepository.ExistsByStudentCodeAsync(normalizedStudentCode, cancellationToken))
        {
            throw new ConflictException("Mã số sinh viên đã tồn tại trong hệ thống.", "STUDENT_CODE_EXISTS");
        }

        if (request.FacultyId.HasValue)
        {
            var faculty = await _facultyRepository.GetByIdAsync(request.FacultyId.Value, cancellationToken);
            if (faculty is null)
            {
                throw new NotFoundException("Không tìm thấy khoa / viện được chọn.", "FACULTY_NOT_FOUND");
            }
        }

        var user = new User
        {
            StudentCode = normalizedStudentCode,
            Email = normalizedEmail,
            PasswordHash = _passwordHasher.Hash(request.Password),
            FullName = request.FullName.Trim(),
            Role = UserRole.Student,
            FacultyId = request.FacultyId,
            ReputationScore = 100,
            IsActive = true
        };

        await _userRepository.AddAsync(user, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _userRepository.GetByIdWithDetailsAsync(user.Id, cancellationToken) ?? user;
        return await IssueTokenPairAsync(loaded, cancellationToken);
    }

    public async Task<AuthResponse> RefreshTokenAsync(RefreshTokenRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_refreshValidator, request, cancellationToken);

        var existingToken = await _refreshTokenRepository.GetByTokenAsync(request.RefreshToken.Trim(), cancellationToken);
        if (existingToken is null)
        {
            throw new UnauthorizedException("Refresh token không hợp lệ hoặc đã hết hạn.", "INVALID_REFRESH_TOKEN");
        }

        // Security best practice: detect reuse of an already-rotated/revoked refresh token and revoke entire token family
        if (existingToken.IsRevoked)
        {
            await _refreshTokenRepository.RevokeAllActiveByUserIdAsync(existingToken.UserId, _clock.UtcNow, cancellationToken);
            await _unitOfWork.SaveChangesAsync(cancellationToken);
            throw new UnauthorizedException("Refresh token đã bị thu hồi hoặc sử dụng trước đó. Vui lòng đăng nhập lại.", "INVALID_REFRESH_TOKEN");
        }

        if (!existingToken.IsActive(_clock.UtcNow))
        {
            throw new UnauthorizedException("Refresh token không hợp lệ hoặc đã hết hạn.", "INVALID_REFRESH_TOKEN");
        }

        if (!existingToken.User.IsActive)
        {
            throw new ForbiddenException("Tài khoản đã bị vô hiệu hóa.", "ACCOUNT_DISABLED");
        }

        // Rotate refresh token
        var newRefreshValue = GenerateRefreshTokenString();
        var newRefreshExpires = _clock.UtcNow.AddDays(RefreshTokenLifetimeDays);

        existingToken.RevokedAt = _clock.UtcNow;
        existingToken.ReplacedByToken = newRefreshValue;
        _refreshTokenRepository.Update(existingToken);

        await _refreshTokenRepository.AddAsync(new RefreshToken
        {
            UserId = existingToken.UserId,
            Token = newRefreshValue,
            ExpiresAt = newRefreshExpires
        }, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var (accessToken, accessExpiresAt) = _jwtTokenGenerator.GenerateToken(existingToken.User);
        return new AuthResponse(
            accessToken,
            accessExpiresAt,
            newRefreshValue,
            newRefreshExpires,
            MapUser(existingToken.User));
    }

    public async Task RevokeRefreshTokenAsync(RefreshTokenRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_refreshValidator, request, cancellationToken);

        var existingToken = await _refreshTokenRepository.GetByTokenAsync(request.RefreshToken.Trim(), cancellationToken);
        if (existingToken is null || existingToken.IsRevoked)
        {
            return;
        }

        existingToken.RevokedAt = _clock.UtcNow;
        _refreshTokenRepository.Update(existingToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task<UserSummaryDto> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _userRepository.GetByIdWithDetailsAsync(userId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy người dùng.", "USER_NOT_FOUND");

        return MapUser(user);
    }

    public async Task<UserSummaryDto> UpdateProfileAsync(
        Guid userId,
        UpdateProfileRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateProfileValidator, request, cancellationToken);

        var user = await _userRepository.GetByIdWithDetailsAsync(userId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy người dùng.", "USER_NOT_FOUND");

        if (request.FacultyId.HasValue)
        {
            var faculty = await _facultyRepository.GetByIdAsync(request.FacultyId.Value, cancellationToken);
            if (faculty is null)
            {
                throw new NotFoundException("Không tìm thấy khoa / viện được chọn.", "FACULTY_NOT_FOUND");
            }
        }

        user.FullName = request.FullName.Trim();
        user.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        user.FacultyId = request.FacultyId;
        user.UpdatedAt = _clock.UtcNow;

        _userRepository.Update(user);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var reloaded = await _userRepository.GetByIdWithDetailsAsync(userId, cancellationToken) ?? user;
        return MapUser(reloaded);
    }

    public async Task<UserSummaryDto> UpdateAvatarAsync(
        Guid userId,
        Stream fileStream,
        string fileName,
        CancellationToken cancellationToken = default)
    {
        var user = await _userRepository.GetByIdWithDetailsAsync(userId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy người dùng.", "USER_NOT_FOUND");

        var avatarUrl = await _fileStorageService.SaveFileAsync(fileStream, fileName, "avatars", cancellationToken);
        user.AvatarUrl = avatarUrl;
        user.UpdatedAt = _clock.UtcNow;

        _userRepository.Update(user);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        return MapUser(user);
    }

    public async Task ChangePasswordAsync(
        Guid userId,
        ChangePasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_changePasswordValidator, request, cancellationToken);

        var user = await _userRepository.GetByIdAsync(userId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy người dùng.", "USER_NOT_FOUND");

        if (!_passwordHasher.Verify(request.CurrentPassword, user.PasswordHash))
        {
            throw new Domain.Exceptions.ValidationException(
                "CurrentPassword",
                "Mật khẩu hiện tại không chính xác.");
        }

        var now = _clock.UtcNow;
        user.PasswordHash = _passwordHasher.Hash(request.NewPassword);
        user.UpdatedAt = now;
        _userRepository.Update(user);

        await _refreshTokenRepository.RevokeAllActiveByUserIdAsync(userId, now, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task ForgotPasswordAsync(
        ForgotPasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_forgotPasswordValidator, request, cancellationToken);

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await _userRepository.GetByEmailAsync(normalizedEmail, cancellationToken);
        if (user is null || !user.IsActive)
        {
            // Avoid leaking whether an email exists in the system
            return;
        }

        var otpCode = RandomNumberGenerator.GetInt32(100000, 1000000).ToString("D6");
        var now = _clock.UtcNow;

        user.PasswordResetTokenHash = ComputeSha256Hex(otpCode);
        user.PasswordResetExpiresAt = now.AddMinutes(PasswordResetExpiryMinutes);
        user.UpdatedAt = now;
        _userRepository.Update(user);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var subject = "[DNU UniEvent] Mã xác nhận khôi phục mật khẩu";
        var htmlBody =
            $"<p>Xin chào <strong>{user.FullName}</strong>,</p>" +
            $"<p>Bạn vừa yêu cầu đặt lại mật khẩu tài khoản DNU UniEvent. Mã xác nhận (OTP) của bạn là:</p>" +
            $"<p style=\"font-size:24px;font-weight:bold;letter-spacing:4px;color:#F36F21;\">{otpCode}</p>" +
            $"<p>Mã có hiệu lực trong <strong>{PasswordResetExpiryMinutes} phút</strong>. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>";

        await _emailService.SendAsync(user.Email, subject, htmlBody, cancellationToken);
    }

    public async Task ResetPasswordAsync(
        ResetPasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_resetPasswordValidator, request, cancellationToken);

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await _userRepository.GetByEmailAsync(normalizedEmail, cancellationToken);
        var now = _clock.UtcNow;

        if (user is null ||
            !user.IsActive ||
            string.IsNullOrWhiteSpace(user.PasswordResetTokenHash) ||
            !user.PasswordResetExpiresAt.HasValue ||
            user.PasswordResetExpiresAt.Value < now)
        {
            throw new Domain.Exceptions.ValidationException(
                "ResetCode",
                "Mã xác nhận khôi phục mật khẩu không hợp lệ hoặc đã hết hạn.");
        }

        var providedHash = ComputeSha256Hex(request.ResetCode.Trim());
        var expectedBytes = Encoding.UTF8.GetBytes(user.PasswordResetTokenHash);
        var providedBytes = Encoding.UTF8.GetBytes(providedHash);

        if (expectedBytes.Length != providedBytes.Length ||
            !CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes))
        {
            throw new Domain.Exceptions.ValidationException(
                "ResetCode",
                "Mã xác nhận khôi phục mật khẩu không chính xác.");
        }

        user.PasswordHash = _passwordHasher.Hash(request.NewPassword);
        user.PasswordResetTokenHash = null;
        user.PasswordResetExpiresAt = null;
        user.UpdatedAt = now;
        _userRepository.Update(user);

        await _refreshTokenRepository.RevokeAllActiveByUserIdAsync(user.Id, now, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ReputationLogDto>> GetReputationLogsAsync(
        Guid actorUserId,
        UserRole actorRole,
        Guid? targetUserId = null,
        CancellationToken cancellationToken = default)
    {
        var effectiveUserId = targetUserId ?? actorUserId;
        if (effectiveUserId != actorUserId && actorRole != UserRole.Admin)
        {
            throw new ForbiddenException(
                "Bạn không có quyền xem lịch sử điểm uy tín của người dùng khác.",
                "FORBIDDEN_REPUTATION_LOGS");
        }

        var logs = await _reputationLogRepository.GetByUserIdAsync(effectiveUserId, 100, cancellationToken);
        return logs.Select(l => new ReputationLogDto(
            l.Id,
            l.UserId,
            l.EventId,
            l.Event?.Title,
            l.RegistrationId,
            l.Delta,
            l.ScoreAfter,
            l.ReasonType,
            l.Note,
            l.CreatedAt)).ToList();
    }

    private async Task<AuthResponse> IssueTokenPairAsync(User user, CancellationToken cancellationToken)
    {
        var (accessToken, accessExpiresAt) = _jwtTokenGenerator.GenerateToken(user);
        var refreshValue = GenerateRefreshTokenString();
        var refreshExpiresAt = _clock.UtcNow.AddDays(RefreshTokenLifetimeDays);

        await _refreshTokenRepository.AddAsync(new RefreshToken
        {
            UserId = user.Id,
            Token = refreshValue,
            ExpiresAt = refreshExpiresAt
        }, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        return new AuthResponse(accessToken, accessExpiresAt, refreshValue, refreshExpiresAt, MapUser(user));
    }

    private static string GenerateRefreshTokenString() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(48))
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');

    private static string ComputeSha256Hex(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes);
    }

    private static UserSummaryDto MapUser(User user) => new(
        user.Id,
        user.StudentCode,
        user.Email,
        user.FullName,
        user.PhoneNumber,
        user.AvatarUrl,
        user.IsActive,
        user.Role,
        user.FacultyId,
        user.Faculty?.Name,
        user.ReputationScore,
        user.LockedUntil);
}
