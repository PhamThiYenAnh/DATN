using FluentValidation;
using StudentEvent.Application.DTOs.Events;

namespace StudentEvent.Application.Validators.Events;

public class CreateEventRequestValidator : AbstractValidator<CreateEventRequest>
{
    public CreateEventRequestValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Tên sự kiện không được để trống.")
            .MaximumLength(250);

        RuleFor(x => x.Description)
            .NotEmpty().WithMessage("Mô tả sự kiện không được để trống.");

        RuleFor(x => x.LocationName)
            .NotEmpty().WithMessage("Địa điểm không được để trống.")
            .MaximumLength(250);

        RuleFor(x => x.PosterUrl)
            .MaximumLength(500).When(x => !string.IsNullOrWhiteSpace(x.PosterUrl))
            .WithMessage("Đường dẫn ảnh poster tối đa 500 ký tự.");

        RuleFor(x => x.StartTime)
            .GreaterThan(_ => DateTimeOffset.UtcNow).WithMessage("Thời gian bắt đầu phải ở tương lai.");

        RuleFor(x => x.EndTime)
            .GreaterThan(x => x.StartTime).WithMessage("Thời gian kết thúc phải sau thời gian bắt đầu.");

        RuleFor(x => x.RegistrationDeadline)
            .LessThanOrEqualTo(x => x.StartTime).WithMessage("Hạn đăng ký phải trước hoặc bằng thời gian bắt đầu.");

        RuleFor(x => x.MaxCapacity)
            .GreaterThan(0).WithMessage("Sức chứa tối đa phải lớn hơn 0.");

        RuleFor(x => x.VipCapacity)
            .InclusiveBetween(0, 500).WithMessage("Quỹ ghế Khách VIP phải nằm trong khoảng 0 đến 500.");

        RuleFor(x => x.CheckInRadiusMeters)
            .InclusiveBetween(10, 5000).WithMessage("Bán kính check-in phải nằm trong khoảng 10m - 5000m.");

        RuleFor(x => x.DrlPoints)
            .InclusiveBetween(0, 100).WithMessage("Điểm rèn luyện phải từ 0 đến 100.");

        RuleFor(x => x.Latitude)
            .InclusiveBetween(-90, 90).When(x => x.Latitude.HasValue)
            .WithMessage("Vĩ độ (Latitude) phải trong khoảng -90 đến 90.");

        RuleFor(x => x.Longitude)
            .InclusiveBetween(-180, 180).When(x => x.Longitude.HasValue)
            .WithMessage("Kinh độ (Longitude) phải trong khoảng -180 đến 180.");

        RuleFor(x => x)
            .Must(x => x.Latitude.HasValue == x.Longitude.HasValue)
            .WithMessage("Vui lòng cung cấp đầy đủ cả Vĩ độ (Latitude) và Kinh độ (Longitude), hoặc để trống cả hai.");

        RuleFor(x => x.DrlCategoryId).NotEmpty().WithMessage("Vui lòng chọn tiêu chí điểm rèn luyện.");
    }
}

public class UpdateEventRequestValidator : AbstractValidator<UpdateEventRequest>
{
    public UpdateEventRequestValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("Tên sự kiện không được để trống.")
            .MaximumLength(250);

        RuleFor(x => x.Description)
            .NotEmpty().WithMessage("Mô tả sự kiện không được để trống.");

        RuleFor(x => x.LocationName)
            .NotEmpty().WithMessage("Địa điểm không được để trống.")
            .MaximumLength(250);

        RuleFor(x => x.EndTime)
            .GreaterThan(x => x.StartTime).WithMessage("Thời gian kết thúc phải sau thời gian bắt đầu.");

        RuleFor(x => x.RegistrationDeadline)
            .LessThanOrEqualTo(x => x.StartTime).WithMessage("Hạn đăng ký phải trước hoặc bằng thời gian bắt đầu.");

        RuleFor(x => x.MaxCapacity)
            .GreaterThan(0).WithMessage("Sức chứa tối đa phải lớn hơn 0.");

        RuleFor(x => x.VipCapacity)
            .InclusiveBetween(0, 500).WithMessage("Quỹ ghế Khách VIP phải nằm trong khoảng 0 đến 500.");

        RuleFor(x => x.CheckInRadiusMeters)
            .InclusiveBetween(10, 5000).WithMessage("Bán kính check-in phải nằm trong khoảng 10m - 5000m.");

        RuleFor(x => x.DrlPoints)
            .InclusiveBetween(0, 100).WithMessage("Điểm rèn luyện phải từ 0 đến 100.");

        RuleFor(x => x.PosterUrl)
            .MaximumLength(500).When(x => !string.IsNullOrWhiteSpace(x.PosterUrl))
            .WithMessage("Đường dẫn ảnh poster tối đa 500 ký tự.");

        RuleFor(x => x.Latitude)
            .InclusiveBetween(-90, 90).When(x => x.Latitude.HasValue)
            .WithMessage("Vĩ độ (Latitude) phải trong khoảng -90 đến 90.");

        RuleFor(x => x.Longitude)
            .InclusiveBetween(-180, 180).When(x => x.Longitude.HasValue)
            .WithMessage("Kinh độ (Longitude) phải trong khoảng -180 đến 180.");

        RuleFor(x => x)
            .Must(x => x.Latitude.HasValue == x.Longitude.HasValue)
            .WithMessage("Vui lòng cung cấp đầy đủ cả Vĩ độ (Latitude) và Kinh độ (Longitude), hoặc để trống cả hai.");

        RuleFor(x => x.DrlCategoryId).NotEmpty();
    }
}

public class RejectEventRequestValidator : AbstractValidator<RejectEventRequest>
{
    public RejectEventRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do từ chối sự kiện.")
            .MaximumLength(1000);
    }
}

public class CancelEventRequestValidator : AbstractValidator<CancelEventRequest>
{
    public CancelEventRequestValidator()
    {
        RuleFor(x => x.Reason)
            .NotEmpty().WithMessage("Vui lòng nhập lý do hủy sự kiện.")
            .Must(r => !string.IsNullOrWhiteSpace(r) && r.Trim().Length >= 10)
            .WithMessage("Lý do hủy sự kiện phải có ít nhất 10 ký tự.")
            .MaximumLength(1000).WithMessage("Lý do hủy sự kiện không được vượt quá 1000 ký tự.");
    }
}

public class AssignEventManagerRequestValidator : AbstractValidator<AssignEventManagerRequest>
{
    public AssignEventManagerRequestValidator()
    {
        RuleFor(x => x.ManagerUserId)
            .NotEmpty().WithMessage("Vui lòng chọn Chủ nhiệm Sự kiện.");
    }
}

public class AssignEventScannersRequestValidator : AbstractValidator<AssignEventScannersRequest>
{
    public AssignEventScannersRequestValidator()
    {
        RuleFor(x => x.ScannerUserIds)
            .NotNull().WithMessage("Danh sách Người soát vé không hợp lệ.");
    }
}
