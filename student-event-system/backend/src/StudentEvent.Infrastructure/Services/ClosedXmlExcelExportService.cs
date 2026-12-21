using ClosedXML.Excel;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Application.DTOs.Drl;
using StudentEvent.Domain.Exceptions;

namespace StudentEvent.Infrastructure.Services;

public class ClosedXmlExcelExportService : IExcelExportService
{
    public byte[] ExportDrlReport(
        string sheetName,
        IReadOnlyList<DrlExportRowDto> rows,
        IReadOnlyList<VipGuestExportRowDto>? vipGuests = null)
    {
        using var workbook = new XLWorkbook();
        var safeSheet = sheetName.Length > 31 ? sheetName[..31] : sheetName;
        var ws = workbook.Worksheets.Add(safeSheet);
        PopulateEventDetailSheet(ws, rows);

        if (vipGuests is not null)
        {
            var vipWs = workbook.Worksheets.Add("Đại biểu & Khách VIP");
            PopulateVipGuestSheet(vipWs, vipGuests);
        }

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }

    public byte[] ExportUniversityDrlReport(
        IReadOnlyList<DrlCategoryDto> categories,
        IReadOnlyList<DrlStudentSummaryExportRowDto> summaryRows,
        IReadOnlyList<DrlExportRowDto> detailRows)
    {
        using var workbook = new XLWorkbook();

        // Sheet 1: TongHopSinhVien (per student, capped by category MaxPoints)
        var summaryWs = workbook.Worksheets.Add("TongHopSinhVien");
        var summaryHeaders = new List<string>
        {
            "STT",
            "MSSV",
            "Họ và tên",
            "Khoa / Viện"
        };
        foreach (var cat in categories)
        {
            summaryHeaders.Add($"{cat.Code} (Tối đa {cat.MaxPoints})");
        }

        summaryHeaders.Add("Tổng điểm ĐRL học kỳ");

        for (var col = 0; col < summaryHeaders.Count; col++)
        {
            StyleHeaderCell(summaryWs.Cell(1, col + 1), summaryHeaders[col]);
        }

        for (var i = 0; i < summaryRows.Count; i++)
        {
            var r = summaryRows[i];
            var rowNum = i + 2;
            summaryWs.Cell(rowNum, 1).Value = i + 1;
            summaryWs.Cell(rowNum, 2).Value = r.StudentCode;
            summaryWs.Cell(rowNum, 3).Value = r.FullName;
            summaryWs.Cell(rowNum, 4).Value = r.FacultyName;

            for (var c = 0; c < categories.Count; c++)
            {
                var catId = categories[c].Id;
                var pts = r.CategoryPoints.TryGetValue(catId, out var val) ? val : 0;
                summaryWs.Cell(rowNum, 5 + c).Value = pts;
            }

            var totalCell = summaryWs.Cell(rowNum, 5 + categories.Count);
            totalCell.Value = r.TotalPoints;
            totalCell.Style.Font.Bold = true;
        }

        ApplyTableBordersAndAutoFit(summaryWs, summaryRows.Count, summaryHeaders.Count);

        // Sheet 2: ChiTietSuKien
        var detailWs = workbook.Worksheets.Add("ChiTietSuKien");
        PopulateEventDetailSheet(detailWs, detailRows);

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }

    public byte[] GenerateStudentImportTemplate()
    {
        using var workbook = new XLWorkbook();
        var ws = workbook.Worksheets.Add("ImportSinhVien");

        var headers = new[]
        {
            "StudentCode",
            "FullName",
            "Email",
            "FacultyCode",
            "PhoneNumber",
            "InitialPassword"
        };

        for (var col = 0; col < headers.Length; col++)
        {
            StyleHeaderCell(ws.Cell(1, col + 1), headers[col]);
        }

        // Sample row to guide administrators
        ws.Cell(2, 1).Value = "1671020099";
        ws.Cell(2, 2).Value = "Nguyễn Văn Mẫu";
        ws.Cell(2, 3).Value = "sv.mau01@dainam.edu.vn";
        ws.Cell(2, 4).Value = "CNTT";
        ws.Cell(2, 5).Value = "0901234567";
        ws.Cell(2, 6).Value = "Student@123";

        ApplyTableBordersAndAutoFit(ws, 1, headers.Length);

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }

