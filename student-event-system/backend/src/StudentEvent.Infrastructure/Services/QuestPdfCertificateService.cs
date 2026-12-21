using QRCoder;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Certificates;

namespace StudentEvent.Infrastructure.Services;

public class QuestPdfCertificateService : ICertificatePdfService
{
    private const string DnuOrangeHex = "#F36F21";
    private const string DnuOrangeSoftHex = "#FDECE0";
    private const string WarmInkHex = "#181512";

    private readonly IFileStorageService _fileStorageService;

    static QuestPdfCertificateService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public QuestPdfCertificateService(IFileStorageService fileStorageService)
    {
        _fileStorageService = fileStorageService;
    }

    public async Task<(string RelativeUrl, byte[] PdfBytes)> GenerateAndSaveAsync(
        CertificateRenderModel model,
        CancellationToken cancellationToken = default)
    {
        var qrBytes = GenerateQrPng(model.VerifyUrl);
        var vnOffset = TimeSpan.FromHours(7);
        var eventDateStr = model.EventDate.ToOffset(vnOffset).ToString("dd/MM/yyyy");
        var issuedDateStr = model.IssuedAt.ToOffset(vnOffset).ToString("dd/MM/yyyy HH:mm");

        var document = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(36);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontSize(12).FontColor(WarmInkHex));

                page.Content()
                    .Border(4)
                    .BorderColor(DnuOrangeHex)
                    .Padding(28)
                    .Column(col =>
                    {
                        col.Spacing(12);

                        col.Item().AlignCenter().Text("TRƯỜNG ĐẠI HỌC ĐẠI NAM — PHÒNG CÔNG TÁC SINH VIÊN")
                            .FontSize(11)
                            .SemiBold()
                            .FontColor(Colors.Grey.Darken2);

                        col.Item().AlignCenter().Text("CHỨNG NHẬN THAM GIA SỰ KIỆN SINH VIÊN")
                            .FontSize(24)
                            .Bold()
                            .FontColor(DnuOrangeHex);

                        col.Item().AlignCenter().Text("CERTIFICATE OF PARTICIPATION")
                            .FontSize(12)
                            .SemiBold()
                            .FontColor(Colors.Grey.Darken1);

                        col.Item().PaddingVertical(6).LineHorizontal(1.5f).LineColor(DnuOrangeSoftHex);

                        col.Item().AlignCenter().Text("Trân trọng chứng nhận sinh viên:")
                            .FontSize(13);

                        col.Item().AlignCenter().Text(model.StudentName.ToUpperInvariant())
                            .FontSize(26)
                            .Bold()
                            .FontColor(WarmInkHex);

                        col.Item().AlignCenter().Text($"MSSV: {model.StudentCode}   |   {model.StudentFacultyName}")
                            .FontSize(13)
                            .SemiBold()
                            .FontColor(Colors.Grey.Darken2);

                        col.Item().AlignCenter().Text("Đã hoàn thành tham gia đầy đủ chương trình:")
                            .FontSize(13);

                        col.Item().AlignCenter().Text($"\"{model.EventTitle}\"")
                            .FontSize(18)
                            .Bold()
                            .FontColor(DnuOrangeHex);

                        col.Item().AlignCenter().Text($"Đơn vị tổ chức: {model.OrganizingFacultyName}  •  Ngày tổ chức: {eventDateStr}")
                            .FontSize(12)
                            .FontColor(Colors.Grey.Darken2);

                        col.Item().PaddingTop(16).Row(row =>
                        {
                            row.RelativeItem().Column(left =>
                            {
                                left.Item().Text("XÁC THỰC CHỨNG NHẬN").FontSize(10).Bold().FontColor(DnuOrangeHex);
                                left.Item().PaddingTop(4).Width(92).Image(qrBytes);
                                left.Item().PaddingTop(4).Text($"Mã xác thực: {model.VerificationCode}").FontSize(9).FontColor(Colors.Grey.Darken2);
                                left.Item().Text($"Cấp lúc: {issuedDateStr} (GMT+7)").FontSize(8).FontColor(Colors.Grey.Darken1);
                            });

                            row.RelativeItem().AlignRight().AlignBottom().Column(right =>
                            {
                                right.Item().AlignCenter().Text("ĐẠI DIỆN NHÀ TRƯỜNG").FontSize(11).Bold();
                                right.Item().PaddingVertical(14).AlignCenter().Text("✓ Đã ký số bởi DNU UniEvent")
                                    .FontSize(11)
                                    .Italic()
                                    .FontColor(Colors.Green.Darken2);
                                right.Item().AlignCenter().Text(model.OrganizingFacultyName).FontSize(12).SemiBold();
                            });
                        });
                    });
            });
        });

        var pdfBytes = document.GeneratePdf();
        await using var stream = new MemoryStream(pdfBytes);
        var relativeUrl = await _fileStorageService.SaveFileAsync(
            stream,
            $"{model.VerificationCode}.pdf",
            "certificates",
            cancellationToken);

        return (relativeUrl, pdfBytes);
    }

    private static byte[] GenerateQrPng(string content)
    {
        using var generator = new QRCodeGenerator();
        using var qrData = generator.CreateQrCode(content, QRCodeGenerator.ECCLevel.Q);
        var qrCode = new PngByteQRCode(qrData);
        return qrCode.GetGraphic(8);
    }
}
