using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Events;
using StudentEvent.Application.DTOs.Permissions;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IEventPermissionService
{
    Task<EventPermission> GetEffectivePermissionsAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<bool> HasPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        CancellationToken cancellationToken = default);

    Task<bool> HasAnyPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission anyOfPermissions,
        CancellationToken cancellationToken = default);

    Task EnsurePermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        string? customMessage = null,
        string errorCode = "FORBIDDEN_EVENT_PERMISSION",
        CancellationToken cancellationToken = default);

    Task EnsurePermissionAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        string? customMessage = null,
        string errorCode = "FORBIDDEN_EVENT_PERMISSION",
        CancellationToken cancellationToken = default);

    Task EnsureAnyPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission anyOfPermissions,
        string? customMessage = null,
        string errorCode = "FORBIDDEN_EVENT_PERMISSION",
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> GetAuthorizedEventIdsAsync(
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        CancellationToken cancellationToken = default);

    Task<EventPermissionsOverviewDto> GetEventPermissionsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<EventPermissionsOverviewDto> UpdateManagerPermissionsAsync(
        Guid eventId,
        Guid adminUserId,
        UpdateEventManagerPermissionsRequest request,
        CancellationToken cancellationToken = default);

    Task<EventStaffPermissionDto> UpsertStaffPermissionAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        UpsertEventStaffPermissionRequest request,
        CancellationToken cancellationToken = default);

    Task RemoveStaffPermissionAsync(
        Guid eventId,
        Guid targetUserId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<PermissionUserLookupDto>> LookupUsersAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        string? query,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<ScopedEventSummaryDto>> GetMyScopedEventsAsync(
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default);
}

public class EventPermissionService : IEventPermissionService
{
    private readonly IEventRepository _eventRepository;
    private readonly IEventStaffAssignmentRepository _staffAssignmentRepository;
    private readonly IEventScannerAssignmentRepository _scannerAssignmentRepository;
    private readonly IEventVipGuestRepository _vipGuestRepository;
    private readonly IRegistrationRepository _registrationRepository;
    private readonly IUserRepository _userRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<UpdateEventManagerPermissionsRequest> _managerValidator;
    private readonly IValidator<UpsertEventStaffPermissionRequest> _staffValidator;
    private readonly IRealtimeNotifier _realtimeNotifier;

    public EventPermissionService(
        IEventRepository eventRepository,
        IEventStaffAssignmentRepository staffAssignmentRepository,
        IEventScannerAssignmentRepository scannerAssignmentRepository,
        IEventVipGuestRepository vipGuestRepository,
        IRegistrationRepository registrationRepository,
        IUserRepository userRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        IDateTimeProvider clock,
        IValidator<UpdateEventManagerPermissionsRequest> managerValidator,
        IValidator<UpsertEventStaffPermissionRequest> staffValidator,
        IRealtimeNotifier? realtimeNotifier = null)
    {
        _eventRepository = eventRepository;
        _staffAssignmentRepository = staffAssignmentRepository;
        _scannerAssignmentRepository = scannerAssignmentRepository;
        _vipGuestRepository = vipGuestRepository;
        _registrationRepository = registrationRepository;
        _userRepository = userRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _managerValidator = managerValidator;
        _staffValidator = staffValidator;
        _realtimeNotifier = realtimeNotifier ?? NoOpRealtimeNotifier.Instance;
    }

    public async Task<EventPermission> GetEffectivePermissionsAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var actor = await _userRepository.GetByIdAsync(actorUserId, cancellationToken);
        if (actor is null || !actor.IsActive)
        {
            return EventPermission.None;
        }

        if (actorRole == UserRole.Admin && actor.Role == UserRole.Admin)
        {
            return EventPermission.AllManagerDefault;
        }

        var effective = EventPermission.None;

        if (ev.ManagerUserId == actorUserId)
        {
            effective |= ev.ManagerPermissions;
        }

