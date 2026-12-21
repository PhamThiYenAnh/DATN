using FluentValidation;
using StudentEvent.Application.DTOs.Appeals;

namespace StudentEvent.Application.Validators.Appeals;

public class CreateAbsenceAppealRequestValidator : AbstractValidator<CreateAbsenceAppealRequest>
{
    public CreateAbsenceAppealRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do xin vắng mặt có phép.")
            .Must(r => !string.IsNullOrWhiteSpace(r) && r.Trim().Length >= 15)
            .WithMessage("Lý do giải trình phải có ít nhất 15 ký tự.")
            .MaximumLength(2000).WithMessage("Lý do giải trình tối đa 2000 ký tự.");

        RuleFor(x => x.EvidenceUrl)
            .NotEmpty().WithMessage("Vui lòng đính kèm ảnh hoặc file PDF minh chứng.")
            .MaximumLength(500)
            .Must(IsSafeEvidenceUrl)
            .WithMessage("Đường dẫn minh chứng không hợp lệ (chỉ chấp nhận tệp đã tải lên hoặc liên kết HTTP/HTTPS).");
    }

    private static bool IsSafeEvidenceUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url))
        {
            return false;
        }

        var trimmed = url.Trim();
        return trimmed.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase) ||
               trimmed.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
               trimmed.StartsWith("http://", StringComparison.OrdinalIgnoreCase);
    }
}

public class ApproveAppealRequestValidator : AbstractValidator<ApproveAppealRequest>
{
    public ApproveAppealRequestValidator()
    {
        RuleFor(x => x.ReviewNote)
            .MaximumLength(1000).WithMessage("Ghi chú xét duyệt tối đa 1000 ký tự.")
            .When(x => !string.IsNullOrWhiteSpace(x.ReviewNote));
    }
}

public class RejectAppealRequestValidator : AbstractValidator<RejectAppealRequest>
{
    public RejectAppealRequestValidator()
    {
        RuleFor(x => x.ReviewNote)
            .NotEmpty().WithMessage("Vui lòng nhập lý do từ chối đơn giải trình.")
            .Must(r => !string.IsNullOrWhiteSpace(r) && r.Trim().Length >= 10)
            .WithMessage("Lý do từ chối phải có ít nhất 10 ký tự.")
            .MaximumLength(1000).WithMessage("Lý do từ chối tối đa 1000 ký tự.");
    }
}
