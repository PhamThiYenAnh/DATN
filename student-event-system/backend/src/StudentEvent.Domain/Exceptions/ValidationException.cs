namespace StudentEvent.Domain.Exceptions;

public class ValidationException : DomainException
{
    public IDictionary<string, string[]> Errors { get; }

    public ValidationException(IDictionary<string, string[]> errors, string message = "Dữ liệu đầu vào không hợp lệ.")
        : base(message, 400, "VALIDATION_ERROR")
    {
        Errors = errors;
    }

    public ValidationException(string field, string errorMessage)
        : this(new Dictionary<string, string[]> { [field] = new[] { errorMessage } })
    {
    }
}