        var staff = await _staffAssignmentRepository.GetByEventAndUserAsync(ev.Id, actorUserId, cancellationToken);
        if (staff is not null)
        {
            effective |= staff.Permissions;
        }

        if ((effective & EventPermission.OperateScanner) == 0 &&
            await _scannerAssignmentRepository.IsAssignedAsync(ev.Id, actorUserId, cancellationToken))
        {
            effective |= EventPermission.OperateScanner;
        }

        return effective;
    }

    public async Task<bool> HasPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        CancellationToken cancellationToken = default)
    {
        var effective = await GetEffectivePermissionsAsync(ev, actorUserId, actorRole, cancellationToken);
        return (effective & requiredPermission) == requiredPermission;
    }

    public async Task<bool> HasAnyPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission anyOfPermissions,
        CancellationToken cancellationToken = default)
    {
        var effective = await GetEffectivePermissionsAsync(ev, actorUserId, actorRole, cancellationToken);
        return (effective & anyOfPermissions) != EventPermission.None;
    }

    public async Task EnsurePermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        string? customMessage = null,
        string errorCode = "FORBIDDEN_EVENT_PERMISSION",
        CancellationToken cancellationToken = default)
    {
        if (await HasPermissionAsync(ev, actorUserId, actorRole, requiredPermission, cancellationToken))
        {
            return;
        }

        var defaultMsg = $"Bạn không có quyền \"{EventPermissionCatalog.DescribeFlag(requiredPermission)}\" đối với sự kiện \"{ev.Title}\".";
        throw new ForbiddenException(customMessage ?? defaultMsg, errorCode);
    }

    public async Task EnsurePermissionAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        string? customMessage = null,
        string errorCode = "FORBIDDEN_EVENT_PERMISSION",
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsurePermissionAsync(ev, actorUserId, actorRole, requiredPermission, customMessage, errorCode, cancellationToken);
    }

    public async Task EnsureAnyPermissionAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        EventPermission anyOfPermissions,
        string? customMessage = null,
        string errorCode = "FORBIDDEN_EVENT_PERMISSION",
        CancellationToken cancellationToken = default)
    {
        if (await HasAnyPermissionAsync(ev, actorUserId, actorRole, anyOfPermissions, cancellationToken))
        {
            return;
        }

        throw new ForbiddenException(
            customMessage ?? $"Bạn không có quyền truy cập chức năng này trên sự kiện \"{ev.Title}\".",
            errorCode);
    }

    public async Task<IReadOnlyList<Guid>> GetAuthorizedEventIdsAsync(
        Guid actorUserId,
        UserRole actorRole,
        EventPermission requiredPermission,
        CancellationToken cancellationToken = default)
    {
        var actor = await _userRepository.GetByIdAsync(actorUserId, cancellationToken);
        if (actor is null || !actor.IsActive)
        {
            return Array.Empty<Guid>();
        }

        var managedEvents = await _eventRepository.GetManagedEventsAsync(
            actorUserId,
            includeAllForAdmin: actorRole == UserRole.Admin && actor.Role == UserRole.Admin,
            cancellationToken);

        var ids = new HashSet<Guid>();
        foreach (var ev in managedEvents)
        {
            if (actorRole == UserRole.Admin && actor.Role == UserRole.Admin)
            {
                ids.Add(ev.Id);
            }
            else if (ev.ManagerUserId == actorUserId &&
                     (ev.ManagerPermissions & requiredPermission) == requiredPermission)
            {
                ids.Add(ev.Id);
            }
        }

        var staffIds = await _staffAssignmentRepository.GetEventIdsWithPermissionAsync(
            actorUserId,
            requiredPermission,
            cancellationToken);

        foreach (var id in staffIds)
        {
            ids.Add(id);
        }

        if (requiredPermission == EventPermission.OperateScanner)
        {
            var scannerIds = await _scannerAssignmentRepository.GetAssignedEventIdsAsync(actorUserId, cancellationToken);
            foreach (var id in scannerIds)
            {
                ids.Add(id);
            }
        }

        return ids.ToList();
    }

    public async Task<EventPermissionsOverviewDto> GetEventPermissionsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdWithDetailsAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        var myEffective = await GetEffectivePermissionsAsync(ev, actorUserId, actorRole, cancellationToken);
        var isAdmin = actorRole == UserRole.Admin;
        var isManager = ev.ManagerUserId == actorUserId;

        if (!isAdmin && !isManager && myEffective == EventPermission.None)
        {
            throw new ForbiddenException(
                "Bạn không có quyền xem thông tin phân quyền của sự kiện này.",
                "FORBIDDEN_EVENT_PERMISSION");
        }

        var managerUser = ev.ManagerUser ?? await _userRepository.GetByIdWithDetailsAsync(ev.ManagerUserId, cancellationToken);
        var staffAssignments = await _staffAssignmentRepository.GetByEventIdWithUsersAsync(eventId, cancellationToken);

        // Also surface legacy scanner assignments that don't yet have a dedicated EventStaffAssignment row
        var staffByUserId = staffAssignments.ToDictionary(a => a.UserId);
        var staffDtos = staffAssignments.Select(MapStaffDto).ToList();

        foreach (var legacyScanner in ev.ScannerAssignments ?? Array.Empty<EventScannerAssignment>())
        {
            if (staffByUserId.ContainsKey(legacyScanner.ScannerUserId) || legacyScanner.ScannerUserId == ev.ManagerUserId)
            {
                continue;
            }

            staffDtos.Add(new EventStaffPermissionDto(
                legacyScanner.Id,
                legacyScanner.ScannerUserId,
                legacyScanner.ScannerUser?.FullName ?? string.Empty,
                legacyScanner.ScannerUser?.Email ?? string.Empty,
                legacyScanner.ScannerUser?.StudentCode,
                legacyScanner.ScannerUser?.Role ?? UserRole.TicketScanner,
                legacyScanner.ScannerUser?.Faculty?.Name,
                "Người Soát Vé Cổng",
                EventPermissionCatalog.ToNames(EventPermission.OperateScanner),
                legacyScanner.AssignedByUserId,
                "Ban tổ chức",
                legacyScanner.CreatedAt,
                legacyScanner.UpdatedAt));
        }

        var managerDto = new EventManagerPermissionDto(
            ev.ManagerUserId,
            managerUser?.FullName ?? string.Empty,
            managerUser?.Email ?? string.Empty,
            managerUser?.StudentCode,
            managerUser?.Faculty?.Name,
            EventPermissionCatalog.ToNames(ev.ManagerPermissions));

        var canManageStaff = isAdmin || (myEffective & EventPermission.ManagePermissions) == EventPermission.ManagePermissions;

        return new EventPermissionsOverviewDto(
            ev.Id,
            ev.Title,
            managerDto,
            staffDtos,
            EventPermissionCatalog.ToNames(myEffective),
            CanEditManagerPermissions: isAdmin,
            CanManageStaffPermissions: canManageStaff);
    }

    public async Task<EventPermissionsOverviewDto> UpdateManagerPermissionsAsync(
        Guid eventId,
        Guid adminUserId,
        UpdateEventManagerPermissionsRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_managerValidator, request, cancellationToken);

        var admin = await _userRepository.GetByIdAsync(adminUserId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tài khoản Quản trị viên.", "USER_NOT_FOUND");
        if (!admin.IsActive || admin.Role != UserRole.Admin)
        {
            throw new ForbiddenException("Chỉ Quản trị viên Phòng CTSV mới được chỉnh quyền Chủ nhiệm sự kiện.", "FORBIDDEN_ADMIN_ONLY");
        }

        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        var parsedPermissions = EventPermissionCatalog.ParseOrThrow(request.Permissions);
        var now = _clock.UtcNow;
        var managerChanged = false;

        if (request.ManagerUserId.HasValue && request.ManagerUserId.Value != Guid.Empty && request.ManagerUserId.Value != ev.ManagerUserId)
        {
            var newManager = await _userRepository.GetByIdAsync(request.ManagerUserId.Value, cancellationToken)
                ?? throw new NotFoundException("Không tìm thấy tài khoản Chủ nhiệm Sự kiện.", "MANAGER_NOT_FOUND");

            if (!newManager.IsActive || newManager.Role is not (UserRole.EventManager or UserRole.Admin))
            {
                throw new Domain.Exceptions.ValidationException(
                    "ManagerUserId",
                    "Chủ nhiệm sự kiện phải là tài khoản đang hoạt động thuộc vai trò Chủ nhiệm Sự kiện hoặc Quản trị viên.");
            }

            ev.ManagerUserId = newManager.Id;
            managerChanged = true;
        }

        ev.ManagerPermissions = parsedPermissions;
        ev.UpdatedAt = now;
        _eventRepository.Update(ev);

        Notification? notif = null;
        if (ev.ManagerUserId != adminUserId)
        {
            var permSummary = EventPermissionCatalog.ToNames(parsedPermissions).Count;
            notif = new Notification
            {
                UserId = ev.ManagerUserId,
                Title = managerChanged
                    ? "Bạn được phân công làm Chủ nhiệm Sự kiện"
                    : "Cập nhật phạm vi quyền Chủ nhiệm Sự kiện",
                Content = managerChanged
                    ? $"Phòng CTSV đã phân công bạn làm Chủ nhiệm sự kiện \"{ev.Title}\" với {permSummary}/6 nhóm quyền điều hành."
                    : $"Phòng CTSV đã cập nhật phạm vi quyền điều hành ({permSummary}/6 quyền) của bạn cho sự kiện \"{ev.Title}\".",
                Type = NotificationType.EventStatusChanged,
                ReferenceUrl = $"/manager/events/{ev.Id}/registrations",
                CreatedAt = now
            };
            await _notificationRepository.AddAsync(notif, cancellationToken);
        }

        await _unitOfWork.SaveChangesAsync(cancellationToken);

        if (notif is not null)
        {
            await PushNotificationAsync(notif, cancellationToken);
        }

        return await GetEventPermissionsAsync(eventId, adminUserId, UserRole.Admin, cancellationToken);
    }

    public async Task<EventStaffPermissionDto> UpsertStaffPermissionAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        UpsertEventStaffPermissionRequest request,
        CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_staffValidator, request, cancellationToken);

        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsurePermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.ManagePermissions,
            "Bạn không có quyền phân quyền nhân sự cho sự kiện này.",
            "FORBIDDEN_MANAGE_PERMISSIONS",
            cancellationToken);

        var targetUser = await _userRepository.GetByIdWithDetailsAsync(request.UserId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tài khoản nhân sự được chọn.", "USER_NOT_FOUND");

        if (!targetUser.IsActive)
        {
            throw new ConflictException("Tài khoản nhân sự này đang bị khóa, không thể phân quyền.", "USER_INACTIVE");
        }

        if (targetUser.Role == UserRole.Admin)
        {
            throw new ForbiddenException("Không thể chỉnh sửa phân quyền riêng cho tài khoản Quản trị viên toàn trường.", "CANNOT_MODIFY_ADMIN");
        }

        var isAdmin = actorRole == UserRole.Admin;
        if (!isAdmin && targetUser.Id == ev.ManagerUserId)
        {
            throw new ForbiddenException("Chỉ Quản trị viên Phòng CTSV mới được chỉnh sửa quyền của Chủ nhiệm sự kiện.", "CANNOT_MODIFY_MANAGER");
        }

        if (!isAdmin && targetUser.Id == actorUserId)
        {
            throw new ForbiddenException("Bạn không thể tự chỉnh sửa quyền của chính mình trên sự kiện này.", "CANNOT_SELF_MODIFY_PERMISSIONS");
        }

        var requestedPerms = EventPermissionCatalog.ParseOrThrow(request.Permissions);

        // Anti-privilege escalation: non-Admin caller can ONLY grant a subset of their own effective permissions AND ManagerPermissions
        if (!isAdmin)
        {
            var callerEffective = await GetEffectivePermissionsAsync(ev, actorUserId, actorRole, cancellationToken);
            var allowedCeiling = callerEffective & ev.ManagerPermissions;
            if ((requestedPerms & ~allowedCeiling) != EventPermission.None)
            {
                throw new ForbiddenException(
                    "Không thể cấp quyền vượt quá phạm vi quyền được phê duyệt cho bạn trên sự kiện này (chống leo thang đặc quyền).",
                    "PRIVILEGE_ESCALATION_BLOCKED");
            }
        }

        var now = _clock.UtcNow;
        var existing = await _staffAssignmentRepository.GetByEventAndUserAsync(eventId, targetUser.Id, cancellationToken);
        var roleLabel = request.RoleLabel.Trim();

        if (existing is null)
        {
            existing = new EventStaffAssignment
            {
                EventId = eventId,
                UserId = targetUser.Id,
                RoleLabel = roleLabel,
                Permissions = requestedPerms,
                AssignedByUserId = actorUserId,
                CreatedAt = now
            };
            await _staffAssignmentRepository.AddAsync(existing, cancellationToken);
        }
        else
        {
            existing.RoleLabel = roleLabel;
            existing.Permissions = requestedPerms;
            existing.AssignedByUserId = actorUserId;
            existing.UpdatedAt = now;
            _staffAssignmentRepository.Update(existing);
        }

        // Keep legacy EventScannerAssignment synchronized when OperateScanner is granted/revoked
        var legacyScanners = await _scannerAssignmentRepository.GetByEventIdWithScannerAsync(eventId, cancellationToken);
        var legacyRow = legacyScanners.FirstOrDefault(s => s.ScannerUserId == targetUser.Id);
        var hasOperateScanner = (requestedPerms & EventPermission.OperateScanner) == EventPermission.OperateScanner;

        if (!hasOperateScanner && legacyRow is not null)
        {
            _scannerAssignmentRepository.Remove(legacyRow);
        }
        else if (hasOperateScanner && legacyRow is null && targetUser.Role == UserRole.TicketScanner)
        {
            await _scannerAssignmentRepository.AddAsync(new EventScannerAssignment
            {
                EventId = eventId,
                ScannerUserId = targetUser.Id,
                AssignedByUserId = actorUserId,
                CreatedAt = now
            }, cancellationToken);
        }

        var permLabels = EventPermissionCatalog.ToNames(requestedPerms)
            .Select(n => EventPermissionCatalog.DescribeFlag(Enum.Parse<EventPermission>(n)))
            .ToList();

        var notifUrl = targetUser.Role switch
        {
            UserRole.Admin => $"/admin/events/{eventId}/registrations",
            UserRole.EventManager => $"/manager/events/{eventId}/registrations",
            _ => $"/scoped-events/{eventId}/manage"
        };

        var notif = new Notification
        {
            UserId = targetUser.Id,
            Title = $"Bạn được phân quyền trong sự kiện: {ev.Title}",
            Content = $"Vai trò: {roleLabel}. Quyền được cấp riêng cho sự kiện này: {string.Join(", ", permLabels)}.",
            Type = NotificationType.System,
            ReferenceUrl = notifUrl,
            CreatedAt = now
        };
        await _notificationRepository.AddAsync(notif, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await PushNotificationAsync(notif, cancellationToken);

        var reloaded = await _staffAssignmentRepository.GetByEventAndUserAsync(eventId, targetUser.Id, cancellationToken);
        return reloaded is not null
            ? MapStaffDto(reloaded)
            : new EventStaffPermissionDto(
                existing.Id,
                targetUser.Id,
                targetUser.FullName,
                targetUser.Email,
                targetUser.StudentCode,
                targetUser.Role,
                targetUser.Faculty?.Name,
                existing.RoleLabel,
                EventPermissionCatalog.ToNames(existing.Permissions),
                actorUserId,
                string.Empty,
                existing.CreatedAt,
                existing.UpdatedAt);
    }

    public async Task RemoveStaffPermissionAsync(
        Guid eventId,
        Guid targetUserId,
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsurePermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.ManagePermissions,
            "Bạn không có quyền thu hồi phân quyền nhân sự trên sự kiện này.",
            "FORBIDDEN_MANAGE_PERMISSIONS",
            cancellationToken);

        var isAdmin = actorRole == UserRole.Admin;
        if (!isAdmin && targetUserId == ev.ManagerUserId)
        {
            throw new ForbiddenException("Không thể thu hồi quyền của Chủ nhiệm sự kiện.", "CANNOT_MODIFY_MANAGER");
        }

        var existingStaff = await _staffAssignmentRepository.GetByEventAndUserAsync(eventId, targetUserId, cancellationToken);
        var legacyScanners = await _scannerAssignmentRepository.GetByEventIdWithScannerAsync(eventId, cancellationToken);
        var legacyRow = legacyScanners.FirstOrDefault(s => s.ScannerUserId == targetUserId);

        if (existingStaff is null && legacyRow is null)
        {
            throw new NotFoundException("Nhân sự này chưa được phân quyền trong sự kiện.", "STAFF_PERMISSION_NOT_FOUND");
        }

        if (existingStaff is not null)
        {
            _staffAssignmentRepository.Remove(existingStaff);
        }

        if (legacyRow is not null)
        {
            _scannerAssignmentRepository.Remove(legacyRow);
        }

        var now = _clock.UtcNow;
        var notif = new Notification
        {
            UserId = targetUserId,
            Title = $"Thu hồi quyền hỗ trợ sự kiện: {ev.Title}",
            Content = $"Quyền thao tác riêng của bạn tại sự kiện \"{ev.Title}\" đã được Ban tổ chức thu hồi.",
            Type = NotificationType.System,
            ReferenceUrl = "/events",
            CreatedAt = now
        };
        await _notificationRepository.AddAsync(notif, cancellationToken);

        await _unitOfWork.SaveChangesAsync(cancellationToken);
        await PushNotificationAsync(notif, cancellationToken);
    }

    public async Task<IReadOnlyList<PermissionUserLookupDto>> LookupUsersAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        string? query,
        CancellationToken cancellationToken = default)
    {
        var ev = await _eventRepository.GetByIdAsync(eventId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy sự kiện.", "EVENT_NOT_FOUND");

        await EnsurePermissionAsync(
            ev,
            actorUserId,
            actorRole,
            EventPermission.ManagePermissions,
            "Bạn không có quyền tra cứu nhân sự để phân quyền cho sự kiện này.",
            "FORBIDDEN_MANAGE_PERMISSIONS",
            cancellationToken);

        var users = await _userRepository.SearchActiveUsersAsync(query, 20, cancellationToken);
        return users
            .Where(u => u.Role != UserRole.Admin && u.Id != ev.ManagerUserId)
            .Select(u => new PermissionUserLookupDto(
                u.Id,
                u.FullName,
                u.Email,
                u.StudentCode,
                u.Role,
                u.Faculty?.Name))
            .ToList();
    }

    public async Task<IReadOnlyList<ScopedEventSummaryDto>> GetMyScopedEventsAsync(
        Guid actorUserId,
        UserRole actorRole,
        CancellationToken cancellationToken = default)
    {
        var actor = await _userRepository.GetByIdAsync(actorUserId, cancellationToken);
        if (actor is null || !actor.IsActive)
        {
            return Array.Empty<ScopedEventSummaryDto>();
        }

        var isAdmin = actorRole == UserRole.Admin && actor.Role == UserRole.Admin;
        var managedEvents = await _eventRepository.GetManagedEventsAsync(actorUserId, includeAllForAdmin: isAdmin, cancellationToken);
        var staffAssignments = await _staffAssignmentRepository.GetByUserIdWithEventsAsync(actorUserId, cancellationToken);
        var staffByEventId = staffAssignments.ToDictionary(a => a.EventId);

        var eventById = new Dictionary<Guid, Event>();
        foreach (var ev in managedEvents)
        {
            eventById[ev.Id] = ev;
        }
        foreach (var sa in staffAssignments)
        {
            if (sa.Event is not null && !eventById.ContainsKey(sa.EventId))
            {
                eventById[sa.EventId] = sa.Event;
            }
        }

        var eventIds = eventById.Keys.ToList();
        var externalVipCounts = await _vipGuestRepository.CountActiveByEventIdsAsync(eventIds, cancellationToken);
        var studentVipCounts = await _registrationRepository.CountActiveVipByEventIdsAsync(eventIds, cancellationToken);

        var results = new List<ScopedEventSummaryDto>();
        foreach (var ev in eventById.Values.OrderByDescending(e => e.StartTime))
        {
            var isManager = isAdmin || ev.ManagerUserId == actorUserId;
            var effective = EventPermission.None;
            if (isAdmin)
            {
                effective = EventPermission.AllManagerDefault;
            }
            else
            {
                if (ev.ManagerUserId == actorUserId)
                {
                    effective |= ev.ManagerPermissions;
                }
                if (staffByEventId.TryGetValue(ev.Id, out var staff))
                {
                    effective |= staff.Permissions;
                }
            }

            if (effective == EventPermission.None && !isManager)
            {
                continue;
            }

            var permNames = EventPermissionCatalog.ToNames(effective);
            var vipOccupied = externalVipCounts.GetValueOrDefault(ev.Id, 0) +
                              studentVipCounts.GetValueOrDefault(ev.Id, 0);

            var summary = new EventSummaryDto(
                ev.Id,
                ev.Title,
                ev.PosterUrl,
                ev.StartTime,
                ev.EndTime,
                ev.RegistrationDeadline,
                ev.LocationName,
                ev.MaxCapacity,
                ev.RegisteredCount,
                Math.Max(0, ev.MaxCapacity - ev.RegisteredCount),
                ev.DrlPoints,
                ev.Status,
                ev.RequireCheckOut,
                ev.RejectionReason,
                ev.FacultyId,
                ev.Faculty?.Name ?? string.Empty,
                ev.DrlCategoryId,
                ev.DrlCategory?.Name ?? string.Empty,
                ev.ManagerUserId,
                ev.ManagerUser?.FullName ?? string.Empty,
                ev.ScannerAssignments?.Count ?? 0,
                ev.SemesterId,
                ev.Semester?.Code,
                ev.Semester?.Name,
                ev.VipCapacity,
                vipOccupied,
                permNames);

            results.Add(new ScopedEventSummaryDto(
                summary,
                isManager,
                staffByEventId.TryGetValue(ev.Id, out var sa) ? sa.RoleLabel : (isManager ? "Chủ nhiệm Sự kiện" : null),
                permNames));
        }

        return results;
    }

    private async Task PushNotificationAsync(Notification notif, CancellationToken cancellationToken)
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

    private static EventStaffPermissionDto MapStaffDto(EventStaffAssignment a) => new(
        a.Id,
        a.UserId,
        a.User?.FullName ?? string.Empty,
        a.User?.Email ?? string.Empty,
        a.User?.StudentCode,
        a.User?.Role ?? UserRole.Student,
        a.User?.Faculty?.Name,
        a.RoleLabel,
        EventPermissionCatalog.ToNames(a.Permissions),
        a.AssignedByUserId,
        a.AssignedByUser?.FullName ?? "Ban tổ chức",
        a.CreatedAt,
        a.UpdatedAt);
}
