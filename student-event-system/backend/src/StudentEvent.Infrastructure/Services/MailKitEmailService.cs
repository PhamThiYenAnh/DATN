using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MimeKit;
using StudentEvent.Application.Common;

namespace StudentEvent.Infrastructure.Services;

public class SmtpOptions
{
    public const string SectionName = "Smtp";
    public string? Host { get; set; }
    public int Port { get; set; } = 587;
    public string? Username { get; set; }
    public string? Password { get; set; }
    public string FromEmail { get; set; } = "noreply@university.edu.vn";
    public string FromName { get; set; } = "UniEvent - Hệ thống Sự kiện Sinh viên";
    public bool UseSsl { get; set; } = true;
}

public class MailKitEmailService : IEmailService
{
    private readonly SmtpOptions _options;
    private readonly ILogger<MailKitEmailService> _logger;

    public MailKitEmailService(IOptions<SmtpOptions> options, ILogger<MailKitEmailService> logger)
    {
        _options = options.Value;
        _logger = logger;
    }

    public async Task SendAsync(
        string toEmail,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken = default)
    {
        // Demo-friendly fallback when real SMTP credentials are not configured
        if (string.IsNullOrWhiteSpace(_options.Host))
        {
            _logger.LogInformation(
                "[SMTP DEMO FALLBACK] To: {To} | Subject: {Subject} | Body: {Body}",
                toEmail,
                subject,
                htmlBody);

            var logDir = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "uploads", "mail-logs");
            Directory.CreateDirectory(logDir);
            var logFile = Path.Combine(logDir, $"emails_{DateTimeOffset.UtcNow:yyyyMMdd}.log");
            await File.AppendAllTextAsync(
                logFile,
                $"[{DateTimeOffset.UtcNow:O}] TO: {toEmail} | SUBJECT: {subject}\n{htmlBody}\n---\n",
                cancellationToken);
            return;
        }

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(_options.FromName, _options.FromEmail));
        message.To.Add(MailboxAddress.Parse(toEmail));
        message.Subject = subject;
        message.Body = new BodyBuilder { HtmlBody = htmlBody }.ToMessageBody();

        using var client = new SmtpClient();
        var secureSocket = _options.UseSsl ? SecureSocketOptions.StartTls : SecureSocketOptions.Auto;
        await client.ConnectAsync(_options.Host, _options.Port, secureSocket, cancellationToken);

        if (!string.IsNullOrWhiteSpace(_options.Username))
        {
            await client.AuthenticateAsync(_options.Username, _options.Password ?? string.Empty, cancellationToken);
        }

        await client.SendAsync(message, cancellationToken);
        await client.DisconnectAsync(true, cancellationToken);
    }
}
