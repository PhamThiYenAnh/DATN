using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.Common;

public static class EventPermissionCatalog
{
    public static readonly (EventPermission Flag, string Name)[] AtomicPermissions =
    {
        (EventPermission.EditEvent, nameof(EventPermission.EditEvent)),
        (EventPermission.ManagePermissions, nameof(EventPermission.ManagePermissions)),
        (EventPermission.ManageVip, nameof(EventPermission.ManageVip)),
        (EventPermission.ProjectLiveQr, nameof(EventPermission.ProjectLiveQr)),
        (EventPermission.OperateScanner, nameof(EventPermission.OperateScanner)),
        (EventPermission.ManageRegistrationsAndAppeals, nameof(EventPermission.ManageRegistrationsAndAppeals))
    };

    private static readonly Dictionary<string, EventPermission> FlagByName =
        AtomicPermissions.ToDictionary(x => x.Name, x => x.Flag, StringComparer.OrdinalIgnoreCase);

    public static IReadOnlyList<string> ToNames(EventPermission permissions)
    {
        var result = new List<string>(AtomicPermissions.Length);
        foreach (var (flag, name) in AtomicPermissions)
        {
            if ((permissions & flag) == flag)
            {
                result.Add(name);
            }
        }

        return result;
    }

    public static bool TryParseNames(IEnumerable<string>? names, out EventPermission parsed, out string? invalidName)
    {
        parsed = EventPermission.None;
        invalidName = null;

        if (names is null)
        {
            return true;
        }

        foreach (var raw in names)
        {
            if (string.IsNullOrWhiteSpace(raw))
            {
                continue;
            }

            var key = raw.Trim();
            if (!FlagByName.TryGetValue(key, out var flag))
            {
                invalidName = key;
                return false;
            }

            parsed |= flag;
        }

        return true;
    }

    public static EventPermission ParseOrThrow(IEnumerable<string>? names, string fieldName = "Permissions")
    {
        if (!TryParseNames(names, out var parsed, out var invalidName))
        {
            throw new Domain.Exceptions.ValidationException(
                fieldName,
                $"Tên quyền sự kiện không hợp lệ: '{invalidName}'.");
        }

        return parsed;
    }

    public static string DescribeFlag(EventPermission flag) => flag switch
    {
        EventPermission.EditEvent => "Chỉnh sửa sự kiện",
        EventPermission.ManagePermissions => "Phân quyền nhân sự sự kiện",
        EventPermission.ManageVip => "Quản lý Khách VIP & nâng hạng vé",
        EventPermission.ProjectLiveQr => "Chiếu mã QR động hội trường",
        EventPermission.OperateScanner => "Soát vé cổng Check-in / Check-out",
        EventPermission.ManageRegistrationsAndAppeals => "Quản lý danh sách tham dự, đơn xin vắng & xuất Excel ĐRL",
        _ => flag.ToString()
    };
}
