using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Permissions;

namespace StudentEvent.Application.Validators.Permissions;

public class UpdateEventManagerPermissionsRequestValidator : AbstractValidator<UpdateEventManagerPermissionsRequest>
{
    public UpdateEventManagerPermissionsRequestValidator()
    {
        RuleFor(x => x.Permissions)
            .NotNull().WithMessage("Danh sách quyền Chủ nhiệm không hợp lệ.")
            .Must(perms => EventPermissionCatalog.TryParseNames(perms, out _, out _))
            .WithMessage("Danh sách quyền chứa mã quyền không hợp lệ.");
    }
}

public class UpsertEventStaffPermissionRequestValidator : AbstractValidator<UpsertEventStaffPermissionRequest>
{
    public UpsertEventStaffPermissionRequestValidator()
    {
        RuleFor(x => x.UserId)
            .NotEmpty().WithMessage("Vui lòng chọn nhân sự cần phân quyền.");

        RuleFor(x => x.RoleLabel)
            .NotEmpty().WithMessage("Vui lòng nhập vai trò / nhãn công việc trong sự kiện.")
            .MaximumLength(80).WithMessage("Vai trò công việc tối đa 80 ký tự.");

        RuleFor(x => x.Permissions)
            .NotNull().WithMessage("Vui lòng chọn ít nhất một quyền sự kiện.")
            .Must(perms => perms is not null && EventPermissionCatalog.TryParseNames(perms, out var parsed, out _) && parsed != Domain.Enums.EventPermission.None)
            .WithMessage("Vui lòng chọn ít nhất một quyền sự kiện hợp lệ.");
    }
}
