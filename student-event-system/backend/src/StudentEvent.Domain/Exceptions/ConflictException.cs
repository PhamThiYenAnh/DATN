namespace StudentEvent.Domain.Exceptions;

public class ConflictException : DomainException
{
    public ConflictException(string message, string errorCode = "CONFLICT")
        : base(message, 409, errorCode)
    {
    }
}
