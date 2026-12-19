using System.Security.Cryptography;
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

    private readonly IUserRepository _userRepository;
    private readonly IRefreshTokenRepository _refreshTokenRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IJwtTokenGenerator _jwtTokenGenerator;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<LoginRequest> _loginValidator;
    private readonly IValidator<RegisterRequest> _registerValidator;
    private readonly IValidator<RefreshTokenRequest> _refreshValidator;

    public AuthService(
        IUserRepository userRepository,
        IRefreshTokenRepository refreshTokenRepository,
        IUnitOfWork unitOfWork,
        IPasswordHasher passwordHasher,
        IJwtTokenGenerator jwtTokenGenerator,
        IDateTimeProvider clock,
        IValidator<LoginRequest> loginValidator,
        IValidator<RegisterRequest> registerValidator,
        IValidator<RefreshTokenRequest> refreshValidator)
    {
        _userRepository = userRepository;
        _refreshTokenRepository = refreshTokenRepository;
        _unitOfWork = unitOfWork;
        _passwordHasher = passwordHasher;
        _jwtTokenGenerator = jwtTokenGenerator;
        _clock = clock;
        _loginValidator = loginValidator;
        _registerValidator = registerValidator;
        _refreshValidator = refreshValidator;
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
        if (existingToken is null || !existingToken.IsActive(_clock.UtcNow))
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

    private static UserSummaryDto MapUser(User user) => new(
        user.Id,
        user.StudentCode,
        user.Email,
        user.FullName,
        user.Role,
        user.FacultyId,
        user.Faculty?.Name,
        user.OrganizationId,
        user.Organization?.Name,
        user.ReputationScore,
        user.LockedUntil);
}
