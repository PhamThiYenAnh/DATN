namespace StudentEvent.Domain.Exceptions;

public class ForbiddenException : DomainException
{
    public ForbiddenException(string message, string errorCode = "FORBIDDEN")
        : base(message, 403, errorCode)
    {
    }
}
