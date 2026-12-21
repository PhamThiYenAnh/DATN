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

        RuleFor(x => x.DeviceFingerprintHash)
            .MaximumLength(128)
            .When(x => !string.IsNullOrWhiteSpace(x.DeviceFingerprintHash))
            .WithMessage("Mã định danh thiết bị tối đa 128 ký tự.");

        RuleFor(x => x.GpsAccuracyMeters)
            .GreaterThanOrEqualTo(0)
            .When(x => x.GpsAccuracyMeters.HasValue)
            .WithMessage("Sai số GPS phải lớn hơn hoặc bằng 0.");
    }
}

public class ScanTicketRequestValidator : AbstractValidator<ScanTicketRequest>
{
    public ScanTicketRequestValidator()
    {
        RuleFor(x => x)
            .Must(x => !string.IsNullOrWhiteSpace(x.TicketCode) ||
                       (!string.IsNullOrWhiteSpace(x.StudentCode) && x.EventId.HasValue))
            .WithMessage("Vui lòng quét mã vé (TicketCode) hoặc chọn sự kiện kèm MSSV để điểm danh.");

        RuleFor(x => x.TicketCode)
            .MaximumLength(64).When(x => !string.IsNullOrWhiteSpace(x.TicketCode))
            .WithMessage("Mã vé tối đa 64 ký tự.");

        RuleFor(x => x.StudentCode)
            .MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.StudentCode))
            .WithMessage("MSSV tối đa 32 ký tự.");

        RuleFor(x => x.CheckType).IsInEnum();
    }
}

public class ConfirmScanRequestValidator : AbstractValidator<ConfirmScanRequest>
{
    public ConfirmScanRequestValidator()
    {
        RuleFor(x => x.EventId)
            .NotEmpty().WithMessage("Vui lòng chọn sự kiện cần soát vé.");

        RuleFor(x => x.TicketCodeOrStudentCode)
            .NotEmpty().WithMessage("Vui lòng quét mã QR vé hoặc nhập MSSV.")
            .MaximumLength(64).WithMessage("Mã vé hoặc MSSV tối đa 64 ký tự.");

        RuleFor(x => x.CheckType).IsInEnum();
    }
}
