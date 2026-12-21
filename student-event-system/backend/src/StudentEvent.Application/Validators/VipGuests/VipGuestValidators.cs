using FluentValidation;
using StudentEvent.Application.DTOs.VipGuests;

namespace StudentEvent.Application.Validators.VipGuests;

public class CreateVipGuestRequestValidator : AbstractValidator<CreateVipGuestRequest>
{
    public CreateVipGuestRequestValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("Họ tên Đại biểu / Khách VIP không được để trống.")
            .MaximumLength(150).WithMessage("Họ tên tối đa 150 ký tự.");

        RuleFor(x => x.TitleOrOrganization)
            .NotEmpty().WithMessage("Chức danh / Đơn vị công tác không được để trống.")
            .MaximumLength(200).WithMessage("Chức danh / Đơn vị tối đa 200 ký tự.");

        RuleFor(x => x.Email)
            .EmailAddress().WithMessage("Địa chỉ email khách VIP không hợp lệ.")
            .MaximumLength(150)
            .When(x => !string.IsNullOrWhiteSpace(x.Email));

        RuleFor(x => x.PhoneNumber)
            .MaximumLength(30).WithMessage("Số điện thoại tối đa 30 ký tự.")
            .When(x => !string.IsNullOrWhiteSpace(x.PhoneNumber));

        RuleFor(x => x.SeatLabel)
            .MaximumLength(50).WithMessage("Số ghế tối đa 50 ký tự.")
            .When(x => !string.IsNullOrWhiteSpace(x.SeatLabel));

        RuleFor(x => x.ReceptionNote)
            .MaximumLength(300).WithMessage("Ghi chú đón tiếp tối đa 300 ký tự.")
            .When(x => !string.IsNullOrWhiteSpace(x.ReceptionNote));
    }
}

public class UpdateVipGuestRequestValidator : AbstractValidator<UpdateVipGuestRequest>
{
    public UpdateVipGuestRequestValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("Họ tên Đại biểu / Khách VIP không được để trống.")
            .MaximumLength(150).WithMessage("Họ tên tối đa 150 ký tự.");

        RuleFor(x => x.TitleOrOrganization)
            .NotEmpty().WithMessage("Chức danh / Đơn vị công tác không được để trống.")
            .MaximumLength(200).WithMessage("Chức danh / Đơn vị tối đa 200 ký tự.");

        RuleFor(x => x.Email)
            .EmailAddress().WithMessage("Địa chỉ email khách VIP không hợp lệ.")
            .MaximumLength(150)
            .When(x => !string.IsNullOrWhiteSpace(x.Email));

        RuleFor(x => x.PhoneNumber)
            .MaximumLength(30).WithMessage("Số điện thoại tối đa 30 ký tự.")
            .When(x => !string.IsNullOrWhiteSpace(x.PhoneNumber));

        RuleFor(x => x.SeatLabel)
            .NotEmpty().WithMessage("Số ghế VIP không được để trống.")
            .MaximumLength(50).WithMessage("Số ghế tối đa 50 ký tự.");

        RuleFor(x => x.ReceptionNote)
            .MaximumLength(300).WithMessage("Ghi chú đón tiếp tối đa 300 ký tự.")
            .When(x => !string.IsNullOrWhiteSpace(x.ReceptionNote));
    }
}

public class UpdateRegistrationTierRequestValidator : AbstractValidator<UpdateRegistrationTierRequest>
{
    public UpdateRegistrationTierRequestValidator()
    {
        RuleFor(x => x.Tier)
            .IsInEnum().WithMessage("Hạng vé không hợp lệ.");

        RuleFor(x => x.SeatLabel)
            .MaximumLength(50).WithMessage("Vị trí ghế tối đa 50 ký tự.")
            .When(x => !string.IsNullOrWhiteSpace(x.SeatLabel));
    }
}
