using FluentValidation;
using StudentEvent.Application.DTOs.Registrations;

namespace StudentEvent.Application.Validators.Registrations;

public class RegisterEventRequestValidator : AbstractValidator<RegisterEventRequest>
{
    public RegisterEventRequestValidator()
    {
        RuleFor(x => x.EventId)
            .NotEmpty().WithMessage("EventId không được để trống.");
    }
}
