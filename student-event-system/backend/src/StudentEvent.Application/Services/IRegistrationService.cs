using StudentEvent.Application.DTOs.Registrations;
using StudentEvent.Domain.Enums;

namespace StudentEvent.Application.Services;

public interface IRegistrationService
{
    Task<RegistrationDto> RegisterAsync(Guid studentId, RegisterEventRequest request, CancellationToken cancellationToken = default);
    Task<RegistrationDto> CancelByEventAsync(Guid studentId, Guid eventId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<RegistrationDto>> GetMyRegistrationsAsync(Guid studentId, CancellationToken cancellationToken = default);
    Task<EventRegistrationsSummaryDto> GetEventRegistrationsAsync(
        Guid eventId,
        Guid actorUserId,
        UserRole actorRole,
        string? studentCodeSearch = null,
        CancellationToken cancellationToken = default);
}
