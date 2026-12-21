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
    private static readonly EventStatus[] PublicEventStatuses = { EventStatus.Approved, EventStatus.Completed };

    private readonly IEventRepository _eventRepository;
    private readonly IEventApprovalLogRepository _approvalLogRepository;
    private readonly IEventScannerAssignmentRepository _scannerAssignmentRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IUserRepository _userRepository;
    private readonly IFacultyRepository _facultyRepository;
    private readonly IDrlCategoryRepository _drlCategoryRepository;
    private readonly ISemesterRepository _semesterRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IWaitlistPromotionService _waitlistPromotionService;
    private readonly IEmailService _emailService;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<CreateEventRequest> _createValidator;
    private readonly IValidator<UpdateEventRequest> _updateValidator;
    private readonly IValidator<RejectEventRequest> _rejectValidator;
    private readonly IValidator<CancelEventRequest> _cancelValidator;
    private readonly IValidator<AssignEventManagerRequest> _assignManagerValidator;
    private readonly IValidator<AssignEventScannersRequest> _assignScannersValidator;
    private readonly IFacultyFollowerRepository? _followerRepository;
    private readonly IRealtimeNotifier _realtimeNotifier;
    private readonly IEventPermissionService? _permissionService;
    private readonly IEventVipGuestRepository? _vipGuestRepository;

    public EventService(
        IEventRepository eventRepository,
        IEventApprovalLogRepository approvalLogRepository,
        IEventScannerAssignmentRepository scannerAssignmentRepository,
        IRegistrationRepository registrationRepository,
        IUserRepository userRepository,
        IFacultyRepository facultyRepository,
        IDrlCategoryRepository drlCategoryRepository,
        ISemesterRepository semesterRepository,
        INotificationRepository notificationRepository,
        IWaitlistPromotionService waitlistPromotionService,
        IEmailService emailService,
        IUnitOfWork unitOfWork,
        IDateTimeProvider clock,
        IValidator<CreateEventRequest> createValidator,
        IValidator<UpdateEventRequest> updateValidator,
        IValidator<RejectEventRequest> rejectValidator,
        IValidator<CancelEventRequest> cancelValidator,
        IValidator<AssignEventManagerRequest> assignManagerValidator,
        IValidator<AssignEventScannersRequest> assignScannersValidator,
        IFacultyFollowerRepository? followerRepository = null,
        IRealtimeNotifier? realtimeNotifier = null,
        IEventPermissionService? permissionService = null,
        IEventVipGuestRepository? vipGuestRepository = null)
    {
        _eventRepository = eventRepository;
        _approvalLogRepository = approvalLogRepository;
        _scannerAssignmentRepository = scannerAssignmentRepository;
        _registrationRepository = registrationRepository;
        _userRepository = userRepository;
        _facultyRepository = facultyRepository;
        _drlCategoryRepository = drlCategoryRepository;
        _semesterRepository = semesterRepository;
        _notificationRepository = notificationRepository;
        _waitlistPromotionService = waitlistPromotionService;
        _emailService = emailService;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _rejectValidator = rejectValidator;
        _cancelValidator = cancelValidator;
        _assignManagerValidator = assignManagerValidator;
        _assignScannersValidator = assignScannersValidator;
        _followerRepository = followerRepository;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
        _permissionService = permissionService;
        _vipGuestRepository = vipGuestRepository;
    }

    public async Task<PagedResult<EventSummaryDto>> GetEventsAsync(
        EventFilterRequest filter,
        Guid? currentUserId = null,
        UserRole? currentUserRole = null,
        CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 50);

        var isPublicCaller = currentUserRole is null or UserRole.Student or UserRole.TicketScanner;
        IReadOnlyCollection<EventStatus>? allowedStatuses;
        Guid? restrictManagerId = null;

        if (isPublicCaller)
        {
            if (filter.Status.HasValue && filter.Status.Value is not (EventStatus.Approved or EventStatus.Completed))
            {
                return new PagedResult<EventSummaryDto>
                {
                    Items = Array.Empty<EventSummaryDto>(),
                    TotalCount = 0,
                    PageNumber = page,
                    PageSize = pageSize
                };
            }

            allowedStatuses = filter.Status.HasValue
                ? new[] { filter.Status.Value }
                : PublicEventStatuses;
        }
        else if (currentUserRole == UserRole.EventManager)
        {
            allowedStatuses = filter.Status.HasValue
                ? new[] { filter.Status.Value }
                : PublicEventStatuses;
            restrictManagerId = currentUserId;
        }
        else
        {
            allowedStatuses = filter.Status.HasValue
                ? new[] { filter.Status.Value }
                : null;
        }

        var (items, totalCount) = await _eventRepository.GetPagedAsync(
            filter.Search,
            allowedStatuses,
            filter.DrlCategoryId,
            filter.FacultyId,
            filter.FromDate,
            filter.ToDate,
            page,
            pageSize,
            restrictManagerId,
            cancellationToken);

        var vipCounts = await GetVipOccupiedMapAsync(items.Select(e => e.Id).ToList(), cancellationToken);

        return new PagedResult<EventSummaryDto>
        {
            Items = items.Select(e =>
            {
                var hideInternal = isPublicCaller ||
                    (currentUserRole == UserRole.EventManager && e.ManagerUserId != currentUserId);
                return MapSummary(e, hideInternal, vipCounts.GetValueOrDefault(e.Id, 0));
            }).ToList(),
            TotalCount = totalCount,
            PageNumber = page,
            PageSize = pageSize
        };
    }

    public async Task<EventDetailDto> GetEventByIdAsync(
        Guid id,
        Guid? currentUserId = null,
        UserRole? currentUserRole = null,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdWithDetailsAsync(id, cancellationToken)
            ?? throw new NotFoundException($"Không tìm thấy sự kiện với mã '{id}'.", "EVENT_NOT_FOUND");

        var isPublicStatus = ev.Status is EventStatus.Approved or EventStatus.Completed;
        var myEffectivePerms = await GetEffectivePermissionsOrDefaultAsync(ev, currentUserId, currentUserRole, cancellationToken);
        var hasScopedAccess = myEffectivePerms != EventPermission.None ||
                              (currentUserRole == UserRole.Admin) ||
                              (currentUserRole == UserRole.EventManager && currentUserId.HasValue && ev.ManagerUserId == currentUserId.Value);

        if (!isPublicStatus && !hasScopedAccess)
        {
            throw new NotFoundException($"Không tìm thấy sự kiện với mã '{id}'.", "EVENT_NOT_FOUND");
        }

        var hideInternalFields = !hasScopedAccess;

        Registration? myReg = null;
        if (currentUserId.HasValue && currentUserRole == UserRole.Student)
        {
            myReg = await _registrationRepository.GetActiveByEventAndStudentAsync(id, currentUserId.Value, cancellationToken);
        }

        IReadOnlyList<EventApprovalLogDto>? approvalLogs = null;
        IReadOnlyList<string>? scheduleConflictWarnings = null;
        if (!hideInternalFields)
        {
            var rawLogs = await _approvalLogRepository.GetByEventIdAsync(id, cancellationToken);
            approvalLogs = rawLogs
                .Select(l => new EventApprovalLogDto(
                    l.Id,
                    l.ActorUserId,
                    l.ActorUser?.FullName ?? "Hệ thống",
                    l.Action,
                    l.Note,
                    l.CreatedAt))
                .ToList();

            if (ev.Status is EventStatus.Pending or EventStatus.Draft or EventStatus.Rejected)
            {
                var conflicts = await _eventRepository.FindApprovedConflictsAsync(
                    ev.Id,
                    ev.LocationName,
                    ev.StartTime,
                    ev.EndTime,
                    cancellationToken);

                scheduleConflictWarnings = conflicts
                    .Select(c => $"Cảnh báo trùng địa điểm \"{c.LocationName}\" và khung giờ ({c.StartTime:dd/MM HH:mm} - {c.EndTime:HH:mm}) với sự kiện \"{c.Title}\".")
                    .ToList();
            }
        }

        var vipOccupied = await GetVipOccupiedCountAsync(ev.Id, cancellationToken);
        var effectiveNames = currentUserId.HasValue ? EventPermissionCatalog.ToNames(myEffectivePerms) : null;
        return MapDetail(ev, myReg, hideInternalFields, approvalLogs, scheduleConflictWarnings, vipOccupied, effectiveNames);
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

        if (!creator.IsActive)
        {
            throw new ForbiddenException("Tài khoản đã bị vô hiệu hóa.", "ACCOUNT_INACTIVE");
        }

        if (creatorRole is not (UserRole.Admin or UserRole.EventManager))
        {
            throw new ForbiddenException("Chỉ Quản trị viên Nhà trường hoặc Chủ nhiệm Sự kiện mới được tạo sự kiện.", "FORBIDDEN_CREATE_EVENT");
        }

        Guid facultyId;
        if (request.FacultyId.HasValue && request.FacultyId.Value != Guid.Empty)
        {
            facultyId = request.FacultyId.Value;
        }
        else if (creator.FacultyId.HasValue)
        {
            facultyId = creator.FacultyId.Value;
        }
        else
        {
            var activeFaculties = await _facultyRepository.ListActiveOrderedAsync(cancellationToken);
            var firstFaculty = activeFaculties.FirstOrDefault()
                ?? throw new Domain.Exceptions.ValidationException("FacultyId", "Vui lòng chọn Khoa / Đơn vị tổ chức.");
            facultyId = firstFaculty.Id;
        }

        var faculty = await _facultyRepository.GetByIdAsync(facultyId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị tổ chức.", "FACULTY_NOT_FOUND");

        if (!faculty.IsActive)
        {
            throw new ConflictException(
                $"Khoa / Đơn vị \"{faculty.Name}\" hiện đang tạm ngưng hoạt động, không thể tạo sự kiện mới.",
                "FACULTY_INACTIVE");
        }

        // Resolve assigned EventManager (1 EventManager per Event)
        Guid managerUserId;
        if (creatorRole == UserRole.Admin && request.ManagerUserId.HasValue && request.ManagerUserId.Value != Guid.Empty)
        {
            var managerUser = await _userRepository.GetByIdAsync(request.ManagerUserId.Value, cancellationToken)
                ?? throw new NotFoundException("Không tìm thấy tài khoản Chủ nhiệm Sự kiện được phân công.", "MANAGER_NOT_FOUND");

            if (!managerUser.IsActive || managerUser.Role is not (UserRole.EventManager or UserRole.Admin))
            {
                throw new Domain.Exceptions.ValidationException(
                    "ManagerUserId",
                    "Người được phân công quản lý sự kiện phải là tài khoản đang hoạt động thuộc vai trò Chủ nhiệm Sự kiện hoặc Quản trị viên.");
            }

            managerUserId = managerUser.Id;
        }
        else
        {
            managerUserId = creatorUserId;
        }

        var drlCategory = await _drlCategoryRepository.GetByIdAsync(request.DrlCategoryId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tiêu chí điểm rèn luyện.", "DRL_CATEGORY_NOT_FOUND");

        if (request.DrlPoints > drlCategory.MaxPoints)
        {
            throw new Domain.Exceptions.ValidationException(
                "DrlPoints",
                $"Điểm rèn luyện sự kiện ({request.DrlPoints}) không được vượt quá trần tối đa của tiêu chí {drlCategory.Code} ({drlCategory.MaxPoints} điểm).");
        }

        var startTimeUtc = request.StartTime.ToUniversalTime();
        var semester = await ResolveSemesterAsync(request.SemesterId, startTimeUtc, cancellationToken);
        if (semester is not null && semester.IsLocked)
        {
            throw new ConflictException(
                $"Học kỳ \"{semester.Name}\" đã chốt sổ điểm rèn luyện, không thể tạo sự kiện mới trong học kỳ này.",
                "SEMESTER_LOCKED");
        }

        // Validate optional initial TicketScanner assignments
        var scannerIds = (request.ScannerUserIds ?? Array.Empty<Guid>())
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();

        if (scannerIds.Count > 0)
        {
            await ValidateScannerUsersAsync(scannerIds, cancellationToken);
        }

        var now = _clock.UtcNow;
        var initialStatus = request.SaveAsDraft
            ? EventStatus.Draft
            : (creatorRole == UserRole.Admin ? EventStatus.Approved : EventStatus.Pending);

        var ev = new Event
        {
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            PosterUrl = string.IsNullOrWhiteSpace(request.PosterUrl) ? null : request.PosterUrl.Trim(),
            StartTime = startTimeUtc,
            EndTime = request.EndTime.ToUniversalTime(),
            RegistrationDeadline = request.RegistrationDeadline.ToUniversalTime(),
            LocationName = request.LocationName.Trim(),
            Latitude = request.Latitude,
            Longitude = request.Longitude,
            CheckInRadiusMeters = request.CheckInRadiusMeters,
            MaxCapacity = request.MaxCapacity,
            RegisteredCount = 0,
            VipCapacity = request.VipCapacity,
            ManagerPermissions = EventPermission.AllManagerDefault,
            DrlPoints = request.DrlPoints,
            Status = initialStatus,
            RequireCheckOut = request.RequireCheckOut,
            HmacSecretKey = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
            FacultyId = facultyId,
            DrlCategoryId = request.DrlCategoryId,
            SemesterId = semester?.Id,
            CreatedByUserId = creatorUserId,
            ManagerUserId = managerUserId,
            CreatedAt = now
        };

        await _eventRepository.AddAsync(ev, cancellationToken);

        var approvalAction = initialStatus switch
        {
            EventStatus.Draft => EventApprovalAction.CreatedDraft,
            EventStatus.Approved => EventApprovalAction.Approved,
            _ => EventApprovalAction.Submitted
        };
        var approvalNote = initialStatus switch
        {
            EventStatus.Draft => "Tạo bản nháp sự kiện.",
            EventStatus.Approved => "Quản trị viên Phòng CTSV khởi tạo và mở sự kiện cấp Trường.",
            _ => "Chủ nhiệm Sự kiện tạo đề xuất kế hoạch và gửi chờ Phòng CTSV phê duyệt."
        };

        await _approvalLogRepository.AddAsync(new EventApprovalLog
        {
            EventId = ev.Id,
            ActorUserId = creatorUserId,
            Action = approvalAction,
            Note = approvalNote,
            CreatedAt = now
        }, cancellationToken);

        var notificationsToPush = new List<Notification>();

        if (managerUserId != creatorUserId)
        {
            var managerNotif = new Notification
            {
                UserId = managerUserId,
                Title = "Bạn được phân công làm Chủ nhiệm Sự kiện",
                Content = $"Phòng CTSV đã phân công bạn làm Chủ nhiệm phụ trách sự kiện \"{ev.Title}\" ({faculty.Name}).",
                Type = NotificationType.EventStatusChanged,
                ReferenceUrl = "/manager/events",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(managerNotif, cancellationToken);
            notificationsToPush.Add(managerNotif);
        }

        foreach (var scannerId in scannerIds)
        {
            await _scannerAssignmentRepository.AddAsync(new EventScannerAssignment
            {
                EventId = ev.Id,
                ScannerUserId = scannerId,
                AssignedByUserId = creatorUserId,
                CreatedAt = now
            }, cancellationToken);

            var scannerNotif = new Notification
            {
                UserId = scannerId,
                Title = "Phân công soát vé sự kiện mới",
                Content = $"Bạn được phân công làm Người Soát Vé tại cổng sự kiện \"{ev.Title}\" ({ev.LocationName}).",
                Type = NotificationType.System,
                ReferenceUrl = "/scanner",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(scannerNotif, cancellationToken);
            notificationsToPush.Add(scannerNotif);
        }

        if (initialStatus == EventStatus.Approved && _followerRepository is not null)
        {
            await QueueFacultyFollowerNotificationsAsync(ev, faculty.Name, creatorUserId, now, notificationsToPush, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await PushRealtimeNotificationsAsync(notificationsToPush, cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        var perms = await GetEffectivePermissionsOrDefaultAsync(loaded, creatorUserId, creatorRole, cancellationToken);
        return MapDetail(loaded, null, hideInternalFields: false, vipOccupiedCount: 0, myEffectivePermissions: EventPermissionCatalog.ToNames(perms));
    }

    public async Task<EventDetailDto> UpdateEventAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        UpdateEventRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, cancellationToken);

        var (updatedEvent, promoted, notificationsToPush) = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            var ev = await _eventRepository.GetByIdForUpdateAsync(eventId, ct)
                ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

            await EnsureEventPermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.EditEvent,
                "Bạn không có quyền chỉnh sửa sự kiện này.",
                "FORBIDDEN_EVENT",
                ct);

            if (ev.Status is EventStatus.Completed or EventStatus.Cancelled)
            {
                throw new ConflictException(
                    "Không thể chỉnh sửa sự kiện đã hoàn thành hoặc đã hủy.",
                    "INVALID_EVENT_STATUS");
            }

            if (request.MaxCapacity < ev.RegisteredCount)
            {
                throw new ConflictException(
                    $"Sức chứa mới ({request.MaxCapacity}) không thể nhỏ hơn số sinh viên đã đăng ký ({ev.RegisteredCount}).",
                    "CAPACITY_BELOW_REGISTERED");
            }

            var currentExternalVip = _vipGuestRepository is not null
                ? await _vipGuestRepository.CountActiveByEventIdAsync(ev.Id, ct)
                : 0;
            var currentStudentVip = await _registrationRepository.CountActiveVipByEventIdAsync(ev.Id, ct);
            var currentOccupiedVip = currentExternalVip + currentStudentVip;
            if ((request.VipCapacity > 0 && request.VipCapacity < currentOccupiedVip) ||
                (request.VipCapacity == 0 && currentExternalVip > 0))
            {
                throw new ConflictException(
                    $"Quỹ ghế Khách VIP mới ({request.VipCapacity}) không thể nhỏ hơn số ghế VIP đang được sử dụng ({currentOccupiedVip}).",
                    "VIP_CAPACITY_BELOW_OCCUPIED");
            }

            var drlCategory = await _drlCategoryRepository.GetByIdAsync(request.DrlCategoryId, ct)
                ?? throw new NotFoundException("Không tìm thấy tiêu chí điểm rèn luyện.", "DRL_CATEGORY_NOT_FOUND");

            if (request.DrlPoints > drlCategory.MaxPoints)
            {
                throw new Domain.Exceptions.ValidationException(
                    "DrlPoints",
                    $"Điểm rèn luyện sự kiện ({request.DrlPoints}) không được vượt quá trần tối đa của tiêu chí {drlCategory.Code} ({drlCategory.MaxPoints} điểm).");
            }

            var now = _clock.UtcNow;
            var pushedNotifs = new List<Notification>();

            if (actorRole == UserRole.Admin && request.FacultyId.HasValue && request.FacultyId.Value != Guid.Empty && request.FacultyId.Value != ev.FacultyId)
            {
                var newFaculty = await _facultyRepository.GetByIdAsync(request.FacultyId.Value, ct)
                    ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị tổ chức.", "FACULTY_NOT_FOUND");
                if (!newFaculty.IsActive)
                {
                    throw new ConflictException($"Khoa / Đơn vị \"{newFaculty.Name}\" hiện đang tạm ngưng hoạt động.", "FACULTY_INACTIVE");
                }
                ev.FacultyId = newFaculty.Id;
            }

            if (actorRole == UserRole.Admin && request.ManagerUserId.HasValue && request.ManagerUserId.Value != Guid.Empty && request.ManagerUserId.Value != ev.ManagerUserId)
            {
                var newManager = await _userRepository.GetByIdAsync(request.ManagerUserId.Value, ct)
                    ?? throw new NotFoundException("Không tìm thấy tài khoản Chủ nhiệm Sự kiện.", "MANAGER_NOT_FOUND");
                if (!newManager.IsActive || newManager.Role is not (UserRole.EventManager or UserRole.Admin))
                {
                    throw new Domain.Exceptions.ValidationException(
                        "ManagerUserId",
                        "Người được phân công quản lý sự kiện phải là tài khoản đang hoạt động thuộc vai trò Chủ nhiệm Sự kiện hoặc Quản trị viên.");
                }

                ev.ManagerUserId = newManager.Id;
                if (newManager.Id != actorUserId)
                {
                    var reassignNotif = new Notification
                    {
                        UserId = newManager.Id,
                        Title = "Bạn được phân công làm Chủ nhiệm Sự kiện",
                        Content = $"Phòng CTSV vừa chuyển giao quyền Chủ nhiệm sự kiện \"{request.Title.Trim()}\" cho bạn.",
                        Type = NotificationType.EventStatusChanged,
                        ReferenceUrl = "/manager/events",
                        CreatedAt = now
                    };
                    await _notificationRepository.AddAsync(reassignNotif, ct);
                    pushedNotifs.Add(reassignNotif);
                }
            }

            if (request.ScannerUserIds is not null)
            {
                var newScannerIds = request.ScannerUserIds
                    .Where(id => id != Guid.Empty)
                    .Distinct()
                    .ToList();
                await ValidateScannerUsersAsync(newScannerIds, ct);
                var scannerNotifs = await SyncScannerAssignmentsInternalAsync(ev, newScannerIds, actorUserId, now, ct);
                pushedNotifs.AddRange(scannerNotifs);
            }

            var wasApproved = ev.Status == EventStatus.Approved;
            var wasRejected = ev.Status == EventStatus.Rejected;
            var oldMaxCapacity = ev.MaxCapacity;

            var newStartTime = request.StartTime.ToUniversalTime();
            var newEndTime = request.EndTime.ToUniversalTime();
            var newLocationName = request.LocationName.Trim();

            var targetSemester = await ResolveSemesterAsync(
                request.SemesterId ?? ev.SemesterId,
                newStartTime,
                ct);

            var currentSemester = ev.SemesterId.HasValue
                ? (targetSemester is not null && targetSemester.Id == ev.SemesterId.Value
                    ? targetSemester
                    : await _semesterRepository.GetByIdAsync(ev.SemesterId.Value, ct))
                : null;

            var drlOrSemesterChanged =
                ev.DrlPoints != request.DrlPoints ||
                ev.DrlCategoryId != request.DrlCategoryId ||
                ev.SemesterId != targetSemester?.Id;

            if ((currentSemester?.IsLocked == true || targetSemester?.IsLocked == true) && drlOrSemesterChanged)
            {
                throw new ConflictException(
                    "Học kỳ đã chốt sổ điểm rèn luyện, không thể thay đổi điểm ĐRL, tiêu chí hoặc học kỳ của sự kiện.",
                    "SEMESTER_LOCKED");
            }

            var startTimeChanged = ev.StartTime != newStartTime;
            var criticalFieldsChanged =
                ev.DrlPoints != request.DrlPoints ||
                ev.DrlCategoryId != request.DrlCategoryId ||
                startTimeChanged ||
                ev.EndTime != newEndTime ||
                !string.Equals(ev.LocationName, newLocationName, StringComparison.Ordinal) ||
                ev.RequireCheckOut != request.RequireCheckOut;

            ev.Title = request.Title.Trim();
            ev.Description = request.Description.Trim();
            ev.PosterUrl = string.IsNullOrWhiteSpace(request.PosterUrl) ? ev.PosterUrl : request.PosterUrl.Trim();
            ev.StartTime = newStartTime;
            ev.EndTime = newEndTime;
            ev.RegistrationDeadline = request.RegistrationDeadline.ToUniversalTime();
            ev.LocationName = newLocationName;
            ev.Latitude = request.Latitude;
            ev.Longitude = request.Longitude;
            ev.CheckInRadiusMeters = request.CheckInRadiusMeters;
            ev.MaxCapacity = request.MaxCapacity;
            ev.VipCapacity = request.VipCapacity;
            ev.DrlPoints = request.DrlPoints;
            ev.RequireCheckOut = request.RequireCheckOut;
            ev.DrlCategoryId = request.DrlCategoryId;
            ev.SemesterId = targetSemester?.Id;
            ev.UpdatedAt = now;

            if (wasApproved && actorRole == UserRole.EventManager && criticalFieldsChanged)
            {
                ev.Status = EventStatus.Pending;
                ev.RejectionReason = null;

                await _approvalLogRepository.AddAsync(new EventApprovalLog
                {
                    EventId = ev.Id,
                    ActorUserId = actorUserId,
                    Action = EventApprovalAction.Resubmitted,
                    Note = "Chủ nhiệm chỉnh sửa thông tin trọng yếu của sự kiện đã duyệt, chuyển về chờ Phòng CTSV duyệt lại.",
                    CreatedAt = now
                }, ct);
            }
            else if (wasRejected)
            {
                ev.Status = EventStatus.Pending;
                ev.RejectionReason = null;

                await _approvalLogRepository.AddAsync(new EventApprovalLog
                {
                    EventId = ev.Id,
                    ActorUserId = actorUserId,
                    Action = EventApprovalAction.Resubmitted,
                    Note = "Cập nhật thông tin và gửi duyệt lại sự kiện sau khi bị từ chối.",
                    CreatedAt = now
                }, ct);
            }

            if (wasApproved && startTimeChanged)
            {
                ev.Reminder24hSent = false;
                ev.Reminder1hSent = false;

                var confirmedRegs = await _registrationRepository.GetConfirmedByEventIdAsync(ev.Id, ct);
                var startLocal = ev.StartTime.ToOffset(TimeSpan.FromHours(7)).ToString("HH:mm dd/MM/yyyy");
                foreach (var reg in confirmedRegs)
                {
                    var scheduleNotif = new Notification
                    {
                        UserId = reg.StudentId,
                        Title = $"Cập nhật lịch sự kiện: {ev.Title}",
                        Content = $"Thời gian diễn ra sự kiện \"{ev.Title}\" đã được cập nhật thành {startLocal} (GMT+7) tại {ev.LocationName}.",
                        Type = NotificationType.EventStatusChanged,
                        ReferenceUrl = $"/events/{ev.Id}",
                        CreatedAt = now
                    };
                    await _notificationRepository.AddAsync(scheduleNotif, ct);
                    pushedNotifs.Add(scheduleNotif);
                }
            }

            _eventRepository.Update(ev);

            IReadOnlyList<PromotedRegistrationInfo> promotedList = Array.Empty<PromotedRegistrationInfo>();
            if (ev.Status == EventStatus.Approved && ev.MaxCapacity > oldMaxCapacity)
            {
                promotedList = await _waitlistPromotionService.PromoteEligibleAsync(ev, ct);
            }

            await _unitOfWork.SaveChangesAsync(ct);
            return (ev, promotedList, pushedNotifs);
        }, cancellationToken);

        await PushRealtimeNotificationsAsync(notificationsToPush, cancellationToken);

        if (promoted.Count > 0)
        {
            await _waitlistPromotionService.SendPromotionEmailsAsync(updatedEvent, promoted, cancellationToken);
        }

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(updatedEvent.Id, cancellationToken) ?? updatedEvent;
        var vipOccupied = await GetVipOccupiedCountAsync(loaded.Id, cancellationToken);
        var myPerms = await GetEffectivePermissionsOrDefaultAsync(loaded, actorUserId, actorRole, cancellationToken);
        return MapDetail(loaded, null, hideInternalFields: false, vipOccupiedCount: vipOccupied, myEffectivePermissions: EventPermissionCatalog.ToNames(myPerms));
    }

    public async Task<EventDetailDto> SubmitEventAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsureEventPermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.EditEvent,
            "Bạn không có quyền gửi duyệt sự kiện này.",
            "FORBIDDEN_EVENT",
            cancellationToken);

        if (ev.Status is not (EventStatus.Draft or EventStatus.Rejected))
        {
            throw new ConflictException(
                "Chỉ có thể gửi duyệt sự kiện đang ở trạng thái Nháp (Draft) hoặc Bị từ chối (Rejected).",
                "INVALID_EVENT_STATUS");
        }

        if (ev.SemesterId.HasValue)
        {
            var semester = await _semesterRepository.GetByIdAsync(ev.SemesterId.Value, cancellationToken);
            if (semester?.IsLocked == true)
            {
                throw new ConflictException(
                    $"Học kỳ \"{semester.Name}\" đã chốt sổ điểm rèn luyện, không thể gửi duyệt sự kiện trong học kỳ này.",
                    "SEMESTER_LOCKED");
            }
        }

        var now = _clock.UtcNow;
        var action = ev.Status == EventStatus.Rejected
            ? EventApprovalAction.Resubmitted
            : EventApprovalAction.Submitted;

        ev.Status = EventStatus.Pending;
        ev.RejectionReason = null;
        ev.UpdatedAt = now;
        _eventRepository.Update(ev);

        await _approvalLogRepository.AddAsync(new EventApprovalLog
        {
            EventId = ev.Id,
            ActorUserId = actorUserId,
            Action = action,
            Note = action == EventApprovalAction.Resubmitted
                ? "Gửi duyệt lại sự kiện sau khi bị từ chối."
                : "Gửi bản nháp sự kiện để Phòng CTSV phê duyệt.",
            CreatedAt = now
        }, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        var vipOccupied = await GetVipOccupiedCountAsync(loaded.Id, cancellationToken);
        var perms = await GetEffectivePermissionsOrDefaultAsync(loaded, actorUserId, actorRole, cancellationToken);
        return MapDetail(loaded, null, hideInternalFields: false, vipOccupiedCount: vipOccupied, myEffectivePermissions: EventPermissionCatalog.ToNames(perms));
    }

    public async Task<EventDetailDto> CancelEventAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancelEventRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_cancelValidator, request, cancellationToken);

        var reason = request.Reason.Trim();

        var (cancelledEvent, affectedStudents, cancelledNotifs) = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            var ev = await _eventRepository.GetByIdForUpdateAsync(eventId, ct)
                ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

            await EnsureEventPermissionAsync(
                ev,
                actorUserId,
                actorRole,
                EventPermission.EditEvent,
                "Bạn không có quyền hủy sự kiện này.",
                "FORBIDDEN_EVENT",
                ct);

            if (ev.Status is EventStatus.Completed or EventStatus.Cancelled)
            {
                throw new ConflictException(
                    "Không thể hủy sự kiện đã hoàn thành hoặc đã bị hủy trước đó.",
                    "INVALID_EVENT_STATUS");
            }

            var now = _clock.UtcNow;
            ev.Status = EventStatus.Cancelled;
            ev.RegisteredCount = 0;
            ev.UpdatedAt = now;
            _eventRepository.Update(ev);

            await _approvalLogRepository.AddAsync(new EventApprovalLog
            {
                EventId = ev.Id,
                ActorUserId = actorUserId,
                Action = EventApprovalAction.Cancelled,
                Note = reason,
                CreatedAt = now
            }, ct);

            var activeRegs = await _registrationRepository.GetConfirmedOrWaitlistedWithStudentsAsync(ev.Id, ct);
            var recipients = new List<(string Email, string FullName)>();
            var pushedNotifications = new List<Notification>();

            foreach (var reg in activeRegs)
            {
                reg.Status = RegistrationStatus.Cancelled;
                reg.CancelledAt = now;
                reg.UpdatedAt = now;
                _registrationRepository.Update(reg);

                var cancelNotif = new Notification
                {
                    UserId = reg.StudentId,
                    Title = $"Sự kiện đã bị hủy: {ev.Title}",
                    Content = $"Sự kiện \"{ev.Title}\" đã bị hủy bởi Ban tổ chức Nhà trường. Lý do: {reason}. Điểm uy tín của bạn không bị ảnh hưởng.",
                    Type = NotificationType.EventStatusChanged,
                    ReferenceUrl = "/student/registrations",
                    CreatedAt = now
                };
                await _notificationRepository.AddAsync(cancelNotif, ct);
                pushedNotifications.Add(cancelNotif);

                if (!string.IsNullOrWhiteSpace(reg.Student?.Email))
                {
                    recipients.Add((reg.Student.Email, reg.Student.FullName));
                }
            }

            await _unitOfWork.SaveChangesAsync(ct);
            return (ev, recipients, pushedNotifications);
        }, cancellationToken);

        await PushRealtimeNotificationsAsync(cancelledNotifs, cancellationToken);

        foreach (var (email, fullName) in affectedStudents)
        {
            var subject = $"[DNU UniEvent] Thông báo hủy sự kiện: {cancelledEvent.Title}";
            var htmlBody =
                $"<p>Xin chào <strong>{fullName}</strong>,</p>" +
                $"<p>Ban tổ chức Trường Đại học Đại Nam xin thông báo sự kiện <strong>{cancelledEvent.Title}</strong> đã bị hủy.</p>" +
                $"<p><strong>Lý do hủy:</strong> {reason}</p>" +
                $"<p>Lượt đăng ký của bạn đã được tự động hủy và <strong>không bị trừ điểm uy tín</strong>.</p>";

            await _emailService.SendAsync(email, subject, htmlBody, cancellationToken);
        }

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(cancelledEvent.Id, cancellationToken) ?? cancelledEvent;
        return MapDetail(loaded, null, hideInternalFields: false);
    }

    public async Task<IReadOnlyList<EventSummaryDto>> GetMyEventsAsync(
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var isAdmin = actorRole == UserRole.Admin;
        var events = await _eventRepository.GetManagedEventsAsync(
            actorUserId,
            includeAllForAdmin: isAdmin,
            cancellationToken);

        var vipCounts = await GetVipOccupiedMapAsync(events.Select(e => e.Id).ToList(), cancellationToken);

        return events.Select(e =>
        {
            var effective = ComputeInlineEffectivePermissions(e, actorUserId, actorRole);
            return MapSummary(
                e,
                hideInternalFields: false,
                vipOccupiedCount: vipCounts.GetValueOrDefault(e.Id, 0),
                myEffectivePermissions: EventPermissionCatalog.ToNames(effective));
        }).ToList();
    }

    public async Task<IReadOnlyList<EventSummaryDto>> GetScannerAssignedEventsAsync(
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        IReadOnlyList<Event> events;
        if (actorRole == UserRole.Admin)
        {
            events = await _eventRepository.GetManagedEventsAsync(actorUserId, includeAllForAdmin: true, cancellationToken);
        }
        else
        {
            var assigned = await _eventRepository.GetAssignedForScannerAsync(actorUserId, cancellationToken);
            var managed = await _eventRepository.GetManagedEventsAsync(actorUserId, includeAllForAdmin: false, cancellationToken);
            var combined = new Dictionary<Guid, Event>();
            foreach (var ev in assigned)
            {
                combined[ev.Id] = ev;
            }
            foreach (var ev in managed)
            {
                var perms = ComputeInlineEffectivePermissions(ev, actorUserId, actorRole);
                if ((perms & EventPermission.OperateScanner) == EventPermission.OperateScanner)
                {
                    combined[ev.Id] = ev;
                }
            }
            events = combined.Values.OrderBy(e => e.StartTime).ToList();
        }

        var visible = events
            .Where(e => e.Status is EventStatus.Approved or EventStatus.Completed)
            .ToList();
        var vipCounts = await GetVipOccupiedMapAsync(visible.Select(e => e.Id).ToList(), cancellationToken);

        return visible
            .Select(e => MapSummary(e, hideInternalFields: true, vipOccupiedCount: vipCounts.GetValueOrDefault(e.Id, 0)))
            .ToList();
    }

    public async Task<IReadOnlyList<EventSummaryDto>> GetPendingEventsAsync(CancellationToken cancellationToken = default)
    {
        var events = await _eventRepository.GetPendingAsync(cancellationToken);
        return events.Select(e => MapSummary(e, hideInternalFields: false)).ToList();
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

        if (ev.SemesterId.HasValue)
        {
            var semester = await _semesterRepository.GetByIdAsync(ev.SemesterId.Value, cancellationToken);
            if (semester?.IsLocked == true)
            {
                throw new ConflictException(
                    $"Học kỳ \"{semester.Name}\" đã chốt sổ điểm rèn luyện, không thể phê duyệt sự kiện trong học kỳ này.",
                    "SEMESTER_LOCKED");
            }
        }

        var conflicts = await _eventRepository.FindApprovedConflictsAsync(
            ev.Id,
            ev.LocationName,
            ev.StartTime,
            ev.EndTime,
            cancellationToken);

        var warnings = conflicts
            .Select(c => $"Cảnh báo trùng địa điểm \"{c.LocationName}\" và khung giờ ({c.StartTime:dd/MM HH:mm} - {c.EndTime:HH:mm}) với sự kiện \"{c.Title}\".")
            .ToList();

        var now = _clock.UtcNow;
        ev.Status = EventStatus.Approved;
        ev.RejectionReason = null;
        ev.UpdatedAt = now;
        _eventRepository.Update(ev);

        await _approvalLogRepository.AddAsync(new EventApprovalLog
        {
            EventId = ev.Id,
            ActorUserId = adminUserId,
            Action = EventApprovalAction.Approved,
            Note = warnings.Count > 0 ? string.Join(" ", warnings) : "Phòng CTSV phê duyệt sự kiện.",
            CreatedAt = now
        }, cancellationToken);

        var notificationsToPush = new List<Notification>();
        var managerNotif = new Notification
        {
            UserId = ev.ManagerUserId,
            Title = "Sự kiện của bạn đã được phê duyệt",
            Content = warnings.Count > 0
                ? $"Sự kiện \"{ev.Title}\" đã được duyệt và mở đăng ký. Lưu ý: {string.Join(" ", warnings)}"
                : $"Sự kiện \"{ev.Title}\" đã được Phòng CTSV duyệt và hiển thị trên cổng sinh viên DNU.",
            Type = NotificationType.EventStatusChanged,
            ReferenceUrl = $"/events/{ev.Id}",
            CreatedAt = now
        };
        await _notificationRepository.AddAsync(managerNotif, cancellationToken);
        notificationsToPush.Add(managerNotif);

        if (_followerRepository is not null)
        {
            var faculty = await _facultyRepository.GetByIdAsync(ev.FacultyId, cancellationToken);
            var facultyName = faculty?.Name ?? "Khoa / Đơn vị";
            await QueueFacultyFollowerNotificationsAsync(ev, facultyName, ev.ManagerUserId, now, notificationsToPush, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await PushRealtimeNotificationsAsync(notificationsToPush, cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        return new EventApprovalResultDto(MapDetail(loaded, null, hideInternalFields: false), warnings);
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

        if (ev.Status is EventStatus.Completed or EventStatus.Cancelled or EventStatus.Approved)
        {
            throw new ConflictException(
                ev.Status == EventStatus.Approved
                    ? "Không thể từ chối sự kiện đã được phê duyệt. Vui lòng sử dụng chức năng Hủy sự kiện."
                    : "Không thể từ chối sự kiện đã hoàn thành hoặc đã hủy.",
                "INVALID_EVENT_STATUS");
        }

        var now = _clock.UtcNow;
        ev.Status = EventStatus.Rejected;
        ev.RejectionReason = request.Reason.Trim();
        ev.UpdatedAt = now;
        _eventRepository.Update(ev);

        await _approvalLogRepository.AddAsync(new EventApprovalLog
        {
            EventId = ev.Id,
            ActorUserId = adminUserId,
            Action = EventApprovalAction.Rejected,
            Note = ev.RejectionReason,
            CreatedAt = now
        }, cancellationToken);

        var rejectNotif = new Notification
        {
            UserId = ev.ManagerUserId,
            Title = "Sự kiện chưa được phê duyệt",
            Content = $"Sự kiện \"{ev.Title}\" bị từ chối với lý do: {ev.RejectionReason}",
            Type = NotificationType.EventStatusChanged,
            ReferenceUrl = "/manager/events",
            CreatedAt = now
        };
        await _notificationRepository.AddAsync(rejectNotif, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await PushRealtimeNotificationsAsync(new[] { rejectNotif }, cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        var vipOccupied = await GetVipOccupiedCountAsync(loaded.Id, cancellationToken);
        var perms = await GetEffectivePermissionsOrDefaultAsync(loaded, adminUserId, UserRole.Admin, cancellationToken);
        return MapDetail(loaded, null, hideInternalFields: false, vipOccupiedCount: vipOccupied, myEffectivePermissions: EventPermissionCatalog.ToNames(perms));
    }

    public async Task<EventDetailDto> AssignManagerAsync(
        Guid eventId,
        Guid adminUserId,
        AssignEventManagerRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_assignManagerValidator, request, cancellationToken);

        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        if (ev.Status is EventStatus.Completed or EventStatus.Cancelled)
        {
            throw new ConflictException("Không thể thay đổi Chủ nhiệm của sự kiện đã kết thúc hoặc đã hủy.", "INVALID_EVENT_STATUS");
        }

        var managerUser = await _userRepository.GetByIdAsync(request.ManagerUserId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tài khoản Chủ nhiệm Sự kiện.", "MANAGER_NOT_FOUND");

        if (!managerUser.IsActive || managerUser.Role is not (UserRole.EventManager or UserRole.Admin))
        {
            throw new Domain.Exceptions.ValidationException(
                "ManagerUserId",
                "Người được phân công phải là tài khoản đang hoạt động thuộc vai trò Chủ nhiệm Sự kiện hoặc Quản trị viên.");
        }

        var now = _clock.UtcNow;
        var changed = ev.ManagerUserId != managerUser.Id;
        ev.ManagerUserId = managerUser.Id;
        ev.UpdatedAt = now;
        _eventRepository.Update(ev);

        Notification? notif = null;
        if (changed && managerUser.Id != adminUserId)
        {
            notif = new Notification
            {
                UserId = managerUser.Id,
                Title = "Phân công Chủ nhiệm Sự kiện",
                Content = $"Phòng CTSV đã phân công bạn làm Chủ nhiệm phụ trách sự kiện \"{ev.Title}\".",
                Type = NotificationType.EventStatusChanged,
                ReferenceUrl = "/manager/events",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(notif, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        if (notif is not null)
        {
            await PushRealtimeNotificationsAsync(new[] { notif }, cancellationToken);
        }

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        var vipOccupied = await GetVipOccupiedCountAsync(loaded.Id, cancellationToken);
        var perms = await GetEffectivePermissionsOrDefaultAsync(loaded, adminUserId, UserRole.Admin, cancellationToken);
        return MapDetail(loaded, null, hideInternalFields: false, vipOccupiedCount: vipOccupied, myEffectivePermissions: EventPermissionCatalog.ToNames(perms));
    }

    public async Task<EventDetailDto> AssignScannersAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        AssignEventScannersRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_assignScannersValidator, request, cancellationToken);

        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsureEventPermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.ManagePermissions,
            "Bạn không có quyền phân công Người Soát Vé cho sự kiện này.",
            "FORBIDDEN_EVENT",
            cancellationToken);

        if (ev.Status is EventStatus.Completed or EventStatus.Cancelled)
        {
            throw new ConflictException("Không thể phân công Người Soát Vé cho sự kiện đã kết thúc hoặc đã hủy.", "INVALID_EVENT_STATUS");
        }

        var targetIds = request.ScannerUserIds
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();

        await ValidateScannerUsersAsync(targetIds, cancellationToken);

        var now = _clock.UtcNow;
        var pushedNotifs = await SyncScannerAssignmentsInternalAsync(ev, targetIds, actorUserId, now, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await PushRealtimeNotificationsAsync(pushedNotifs, cancellationToken);

        var loaded = await _eventRepository.GetByIdWithDetailsAsync(ev.Id, cancellationToken) ?? ev;
        var vipOccupied = await GetVipOccupiedCountAsync(loaded.Id, cancellationToken);
        var perms = await GetEffectivePermissionsOrDefaultAsync(loaded, actorUserId, actorRole, cancellationToken);
        return MapDetail(loaded, null, hideInternalFields: false, vipOccupiedCount: vipOccupied, myEffectivePermissions: EventPermissionCatalog.ToNames(perms));
    }

    public async Task<IReadOnlyList<AssignableStaffDto>> GetAssignableManagersAsync(CancellationToken cancellationToken = default)
    {
        var managers = await _userRepository.GetActiveByRoleAsync(UserRole.EventManager, cancellationToken);
        var admins = await _userRepository.GetActiveByRoleAsync(UserRole.Admin, cancellationToken);

        return managers
            .Concat(admins)
            .OrderBy(u => u.Role)
            .ThenBy(u => u.FullName)
            .Select(u => new AssignableStaffDto(
                u.Id,
                u.FullName,
                u.Email,
                u.StudentCode,
                u.Role,
                u.FacultyId,
                u.Faculty?.Name))
            .ToList();
    }

    public async Task<IReadOnlyList<AssignableStaffDto>> GetAssignableScannersAsync(CancellationToken cancellationToken = default)
    {
        var scanners = await _userRepository.GetActiveByRoleAsync(UserRole.TicketScanner, cancellationToken);
        return scanners
            .OrderBy(u => u.FullName)
            .Select(u => new AssignableStaffDto(
                u.Id,
                u.FullName,
                u.Email,
                u.StudentCode,
                u.Role,
                u.FacultyId,
                u.Faculty?.Name))
            .ToList();
    }

    private async Task ValidateScannerUsersAsync(
        IReadOnlyCollection<Guid> scannerIds,
        CancellationToken cancellationToken)
    {
        if (scannerIds.Count == 0)
        {
            return;
        }

        var users = await _userRepository.GetByIdsAsync(scannerIds, cancellationToken);
        var userById = users.ToDictionary(u => u.Id);

        foreach (var scannerId in scannerIds)
        {
            if (!userById.TryGetValue(scannerId, out var user))
            {
                throw new NotFoundException($"Không tìm thấy tài khoản Người Soát Vé '{scannerId}'.", "SCANNER_NOT_FOUND");
            }

            if (!user.IsActive || user.Role != UserRole.TicketScanner)
            {
                throw new Domain.Exceptions.ValidationException(
                    "ScannerUserIds",
                    $"Tài khoản \"{user.FullName}\" không phải là Người Soát Vé (TicketScanner) đang hoạt động.");
            }
        }
    }

    private async Task<List<Notification>> SyncScannerAssignmentsInternalAsync(
        Event ev,
        IReadOnlyCollection<Guid> targetScannerIds,
        Guid assignedByUserId,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var existing = await _scannerAssignmentRepository.GetByEventIdWithScannerAsync(ev.Id, cancellationToken);
        var targetSet = targetScannerIds.ToHashSet();
        var existingSet = existing.Select(a => a.ScannerUserId).ToHashSet();

        foreach (var assignment in existing)
        {
            if (!targetSet.Contains(assignment.ScannerUserId))
            {
                _scannerAssignmentRepository.Remove(assignment);
            }
        }

        var notifications = new List<Notification>();
        foreach (var scannerId in targetSet)
        {
            if (!existingSet.Contains(scannerId))
            {
                await _scannerAssignmentRepository.AddAsync(new EventScannerAssignment
                {
                    EventId = ev.Id,
                    ScannerUserId = scannerId,
                    AssignedByUserId = assignedByUserId,
                    CreatedAt = now
                }, cancellationToken);

                var notif = new Notification
                {
                    UserId = scannerId,
                    Title = "Bạn được phân công soát vé sự kiện",
                    Content = $"Bạn đã được phân công trực soát vé cổng sự kiện \"{ev.Title}\" tại {ev.LocationName}.",
                    Type = NotificationType.System,
                    ReferenceUrl = "/scanner",
                    CreatedAt = now
                };
                await _notificationRepository.AddAsync(notif, cancellationToken);
                notifications.Add(notif);
            }
        }

        return notifications;
    }

    private async Task QueueFacultyFollowerNotificationsAsync(
        Event ev,
        string facultyName,
        Guid excludeUserId,
        DateTimeOffset now,
        List<Notification> collector,
        CancellationToken cancellationToken)
    {
        if (_followerRepository is null)
        {
            return;
        }

        var followerIds = await _followerRepository.GetFollowerStudentIdsAsync(ev.FacultyId, cancellationToken);
        foreach (var followerId in followerIds.Distinct())
        {
            if (followerId == excludeUserId)
            {
                continue;
            }

            var followerNotif = new Notification
            {
                UserId = followerId,
                Title = $"Sự kiện mới từ {facultyName}",
                Content = $"{facultyName} mà bạn theo dõi vừa mở đăng ký sự kiện mới: \"{ev.Title}\".",
                Type = NotificationType.EventStatusChanged,
                ReferenceUrl = $"/events/{ev.Id}",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(followerNotif, cancellationToken);
            collector.Add(followerNotif);
        }
    }

    private async Task PushRealtimeNotificationsAsync(
        IEnumerable<Notification> notifications,
        CancellationToken cancellationToken)
    {
        foreach (var notif in notifications)
        {
            await _realtimeNotifier.NotifyUserAsync(
                notif.UserId,
                new RealtimeNotificationPayload(
                    notif.Id,
                    notif.Title,
                    notif.Content,
                    notif.Type,
                    notif.ReferenceUrl,
                    notif.CreatedAt),
                cancellationToken);
        }
    }

    private async Task<Semester?> ResolveSemesterAsync(
        Guid? explicitSemesterId,
        DateTimeOffset startTimeUtc,
        CancellationToken cancellationToken)
    {
        if (explicitSemesterId.HasValue && explicitSemesterId.Value != Guid.Empty)
        {
            return await _semesterRepository.GetByIdAsync(explicitSemesterId.Value, cancellationToken)
                ?? throw new NotFoundException("Không tìm thấy học kỳ được chọn.", "SEMESTER_NOT_FOUND");
        }

        return await _semesterRepository.FindByDateAsync(startTimeUtc, cancellationToken)
               ?? await _semesterRepository.GetCurrentAsync(cancellationToken);
    }

    private async Task EnsureEventPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        string message,
        string errorCode,
        CancellationToken cancellationToken)
    {
        if (_permissionService is not null)
        {
            await _permissionService.EnsurePermissionAsync(
                ev,
                actorUserId,
                actorRole,
                requiredPermission,
                message,
                errorCode,
                cancellationToken);
            return;
        }

        await EventOwnershipHelper.EnsureCanManageEventAsync(
            ev,
            actorUserId,
            actorRole,
            _userRepository,
            message,
            errorCode,
            cancellationToken);
    }

    private async Task<EventPermission> GetEffectivePermissionsOrDefaultAsync(
        Event ev,
        Guid? actorUserId,
        UserRole? actorRole,
        CancellationToken cancellationToken)
    {
        if (!actorUserId.HasValue || !actorRole.HasValue)
        {
            return EventPermission.None;
        }

        if (_permissionService is not null)
        {
            return await _permissionService.GetEffectivePermissionsAsync(
                ev,
                actorUserId.Value,
                actorRole.Value,
                cancellationToken);
        }

        if (actorRole.Value == UserRole.Admin)
        {
            return EventPermission.AllManagerDefault;
        }

        if (actorRole.Value == UserRole.EventManager && ev.ManagerUserId == actorUserId.Value)
        {
            return ev.ManagerPermissions;
        }

        return EventPermission.None;
    }

    private static EventPermission ComputeInlineEffectivePermissions(Event ev, Guid actorUserId, UserRole actorRole)
    {
        if (actorRole == UserRole.Admin)
        {
            return EventPermission.AllManagerDefault;
        }

        var perms = EventPermission.None;
        if (ev.ManagerUserId == actorUserId)
        {
            perms |= ev.ManagerPermissions;
        }

        var staff = ev.StaffAssignments?.FirstOrDefault(a => a.UserId == actorUserId);
        if (staff is not null)
        {
            perms |= staff.Permissions;
        }

        if (ev.ScannerAssignments?.Any(a => a.ScannerUserId == actorUserId) == true)
        {
            perms |= EventPermission.OperateScanner;
        }

        return perms;
    }

    private async Task<int> GetVipOccupiedCountAsync(Guid eventId, CancellationToken cancellationToken)
    {
        var ext = _vipGuestRepository is not null
            ? await _vipGuestRepository.CountActiveByEventIdAsync(eventId, cancellationToken)
            : 0;
        var stu = await _registrationRepository.CountActiveVipByEventIdAsync(eventId, cancellationToken);
        return ext + stu;
    }

    private async Task<Dictionary<Guid, int>> GetVipOccupiedMapAsync(
        IReadOnlyCollection<Guid> eventIds,
        CancellationToken cancellationToken)
    {
        if (eventIds.Count == 0)
        {
            return new Dictionary<Guid, int>();
        }

        var extMap = _vipGuestRepository is not null
            ? await _vipGuestRepository.CountActiveByEventIdsAsync(eventIds, cancellationToken)
            : new Dictionary<Guid, int>();
        var stuMap = await _registrationRepository.CountActiveVipByEventIdsAsync(eventIds, cancellationToken);

        var combined = new Dictionary<Guid, int>(eventIds.Count);
        foreach (var id in eventIds)
        {
            combined[id] = extMap.GetValueOrDefault(id, 0) + stuMap.GetValueOrDefault(id, 0);
        }
        return combined;
    }

    private static EventSummaryDto MapSummary(
        Event e,
        bool hideInternalFields,
        int vipOccupiedCount = 0,
        IReadOnlyList<string>? myEffectivePermissions = null) => new(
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
        hideInternalFields ? null : e.RejectionReason,
        e.FacultyId,
        e.Faculty?.Name ?? string.Empty,
        e.DrlCategoryId,
        e.DrlCategory?.Name ?? string.Empty,
        e.ManagerUserId,
        e.ManagerUser?.FullName ?? string.Empty,
        e.ScannerAssignments?.Count ?? 0,
        e.SemesterId,
        e.Semester?.Code,
        e.Semester?.Name,
        e.VipCapacity,
        vipOccupiedCount,
        myEffectivePermissions);

    private static EventDetailDto MapDetail(
        Event e,
        Registration? myReg,
        bool hideInternalFields,
        IReadOnlyList<EventApprovalLogDto>? approvalLogs = null,
        IReadOnlyList<string>? scheduleConflictWarnings = null,
        int vipOccupiedCount = 0,
        IReadOnlyList<string>? myEffectivePermissions = null) => new(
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
        hideInternalFields ? null : e.RejectionReason,
        e.FacultyId,
        e.Faculty?.Name ?? string.Empty,
        e.DrlCategoryId,
        e.DrlCategory?.Name ?? string.Empty,
        e.CreatedByUserId,
        e.ManagerUserId,
        e.ManagerUser?.FullName ?? string.Empty,
        e.ManagerUser?.Email,
        (e.ScannerAssignments ?? Array.Empty<EventScannerAssignment>())
            .OrderBy(a => a.CreatedAt)
            .Select(a => new EventScannerDto(
                a.ScannerUserId,
                a.ScannerUser?.FullName ?? string.Empty,
                a.ScannerUser?.Email ?? string.Empty,
                a.ScannerUser?.StudentCode,
                a.CreatedAt))
            .ToList(),
        myReg?.Id,
        myReg?.Status,
        myReg?.TicketCode,
        hideInternalFields ? null : approvalLogs,
        hideInternalFields ? null : scheduleConflictWarnings,
        e.SemesterId,
        e.Semester?.Code,
        e.Semester?.Name,
        e.VipCapacity,
        vipOccupiedCount,
        myReg?.Tier,
        myReg?.SeatLabel,
        hideInternalFields ? null : EventPermissionCatalog.ToNames(e.ManagerPermissions),
        myEffectivePermissions);
}