    public IReadOnlyList<StudentImportRowDto> ParseStudentImportExcel(Stream excelStream)
    {
        try
        {
            using var workbook = new XLWorkbook(excelStream);
            var ws = workbook.Worksheets.FirstOrDefault()
                ?? throw new ValidationException("file", "File Excel không chứa trang tính (worksheet) nào.");

            var headerRow = ws.Row(1);
            var headerMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var lastCol = Math.Max(headerRow.LastCellUsed()?.Address.ColumnNumber ?? 0, 6);

            for (var col = 1; col <= lastCol; col++)
            {
                var name = headerRow.Cell(col).GetString().Trim();
                if (!string.IsNullOrWhiteSpace(name) && !headerMap.ContainsKey(name))
                {
                    headerMap[name] = col;
                }
            }

            if (!headerMap.ContainsKey("StudentCode") ||
                !headerMap.ContainsKey("FullName") ||
                !headerMap.ContainsKey("Email"))
            {
                throw new ValidationException(
                    "file",
                    "File Excel thiếu cột bắt buộc. Vui lòng dùng đúng mẫu gồm các cột: StudentCode, FullName, Email, FacultyCode, PhoneNumber, InitialPassword.");
            }

            var lastRow = ws.LastRowUsed()?.RowNumber() ?? 1;
            var results = new List<StudentImportRowDto>();

            for (var rowNum = 2; rowNum <= lastRow; rowNum++)
            {
                var row = ws.Row(rowNum);
                string ReadCell(string columnName) =>
                    headerMap.TryGetValue(columnName, out var colIdx)
                        ? row.Cell(colIdx).GetString().Trim()
                        : string.Empty;

                var studentCode = ReadCell("StudentCode");
                var fullName = ReadCell("FullName");
                var email = ReadCell("Email");
                var facultyCode = ReadCell("FacultyCode");
                var phoneNumber = ReadCell("PhoneNumber");
                var initialPassword = ReadCell("InitialPassword");

                if (string.IsNullOrWhiteSpace(studentCode) &&
                    string.IsNullOrWhiteSpace(fullName) &&
                    string.IsNullOrWhiteSpace(email) &&
                    string.IsNullOrWhiteSpace(facultyCode) &&
                    string.IsNullOrWhiteSpace(phoneNumber) &&
                    string.IsNullOrWhiteSpace(initialPassword))
                {
                    continue;
                }

                results.Add(new StudentImportRowDto(
                    rowNum,
                    studentCode,
                    fullName,
                    email,
                    string.IsNullOrWhiteSpace(facultyCode) ? null : facultyCode,
                    string.IsNullOrWhiteSpace(phoneNumber) ? null : phoneNumber,
                    string.IsNullOrWhiteSpace(initialPassword) ? null : initialPassword));
            }

            return results;
        }
        catch (ValidationException)
        {
            throw;
        }
        catch (Exception)
        {
            throw new ValidationException("file", "Không thể đọc tệp Excel. Vui lòng kiểm tra định dạng .xlsx hợp lệ.");
        }
    }

