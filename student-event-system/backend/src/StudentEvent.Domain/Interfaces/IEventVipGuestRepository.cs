using StudentEvent.Domain.Entities;

namespace StudentEvent.Domain.Interfaces;

public interface IEventVipGuestRepository : IRepository<EventVipGuest>
{
    Task<EventVipGuest?> GetByIdWithDetailsAsync(Guid id, CancellationToken cancellationToken = default);

    Task<EventVipGuest?> GetByTicketCodeAsync(string ticketCode, CancellationToken cancellationToken = default);

    Task<EventVipGuest?> FindMatchForCheckInAsync(
        Guid eventId,
        string query,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<EventVipGuest>> GetByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<int> CountActiveByEventIdAsync(
        Guid eventId,
        CancellationToken cancellationToken = default);

    Task<Dictionary<Guid, int>> CountActiveByEventIdsAsync(
        IReadOnlyCollection<Guid> eventIds,
        CancellationToken cancellationToken = default);
}
