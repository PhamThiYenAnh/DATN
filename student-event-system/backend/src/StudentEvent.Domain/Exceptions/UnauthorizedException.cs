namespace StudentEvent.Domain.Exceptions;

public class UnauthorizedException : DomainException
{
    public UnauthorizedException(string message, string errorCode = "UNAUTHORIZED")
        : base(message, 401, errorCode)
    {
    }
}
