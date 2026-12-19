using FluentValidation;
using StudentEvent.Application.DTOs.Certificates;

namespace StudentEvent.Application.Validators.Certificates;

public class SubmitFeedbackRequestValidator : AbstractValidator<SubmitFeedbackRequest>
{
    public SubmitFeedbackRequestValidator()
    {
        RuleFor(x => x.Rating)
            .InclusiveBetween(1, 5)
            .WithMessage("Đánh giá (Rating) phải nằm trong khoảng từ 1 đến 5 sao.");

        RuleFor(x => x.Comment)
            .MaximumLength(2000)
            .WithMessage("Nhận xét tối đa 2000 ký tự.");
    }
}
