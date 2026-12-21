namespace StudentEvent.Domain.Enums;

public enum SuspiciousCheckInAttemptType
{
    DeviceSharedAttempt = 1,
    OutOfGpsRadius = 2,
    LowGpsAccuracy = 3
}
