using System.Security.Cryptography;
using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public class EventService : IEventService
{
    private readonly IEventRepository _eventRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IUserRepository _userRepository;
    private readonly IRepository<Organization> _organizationRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IValidator<CreateEventRequest> _createValidator;
    private readonly IValidator<UpdateEventRequest> _updateValidator;
    private readonly IValidator<RejectEventRequest> _rejectValidator;

    public EventService(
        IEventRepository eventRepository,
        IRegistrationRepository registrationRepository,
        IUserRepository userRepository,
        IRepository<Organization> organizationRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IValidator<CreateEventRequest> createValidator,
        IValidator<UpdateEventRequest> updateValidator,
        IValidator<RejectEventRequest> rejectValidator)
    {
        _eventRepository = eventRepository;
        _registrationRepository = registrationRepository;
        _userRepository = userRepository;
        _organizationRepository = organizationRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _rejectValidator = rejectValidator;
    }

    public async Task<PagedResult<EventSummaryDto>> GetEventsAsync(
        EventFilterRequest filter,
        CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 50);
        // Public discovery defaults to Approved events when no explicit status filter is supplied
        var effectiveStatus = filter.Status ?? EventStatus.Approved;

        var (items, totalCount) = await _eventRepository.GetPagedAsync(
            filter.Search,
            effectiveStatus,
            filter.DrlCategoryId,
            filter.OrganizationId,
            filter.FromDate,
            filter.ToDate,
            page,
            pageSize,
            cancellationToken);

        return new PagedResult<EventSummaryDto>
        {
            Items = items.Select(MapSummary).ToList(),
            TotalCount = totalCount,
            PageNumber = page,
            PageSize = pageSize
        };
    }

    public async Task<EventDetailDto> GetEventByIdAsync(
        Guid id,
        Guid? currentUserId = null,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdWithDetailsAsync(id, cancellationToken)
            ?? throw new NotFoundException($"Không tìm thấy sự kiện với mã '{id}'.", "EVENT_NOT_FOUND");

        Registration? myReg = null;
        if (currentUserId.HasValue)
        {
            myReg = await _registrationRepository.GetActiveByEventAndStudentAsync(id, currentUserId.Value, cancellationToken);
        }

        return MapDetail(ev, myReg);
    }

    public async Task<EventDetailDto> CreateEventAsync(
        Guid creatorUserId,
        UserRole creatorRole,
        CreateEventRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, cancellationToken);

        var creator = await _userRepository.GetByIdAsync(creatorUserId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tài khoản người tạo.", "USER_NOT_FOUND");

        Guid organizationId;
        if (creatorRole == UserRole.Organizer && creator.OrganizationId.HasValue)
        {
            organizationId = creator.OrganizationId.Value;
        }
        else if (request.OrganizationId.HasValue && request.OrganizationId.Value != Guid.Empty)
        {
            organizationId = request.OrganizationId.Value;
        }
        else
        {
            var orgs = await _organizationRepository.ListAllAsync(cancellationToken);
            var firstOrg = orgs.FirstOrDefault()
                ?? throw new Domain.Exceptions.ValidationException("OrganizationId", "Vui lòng chọn đơn vị/CLB tổ chức.");
            organizationId = firstOrg.Id;
        }

        var ev = new Event
        {
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            PosterUrl = string.IsNullOrWhiteSpace(request.PosterUrl) ? null : request.PosterUrl.Trim(),
            StartTime = request.StartTime.ToUniversalTime(),
            EndTime = request.EndTime.ToUniversalTime(),
            RegistrationDeadline = request.RegistrationDeadline.ToUniversalTime(),
            LocationName = request.LocationName.Trim(),
            Latitude = request.Latitude,
            Longitude = request.Longitude,
            CheckInRadiusMeters = request.CheckInRadiusMeters,
            MaxCapacity = request.MaxCapacity,
            RegisteredCount = 0,
            DrlPoints = request.DrlPoints,
            // Default to Pending for Admin approval workflow
            Status = EventStatus.Pending,
            RequireCheckOut = request.RequireCheckOut,
            HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
            OrganizationId = organizationId,
            DrlCategoryId = request.DrlCategoryId,
            CreatedByUserId = creatorUserId
        };

        await _eventRepository.AddAsync(ev, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        return MapDetail(loaded, null);
    }

    public async Task<EventDetailDto> UpdateEventAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        UpdateEventRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, cancellationToken);

        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        var actor = await _userRepository.GetByIdAsync(actorUserId, cancellationToken);
        if (actorRole != UserRole.Admin)
        {
            var ownsEvent = ev.CreatedByUserId == actorUserId ||
                            (actor?.OrganizationId.HasValue == true && actor.OrganizationId == ev.OrganizationId);
            if (!ownsEvent)
            {
                throw new ForbiddenException("Bạn không có quyền chỉnh sửa sự kiện của đơn vị khác.", "FORBIDDEN_EVENT");
            }
        }

        if (request.MaxCapacity < ev.RegisteredCount)
        {
            throw new ConflictException(
                $"Sức chứa mới ({request.MaxCapacity}) không thể nhỏ hơn số sinh viên đã đăng ký ({ev.RegisteredCount}).",
                "CAPACITY_BELOW_REGISTERED");
        }

        ev.Title = request.Title.Trim();
        ev.Description = request.Description.Trim();
        ev.PosterUrl = string.IsNullOrWhiteSpace(request.PosterUrl) ? ev.PosterUrl : request.PosterUrl.Trim();
        ev.StartTime = request.StartTime.ToUniversalTime();
        ev.EndTime = request.EndTime.ToUniversalTime();
        ev.RegistrationDeadline = request.RegistrationDeadline.ToUniversalTime();
        ev.LocationName = request.LocationName.Trim();
        ev.Latitude = request.Latitude;
        ev.Longitude = request.Longitude;
        ev.CheckInRadiusMeters = request.CheckInRadiusMeters;
        ev.MaxCapacity = request.MaxCapacity;
        ev.DrlPoints = request.DrlPoints;
        ev.RequireCheckOut = request.RequireCheckOut;
        ev.DrlCategoryId = request.DrlCategoryId;

        if (ev.Status == EventStatus.Rejected)
        {
            ev.Status = EventStatus.Pending;
            ev.RejectionReason = null;
        }

        _eventRepository.Update(ev);
        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        return MapDetail(loaded, null);
    }

    public async Task<IReadOnlyList<EventSummaryDto>> GetMyEventsAsync(
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var actor = await _userRepository.GetByIdAsync(actorUserId, cancellationToken);
        var events = await _eventRepository.GetByOrganizerAsync(
            actor?.OrganizationId,
            actorUserId,
            includeAllForAdmin: actorRole == UserRole.Admin,
            cancellationToken);

        return events.Select(MapSummary).ToList();
    }

    public async Task<IReadOnlyList<EventSummaryDto>> GetPendingEventsAsync(CancellationToken cancellationToken = default)
    {
        var events = await _eventRepository.GetPendingAsync(cancellationToken);
        return events.Select(MapSummary).ToList();
    }

    public async Task<EventApprovalResultDto> ApproveEventAsync(
        Guid eventId,
        Guid adminUserId,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        if (ev.Status == EventStatus.Approved)
        {
            throw new ConflictException("Sự kiện này đã được duyệt trước đó.", "ALREADY_APPROVED");
        }

        if (ev.Status == EventStatus.Cancelled || ev.Status == EventStatus.Completed)
        {
            throw new ConflictException("Không thể duyệt sự kiện đã hủy hoặc đã kết thúc.", "INVALID_EVENT_STATUS");
        }

        // Check location + overlapping time conflicts against other Approved events
        var conflicts = await _eventRepository.FindApprovedConflictsAsync(
            ev.Id,
            ev.LocationName,
            ev.StartTime,
            ev.EndTime,
            cancellationToken);

        var warnings = conflicts
            .Select(c => $"Cảnh báo trùng địa điểm \"{c.LocationName}\" và khung giờ ({c.StartTime:dd/MM HH:mm} - {c.EndTime:HH:mm}) với sự kiện \"{c.Title}\".")
            .ToList();

        ev.Status = EventStatus.Approved;
        ev.RejectionReason = null;
        _eventRepository.Update(ev);

        await _notificationRepository.AddAsync(new Notification
        {
            UserId = ev.CreatedByUserId,
            Title = "Sự kiện của bạn đã được phê duyệt",
            Content = warnings.Count > 0
                ? $"Sự kiện \"{ev.Title}\" đã được duyệt và mở đăng ký. Lưu ý: {string.Join(" ", warnings)}"
                : $"Sự kiện \"{ev.Title}\" đã được duyệt và hiển thị trên cổng đăng ký sinh viên.",
            Type = NotificationType.EventStatusChanged,
            ReferenceUrl = $"/events/{ev.Id}"
        }, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        return new EventApprovalResultDto(MapDetail(loaded, null), warnings);
    }

    public async Task<EventDetailDto> RejectEventAsync(
        Guid eventId,
        Guid adminUserId,
        RejectEventRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_rejectValidator, request, cancellationToken);

        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        if (ev.Status == EventStatus.Completed || ev.Status == EventStatus.Cancelled)
        {
            throw new ConflictException("Không thể từ chối sự kiện đã hoàn thành hoặc đã hủy.", "INVALID_EVENT_STATUS");
        }

        ev.Status = EventStatus.Rejected;
        ev.RejectionReason = request.Reason.Trim();
        _eventRepository.Update(ev);

        await _notificationRepository.AddAsync(new Notification
        {
            UserId = ev.CreatedByUserId,
            Title = "Sự kiện chưa được phê duyệt",
            Content = $"Sự kiện \"{ev.Title}\" bị từ chối với lý do: {ev.RejectionReason}",
            Type = NotificationType.EventStatusChanged,
            ReferenceUrl = "/admin/my-events"
        }, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        return MapDetail(loaded, null);
    }

    private static EventSummaryDto MapSummary(Event e) => new(
        e.Id,
        e.Title,
        e.PosterUrl,
        e.StartTime,
        e.EndTime,
        e.RegistrationDeadline,
        e.LocationName,
        e.MaxCapacity,
        e.RegisteredCount,
        Math.Max(0, e.MaxCapacity - e.RegisteredCount),
        e.DrlPoints,
        e.Status,
        e.RequireCheckOut,
        e.RejectionReason,
        e.OrganizationId,
        e.Organization?.Name ?? string.Empty,
        e.DrlCategoryId,
        e.DrlCategory?.Name ?? string.Empty);

    private static EventDetailDto MapDetail(Event e, Registration? myReg) => new(
        e.Id,
        e.Title,
        e.Description,
        e.PosterUrl,
        e.StartTime,
        e.EndTime,
        e.RegistrationDeadline,
        e.LocationName,
        e.Latitude,
        e.Longitude,
        e.CheckInRadiusMeters,
        e.MaxCapacity,
        e.RegisteredCount,
        Math.Max(0, e.MaxCapacity - e.RegisteredCount),
        e.DrlPoints,
        e.Status,
        e.RequireCheckOut,
        e.RejectionReason,
        e.OrganizationId,
        e.Organization?.Name ?? string.Empty,
        e.DrlCategoryId,
        e.DrlCategory?.Name ?? string.Empty,
        e.CreatedByUserId,
        myReg?.Id,
        myReg?.Status,
        myReg?.TicketCode);
}
