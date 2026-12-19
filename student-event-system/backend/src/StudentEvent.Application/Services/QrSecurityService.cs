using System.Security.Cryptography;
using System.Text;
using StudentEvent.Application.DTOs.CheckIns;

namespace StudentEvent.Application.Services;

public record ParsedDynamicQrToken(
    Guid EventId,
    long TimeWindow,
    DynamicQrCheckType CheckType,
    string Signature);

public interface IQrSecurityService
{
    int WindowSeconds { get; }
    (string Token, int ExpiresInSeconds) GenerateDynamicQrToken(
        Guid eventId,
        string hmacSecretKey,
        DynamicQrCheckType checkType,
        DateTimeOffset utcNow);

    bool TryParseToken(string token, out ParsedDynamicQrToken? parsed);

    bool ValidateDynamicQrToken(
        string token,
        Guid expectedEventId,
        string hmacSecretKey,
        DateTimeOffset utcNow,
        out DynamicQrCheckType checkType,
        out string? failureReason);
}

/// <summary>
/// Stateless HMAC-SHA256 30-second sliding-window dynamic QR generator and verifier (no Redis required).
/// </summary>
public class QrSecurityService : IQrSecurityService
{
    public int WindowSeconds => 30;

    public (string Token, int ExpiresInSeconds) GenerateDynamicQrToken(
        Guid eventId,
        string hmacSecretKey,
        DynamicQrCheckType checkType,
        DateTimeOffset utcNow)
    {
        var unixSeconds = utcNow.ToUnixTimeSeconds();
        var window = unixSeconds / WindowSeconds;
        var remaining = (int)(WindowSeconds - (unixSeconds % WindowSeconds));

        var signature = ComputeHmac(eventId, window, checkType, hmacSecretKey);
        var token = $"{eventId:N}|{window}|{checkType}|{signature}";
        return (token, remaining);
    }

    public bool TryParseToken(string token, out ParsedDynamicQrToken? parsed)
    {
        parsed = null;
        if (string.IsNullOrWhiteSpace(token))
        {
            return false;
        }

        var parts = token.Trim().Split('|');
        if (parts.Length != 4)
        {
            return false;
        }

        if (!Guid.TryParseExact(parts[0], "N", out var eventId) &&
            !Guid.TryParse(parts[0], out eventId))
        {
            return false;
        }

        if (!long.TryParse(parts[1], out var window))
        {
            return false;
        }

        if (!Enum.TryParse<DynamicQrCheckType>(parts[2], ignoreCase: true, out var checkType))
        {
            return false;
        }

        if (string.IsNullOrWhiteSpace(parts[3]))
        {
            return false;
        }

        parsed = new ParsedDynamicQrToken(eventId, window, checkType, parts[3]);
        return true;
    }

    public bool ValidateDynamicQrToken(
        string token,
        Guid expectedEventId,
        string hmacSecretKey,
        DateTimeOffset utcNow,
        out DynamicQrCheckType checkType,
        out string? failureReason)
    {
        checkType = DynamicQrCheckType.CheckIn;
        failureReason = null;

        if (!TryParseToken(token, out var parsed) || parsed is null)
        {
            failureReason = "Định dạng mã QR điểm danh không hợp lệ.";
            return false;
        }

        if (parsed.EventId != expectedEventId)
        {
            failureReason = "Mã QR không thuộc sự kiện này.";
            return false;
        }

        var currentWindow = utcNow.ToUnixTimeSeconds() / WindowSeconds;
        // Accept current 30s window and immediately preceding window to tolerate 1-2s network lag
        if (parsed.TimeWindow != currentWindow && parsed.TimeWindow != currentWindow - 1)
        {
            failureReason = "Mã QR động đã hết hạn. Vui lòng quét mã mới nhất trên màn hình.";
            return false;
        }

        var expectedSignature = ComputeHmac(parsed.EventId, parsed.TimeWindow, parsed.CheckType, hmacSecretKey);
        var providedBytes = Encoding.UTF8.GetBytes(parsed.Signature);
        var expectedBytes = Encoding.UTF8.GetBytes(expectedSignature);

        if (providedBytes.Length != expectedBytes.Length ||
            !CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes))
        {
            failureReason = "Chữ ký xác thực mã QR không hợp lệ hoặc đã bị chỉnh sửa.";
            return false;
        }

        checkType = parsed.CheckType;
        return true;
    }

    private static string ComputeHmac(Guid eventId, long timeWindow, DynamicQrCheckType checkType, string secretKey)
    {
        var payload = $"{eventId:N}:{timeWindow}:{checkType}";
        var keyBytes = Encoding.UTF8.GetBytes(secretKey);
        var payloadBytes = Encoding.UTF8.GetBytes(payload);
        var hash = HMACSHA256.HashData(keyBytes, payloadBytes);
        return Convert.ToBase64String(hash)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }
}
