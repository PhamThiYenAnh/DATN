namespace StudentEvent.Domain.Enums;

[Flags]
public enum EventPermission
{
    None = 0,
    EditEvent = 1 << 0,
    ManagePermissions = 1 << 1,
    ManageVip = 1 << 2,
    ProjectLiveQr = 1 << 3,
    OperateScanner = 1 << 4,
    ManageRegistrationsAndAppeals = 1 << 5,

    AllManagerDefault =
        EditEvent |
        ManagePermissions |
        ManageVip |
        ProjectLiveQr |
        OperateScanner |
        ManageRegistrationsAndAppeals
}
