using StudentEvent.Application.DTOs.Registrations;

namespace StudentEvent.Application.Services;

public interface IRegistrationService
{
    Task<RegistrationDto> RegisterAsync(Guid studentId, RegisterEventRequest request, CancellationToken cancellationToken = default);
    Task<RegistrationDto> CancelByEventAsync(Guid studentId, Guid eventId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<RegistrationDto>> GetMyRegistrationsAsync(Guid studentId, CancellationToken cancellationToken = default);
    Task<EventRegistrationsSummaryDto> GetEventRegistrationsAsync(
        Guid eventId,
        string? studentCodeSearch = null,
        CancellationToken cancellationToken = default);
}
