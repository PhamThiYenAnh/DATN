namespace StudentEvent.Domain.Enums;

public enum ReputationReasonType
{
    AttendedBonus = 1,
    NoShowPenalty = 2,
    IncompleteCheckOutPenalty = 3,
    AppealRefund = 4,
    AdminAdjustment = 5
}

public enum AppealStatus
{
    Pending = 1,
    Approved = 2,
    Rejected = 3
}