    private static void PopulateEventDetailSheet(IXLWorksheet ws, IReadOnlyList<DrlExportRowDto> rows)
    {
        var headers = new[]
        {
            "STT",
            "MSSV",
            "Họ và tên",
            "Khoa / Viện",
            "Tên sự kiện",
            "Tiêu chí ĐRL",
            "Điểm cộng",
            "Hạng vé",
            "Số ghế",
            "Giờ Check-in (UTC+7)",
            "Giờ Check-out (UTC+7)"
        };

        for (var col = 0; col < headers.Length; col++)
        {
            StyleHeaderCell(ws.Cell(1, col + 1), headers[col]);
        }

        var vnOffset = TimeSpan.FromHours(7);
        for (var i = 0; i < rows.Count; i++)
        {
            var r = rows[i];
            var rowNum = i + 2;
            ws.Cell(rowNum, 1).Value = i + 1;
            ws.Cell(rowNum, 2).Value = r.StudentCode;
            ws.Cell(rowNum, 3).Value = r.FullName;
            ws.Cell(rowNum, 4).Value = r.FacultyName;
            ws.Cell(rowNum, 5).Value = r.EventTitle;
            ws.Cell(rowNum, 6).Value = r.DrlCategoryName;
            ws.Cell(rowNum, 7).Value = r.DrlPoints;
            ws.Cell(rowNum, 8).Value = r.TicketTier == Domain.Enums.TicketTier.Vip ? "VIP" : "Phổ thông";
            ws.Cell(rowNum, 9).Value = string.IsNullOrWhiteSpace(r.SeatLabel) ? "" : r.SeatLabel;
            ws.Cell(rowNum, 10).Value = r.CheckInTime.HasValue
                ? r.CheckInTime.Value.ToOffset(vnOffset).ToString("dd/MM/yyyy HH:mm:ss")
                : "";
            ws.Cell(rowNum, 11).Value = r.CheckOutTime.HasValue
                ? r.CheckOutTime.Value.ToOffset(vnOffset).ToString("dd/MM/yyyy HH:mm:ss")
                : "";
        }

        ApplyTableBordersAndAutoFit(ws, rows.Count, headers.Length);
    }

    private static void PopulateVipGuestSheet(IXLWorksheet ws, IReadOnlyList<VipGuestExportRowDto> vipGuests)
    {
        var headers = new[]
        {
            "STT",
            "Mã vé VIP",
            "Họ và tên Đại biểu",
            "Chức danh / Đơn vị",
            "Số ghế",
            "Trạng thái",
            "Giờ Check-in (UTC+7)",
            "Giờ Check-out (UTC+7)",
            "Người đón tiếp",
            "Ghi chú Lễ tân"
        };

        for (var col = 0; col < headers.Length; col++)
        {
            StyleHeaderCell(ws.Cell(1, col + 1), headers[col]);
        }

        var vnOffset = TimeSpan.FromHours(7);
        for (var i = 0; i < vipGuests.Count; i++)
        {
            var v = vipGuests[i];
            var rowNum = i + 2;
            ws.Cell(rowNum, 1).Value = i + 1;
            ws.Cell(rowNum, 2).Value = v.TicketCode;
            ws.Cell(rowNum, 3).Value = v.FullName;
            ws.Cell(rowNum, 4).Value = v.TitleOrOrganization;
            ws.Cell(rowNum, 5).Value = v.SeatLabel;
            ws.Cell(rowNum, 6).Value = v.StatusLabel;
            ws.Cell(rowNum, 7).Value = v.CheckInTime.HasValue
                ? v.CheckInTime.Value.ToOffset(vnOffset).ToString("dd/MM/yyyy HH:mm:ss")
                : "";
            ws.Cell(rowNum, 8).Value = v.CheckOutTime.HasValue
                ? v.CheckOutTime.Value.ToOffset(vnOffset).ToString("dd/MM/yyyy HH:mm:ss")
                : "";
            ws.Cell(rowNum, 9).Value = v.VerifiedByName ?? "";
            ws.Cell(rowNum, 10).Value = v.ReceptionNote ?? "";
        }

        ApplyTableBordersAndAutoFit(ws, vipGuests.Count, headers.Length);
    }

    private static void StyleHeaderCell(IXLCell cell, string title)
    {
        cell.Value = title;
        cell.Style.Font.Bold = true;
        cell.Style.Font.FontColor = XLColor.White;
        cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#F36F21");
        cell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
    }

    private static void ApplyTableBordersAndAutoFit(IXLWorksheet ws, int dataRowCount, int columnCount)
    {
        var range = ws.Range(1, 1, Math.Max(1, dataRowCount + 1), columnCount);
        range.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        range.Style.Border.InsideBorder = XLBorderStyleValues.Hair;
        ws.Columns().AdjustToContents();
    }
}
