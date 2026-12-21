using FluentValidation;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.Validators.Admin;

public class CreateFacultyRequestValidator : AbstractValidator<CreateFacultyRequest>
{
    public CreateFacultyRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Mã Khoa / Đơn vị không được để trống.")
            .MaximumLength(32).WithMessage("Mã Khoa / Đơn vị tối đa 32 ký tự.");

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên Khoa / Đơn vị không được để trống.")
            .MaximumLength(200).WithMessage("Tên Khoa / Đơn vị tối đa 200 ký tự.");

        RuleFor(x => x.Description)
            .MaximumLength(1000).When(x => !string.IsNullOrWhiteSpace(x.Description));

        RuleFor(x => x.ContactEmail)
            .EmailAddress().WithMessage("Email liên hệ không hợp lệ.")
            .MaximumLength(256)
            .When(x => !string.IsNullOrWhiteSpace(x.ContactEmail));
    }
}

public class UpdateFacultyRequestValidator : AbstractValidator<UpdateFacultyRequest>
{
    public UpdateFacultyRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Mã Khoa / Đơn vị không được để trống.")
            .MaximumLength(32);

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên Khoa / Đơn vị không được để trống.")
            .MaximumLength(200);

        RuleFor(x => x.Description)
            .MaximumLength(1000).When(x => !string.IsNullOrWhiteSpace(x.Description));

        RuleFor(x => x.ContactEmail)
            .EmailAddress().WithMessage("Email liên hệ không hợp lệ.")
            .MaximumLength(256)
            .When(x => !string.IsNullOrWhiteSpace(x.ContactEmail));
    }
}

public class CreateDrlCategoryRequestValidator : AbstractValidator<CreateDrlCategoryRequest>
{
    public CreateDrlCategoryRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Mã tiêu chí ĐRL không được để trống.")
            .MaximumLength(32);

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên tiêu chí ĐRL không được để trống.")
            .MaximumLength(250);

        RuleFor(x => x.Description)
            .MaximumLength(1000).When(x => !string.IsNullOrWhiteSpace(x.Description));

        RuleFor(x => x.MaxPoints)
            .InclusiveBetween(1, 100).WithMessage("Điểm tối đa phải nằm trong khoảng 1 đến 100.");
    }
}

public class UpdateDrlCategoryRequestValidator : AbstractValidator<UpdateDrlCategoryRequest>
{
    public UpdateDrlCategoryRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Mã tiêu chí ĐRL không được để trống.")
            .MaximumLength(32);

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên tiêu chí ĐRL không được để trống.")
            .MaximumLength(250);

        RuleFor(x => x.Description)
            .MaximumLength(1000).When(x => !string.IsNullOrWhiteSpace(x.Description));

        RuleFor(x => x.MaxPoints)
            .InclusiveBetween(1, 100).WithMessage("Điểm tối đa phải nằm trong khoảng 1 đến 100.");
    }
}

public class CreateSemesterRequestValidator : AbstractValidator<CreateSemesterRequest>
{
    public CreateSemesterRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Mã học kỳ không được để trống.")
            .MaximumLength(32);

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên học kỳ không được để trống.")
            .MaximumLength(200);

        RuleFor(x => x.EndDate)
            .GreaterThan(x => x.StartDate).WithMessage("Ngày kết thúc học kỳ phải sau ngày bắt đầu.");
    }
}

public class UpdateSemesterRequestValidator : AbstractValidator<UpdateSemesterRequest>
{
    public UpdateSemesterRequestValidator()
    {
        RuleFor(x => x.Code)
            .NotEmpty().WithMessage("Mã học kỳ không được để trống.")
            .MaximumLength(32);

        RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Tên học kỳ không được để trống.")
            .MaximumLength(200);

        RuleFor(x => x.EndDate)
            .GreaterThan(x => x.StartDate).WithMessage("Ngày kết thúc học kỳ phải sau ngày bắt đầu.");
    }
}

public class AdminCreateUserRequestValidator : AbstractValidator<AdminCreateUserRequest>
{
    public AdminCreateUserRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("Email không được để trống.")
            .EmailAddress().WithMessage("Định dạng email không hợp lệ.")
            .MaximumLength(256);

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage("Mật khẩu không được để trống.")
            .MinimumLength(8).WithMessage("Mật khẩu phải có ít nhất 8 ký tự.");

        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("Họ tên không được để trống.")
            .MaximumLength(150);

        RuleFor(x => x.StudentCode)
            .NotEmpty().When(x => x.Role == UserRole.Student)
            .WithMessage("Sinh viên bắt buộc phải có MSSV.")
            .MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.StudentCode));

        RuleFor(x => x.PhoneNumber)
            .MaximumLength(25).When(x => !string.IsNullOrWhiteSpace(x.PhoneNumber));

        RuleFor(x => x.Role).IsInEnum();
    }
}

public class AdminUpdateUserRequestValidator : AbstractValidator<AdminUpdateUserRequest>
{
    public AdminUpdateUserRequestValidator()
    {
        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("Họ tên không được để trống.")
            .MaximumLength(150);

        RuleFor(x => x.StudentCode)
            .NotEmpty().When(x => x.Role == UserRole.Student)
            .WithMessage("Sinh viên bắt buộc phải có MSSV.")
            .MaximumLength(32).When(x => !string.IsNullOrWhiteSpace(x.StudentCode));

        RuleFor(x => x.PhoneNumber)
            .MaximumLength(25).When(x => !string.IsNullOrWhiteSpace(x.PhoneNumber));

        RuleFor(x => x.Role).IsInEnum();
    }
}

public class AdjustReputationRequestValidator : AbstractValidator<AdjustReputationRequest>
{
    public AdjustReputationRequestValidator()
    {
        RuleFor(x => x.Delta)
            .NotEqual(0).WithMessage("Số điểm điều chỉnh phải khác 0.")
            .InclusiveBetween(-100, 100).WithMessage("Số điểm điều chỉnh phải nằm trong khoảng -100 đến +100.");

        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do điều chỉnh điểm uy tín.")
            .Must(r => !string.IsNullOrWhiteSpace(r) && r.Trim().Length >= 5)
            .WithMessage("Lý do điều chỉnh phải có ít nhất 5 ký tự.")
            .MaximumLength(500).WithMessage("Lý do điều chỉnh tối đa 500 ký tự.");
    }
}
