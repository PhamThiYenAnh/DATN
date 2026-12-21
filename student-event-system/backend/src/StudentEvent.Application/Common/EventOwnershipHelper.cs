using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Enums;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Common;

public static class EventOwnershipHelper
{
    public static async Task<bool> CanManageEventAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        IUserRepository userRepository,
        CancellationToken cancellationToken = default)
    {
        if (actorRole == UserRole.Admin)
        {
            return true;
        }

        if (actorRole != UserRole.EventManager)
        {
            return false;
        }

        var actor = await userRepository.GetByIdAsync(actorUserId, cancellationToken);
        if (actor is null || !actor.IsActive)
        {
            return false;
        }

        return ev.ManagerUserId == actorUserId;
    }

    public static async Task EnsureCanManageEventAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        IUserRepository userRepository,
        string? message = null,
        string errorCode = "FORBIDDEN_EVENT",
        CancellationToken cancellationToken = default)
    {
        var canManage = await CanManageEventAsync(ev, actorUserId, actorRole, userRepository, cancellationToken);
        if (!canManage)
        {
            throw new ForbiddenException(
                message ?? "Bạn không phải Chủ nhiệm phụ trách sự kiện này.",
                errorCode);
        }
    }

    public static async Task<bool> CanOperateCheckInDeskAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        IUserRepository userRepository,
        IEventScannerAssignmentRepository scannerAssignmentRepository,
        CancellationToken cancellationToken = default)
    {
        if (actorRole == UserRole.Admin)
        {
            return true;
        }

        if (actorRole == UserRole.EventManager)
        {
            return await CanManageEventAsync(ev, actorUserId, actorRole, userRepository, cancellationToken);
        }

        if (actorRole == UserRole.TicketScanner)
        {
            var actor = await userRepository.GetByIdAsync(actorUserId, cancellationToken);
            if (actor is null || !actor.IsActive)
            {
                return false;
            }

            return await scannerAssignmentRepository.IsAssignedAsync(ev.Id, actorUserId, cancellationToken);
        }

        return false;
    }

    public static async Task EnsureCanOperateCheckInDeskAsync(
        Event ev,
        Guid actorUserId,
        UserRole actorRole,
        IUserRepository userRepository,
        IEventScannerAssignmentRepository scannerAssignmentRepository,
        string? message = null,
        CancellationToken cancellationToken = default)
    {
        var canOperate = await CanOperateCheckInDeskAsync(
            ev,
            actorUserId,
            actorRole,
            userRepository,
            scannerAssignmentRepository,
            cancellationToken);

        if (!canOperate)
        {
            var errorCode = actorRole == UserRole.TicketScanner
                ? "FORBIDDEN_SCANNER_EVENT"
                : "FORBIDDEN_EVENT";

            var defaultMessage = actorRole == UserRole.TicketScanner
                ? "Bạn chưa được phân công soát vé cho sự kiện này."
                : "Bạn không có quyền điểm danh cho sự kiện này.";

            throw new ForbiddenException(message ?? defaultMessage, errorCode);
        }
    }
}
