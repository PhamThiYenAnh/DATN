using FluentValidation;
using StudentEvent.Application.DTOs.CheckIns;

namespace StudentEvent.Application.Validators.CheckIns;

public class ScanDynamicQrRequestValidator : AbstractValidator<ScanDynamicQrRequest>
{
    public ScanDynamicQrRequestValidator()
    {
        RuleFor(x => x.QrToken)
            .NotEmpty().WithMessage("Mã QR điểm danh không được để trống.");

        RuleFor(x => x.Latitude)
            .InclusiveBetween(-90, 90).When(x => x.Latitude.HasValue)
            .WithMessage("Vĩ độ GPS không hợp lệ.");

        RuleFor(x => x.Longitude)
            .InclusiveBetween(-180, 180).When(x => x.Longitude.HasValue)
            .WithMessage("Kinh độ GPS không hợp lệ.");
    }
}

public class ScanTicketRequestValidator : AbstractValidator<ScanTicketRequest>
{
    public ScanTicketRequestValidator()
    {
        RuleFor(x => x)
            .Must(x => !string.IsNullOrWhiteSpace(x.TicketCode) ||
                       (!string.IsNullOrWhiteSpace(x.StudentCode) && x.EventId.HasValue))
            .WithMessage("Vui lòng quét mã vé (TicketCode) hoặc chọn sự kiện kèm MSSV để điểm danh thủ công.");

        RuleFor(x => x.CheckType).IsInEnum();
    }
}
