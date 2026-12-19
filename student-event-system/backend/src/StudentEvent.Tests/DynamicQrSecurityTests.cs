using FluentAssertions;
using StudentEvent.Application.DTOs.CheckIns;
using StudentEvent.Application.Services;

namespace StudentEvent.Tests;

public class DynamicQrSecurityTests
{
    private readonly QrSecurityService _service = new();
    private readonly Guid _eventId = Guid.Parse("50000000-0000-0000-0000-000000000001");
    private const string SecretKey = "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF";

    [Fact]
    public void Token_Should_Be_Valid_Within_Current_30s_Window()
    {
        var issuedAt = new DateTimeOffset(2026, 12, 19, 10, 0, 5, TimeSpan.Zero);
        var (token, expiresIn) = _service.GenerateDynamicQrToken(_eventId, SecretKey, DynamicQrCheckType.CheckIn, issuedAt);

        expiresIn.Should().Be(25);

        var scanAt = issuedAt.AddSeconds(20); // still in the same 30s window [0..29]
        var isValid = _service.ValidateDynamicQrToken(token, _eventId, SecretKey, scanAt, out var checkType, out var reason);

        isValid.Should().BeTrue();
        checkType.Should().Be(DynamicQrCheckType.CheckIn);
        reason.Should().BeNull();
    }

    [Fact]
    public void Token_From_Immediately_Preceding_30s_Window_Should_Be_Accepted_For_Network_Lag()
    {
        var issuedAt = new DateTimeOffset(2026, 12, 19, 10, 0, 29, TimeSpan.Zero);
        var (token, _) = _service.GenerateDynamicQrToken(_eventId, SecretKey, DynamicQrCheckType.CheckOut, issuedAt);

        // 2 seconds later crosses into the next 30s window
        var scanAt = issuedAt.AddSeconds(2);
        var isValid = _service.ValidateDynamicQrToken(token, _eventId, SecretKey, scanAt, out var checkType, out var reason);

        isValid.Should().BeTrue();
        checkType.Should().Be(DynamicQrCheckType.CheckOut);
        reason.Should().BeNull();
    }

    [Fact]
    public void Expired_Token_Older_Than_Previous_Window_Should_Be_Rejected()
    {
        var issuedAt = new DateTimeOffset(2026, 12, 19, 10, 0, 0, TimeSpan.Zero);
        var (token, _) = _service.GenerateDynamicQrToken(_eventId, SecretKey, DynamicQrCheckType.CheckIn, issuedAt);

        // 65 seconds later is 2 windows ahead -> expired
        var scanAt = issuedAt.AddSeconds(65);
        var isValid = _service.ValidateDynamicQrToken(token, _eventId, SecretKey, scanAt, out _, out var reason);

        isValid.Should().BeFalse();
        reason.Should().Contain("hết hạn");
    }

    [Fact]
    public void Tampered_Signature_Or_CheckType_Should_Be_Rejected()
    {
        var now = new DateTimeOffset(2026, 12, 19, 10, 0, 10, TimeSpan.Zero);
        var (token, _) = _service.GenerateDynamicQrToken(_eventId, SecretKey, DynamicQrCheckType.CheckIn, now);

        // Tamper CheckType from CheckIn to CheckOut without updating HMAC
        var tamperedCheckType = token.Replace("|CheckIn|", "|CheckOut|");
        var validTamperedType = _service.ValidateDynamicQrToken(tamperedCheckType, _eventId, SecretKey, now, out _, out var reason1);
        validTamperedType.Should().BeFalse();
        reason1.Should().Contain("Chữ ký");

        // Tamper last character of signature
        var lastChar = token[^1] == 'A' ? 'B' : 'A';
        var tamperedSig = token[..^1] + lastChar;
        var validTamperedSig = _service.ValidateDynamicQrToken(tamperedSig, _eventId, SecretKey, now, out _, out var reason2);
        validTamperedSig.Should().BeFalse();
        reason2.Should().Contain("Chữ ký");

        // Reject when verified against a different event
        var validWrongEvent = _service.ValidateDynamicQrToken(token, Guid.NewGuid(), SecretKey, now, out _, out var reason3);
        validWrongEvent.Should().BeFalse();
        reason3.Should().NotBeNullOrEmpty();
    }
}
