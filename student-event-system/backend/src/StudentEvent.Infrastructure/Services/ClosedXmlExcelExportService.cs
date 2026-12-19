using ClosedXML.Excel;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Drl;

namespace StudentEvent.Infrastructure.Services;

public class ClosedXmlExcelExportService : IExcelExportService
{
    public byte[] ExportDrlReport(string sheetName, IReadOnlyList<DrlExportRowDto> rows)
    {
        using var workbook = new XLWorkbook();
        var safeSheet = sheetName.Length > 31 ? sheetName[..31] : sheetName;
        var ws = workbook.Worksheets.Add(safeSheet);

        var headers = new[]
        {
            "STT",
            "MSSV",
            "Họ và tên",
            "Khoa / Viện",
            "Tên sự kiện",
            "Tiêu chí ĐRL",
            "Điểm cộng",
            "Giờ Check-in (UTC+7)",
            "Giờ Check-out (UTC+7)"
        };

        for (var col = 0; col < headers.Length; col++)
        {
            var cell = ws.Cell(1, col + 1);
            cell.Value = headers[col];
            cell.Style.Font.Bold = true;
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#3730A3");
            cell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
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
            ws.Cell(rowNum, 8).Value = r.CheckInTime.HasValue
                ? r.CheckInTime.Value.ToOffset(vnOffset).ToString("dd/MM/yyyy HH:mm:ss")
                : "";
            ws.Cell(rowNum, 9).Value = r.CheckOutTime.HasValue
                ? r.CheckOutTime.Value.ToOffset(vnOffset).ToString("dd/MM/yyyy HH:mm:ss")
                : "";
        }

        ws.Range(1, 1, Math.Max(1, rows.Count + 1), headers.Length).Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        ws.Range(1, 1, Math.Max(1, rows.Count + 1), headers.Length).Style.Border.InsideBorder = XLBorderStyleValues.Hair;
        ws.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        return ms.ToArray();
    }
}
