using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface ICatalogService
{
    Task<IReadOnlyList<DrlCategoryDto>> GetDrlCategoriesAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<FacultyDto>> GetFacultiesAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<OrganizationDto>> GetOrganizationsAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<NotificationDto>> GetMyNotificationsAsync(Guid userId, CancellationToken cancellationToken = default);
    Task MarkNotificationReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default);
    Task MarkAllNotificationsReadAsync(Guid userId, CancellationToken cancellationToken = default);
}

public class CatalogService : ICatalogService
{
    private readonly IRepository<DrlCategory> _drlCategoryRepository;
    private readonly IRepository<Faculty> _facultyRepository;
    private readonly IRepository<Organization> _organizationRepository;
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;

    public CatalogService(
        IRepository<DrlCategory> drlCategoryRepository,
        IRepository<Faculty> facultyRepository,
        IRepository<Organization> organizationRepository,
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork)
    {
        _drlCategoryRepository = drlCategoryRepository;
        _facultyRepository = facultyRepository;
        _organizationRepository = organizationRepository;
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
    }

    public async Task<IReadOnlyList<DrlCategoryDto>> GetDrlCategoriesAsync(CancellationToken cancellationToken = default)
    {
        var items = await _drlCategoryRepository.ListAllAsync(cancellationToken);
        return items
            .OrderBy(c => c.Code)
            .Select(c => new DrlCategoryDto(c.Id, c.Code, c.Name, c.Description, c.MaxPoints))
            .ToList();
    }

    public async Task<IReadOnlyList<FacultyDto>> GetFacultiesAsync(CancellationToken cancellationToken = default)
    {
        var items = await _facultyRepository.ListAllAsync(cancellationToken);
        return items
            .OrderBy(f => f.Code)
            .Select(f => new FacultyDto(f.Id, f.Code, f.Name, f.Description))
            .ToList();
    }

    public async Task<IReadOnlyList<OrganizationDto>> GetOrganizationsAsync(CancellationToken cancellationToken = default)
    {
        var items = await _organizationRepository.ListAllAsync(cancellationToken);
        return items
            .Where(o => o.IsActive)
            .OrderBy(o => o.Name)
            .Select(o => new OrganizationDto(o.Id, o.Code, o.Name, o.Description, o.FacultyId))
            .ToList();
    }

    public async Task<IReadOnlyList<NotificationDto>> GetMyNotificationsAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var items = await _notificationRepository.GetByUserIdAsync(userId, 50, cancellationToken);
        return items
            .Select(n => new NotificationDto(n.Id, n.Title, n.Content, n.Type, n.IsRead, n.ReferenceUrl, n.CreatedAt))
            .ToList();
    }

    public async Task MarkNotificationReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default)
    {
        var notif = await _notificationRepository.GetByIdAsync(notificationId, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy thông báo.", "NOTIFICATION_NOT_FOUND");

        if (notif.UserId != userId)
        {
            throw new ForbiddenException("Bạn không có quyền truy cập thông báo này.");
        }

        notif.IsRead = true;
        _notificationRepository.Update(notif);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    public async Task MarkAllNotificationsReadAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        await _notificationRepository.MarkAllReadAsync(userId, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }
}
