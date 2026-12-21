using FluentValidation;
using StudentEvent.Application.Common;
using StudentEvent.Application.DTOs.Admin;
using StudentEvent.Application.DTOs.Catalog;
using StudentEvent.Domain.Entities;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Application.Services;

public interface IAdminMasterDataService
{
    // Faculties / University Units
    Task<IReadOnlyList<FacultyDto>> GetFacultiesAsync(CancellationToken cancellationToken = default);
    Task<FacultyDto> CreateFacultyAsync(CreateFacultyRequest request, CancellationToken cancellationToken = default);
    Task<FacultyDto> UpdateFacultyAsync(Guid id, UpdateFacultyRequest request, CancellationToken cancellationToken = default);
    Task<FacultyDto> ToggleFacultyStatusAsync(Guid id, ToggleFacultyStatusRequest request, CancellationToken cancellationToken = default);
    Task DeleteFacultyAsync(Guid id, CancellationToken cancellationToken = default);

    // DRL Categories
    Task<IReadOnlyList<DrlCategoryDto>> GetDrlCategoriesAsync(CancellationToken cancellationToken = default);
    Task<DrlCategoryDto> CreateDrlCategoryAsync(CreateDrlCategoryRequest request, CancellationToken cancellationToken = default);
    Task<DrlCategoryDto> UpdateDrlCategoryAsync(Guid id, UpdateDrlCategoryRequest request, CancellationToken cancellationToken = default);
    Task DeleteDrlCategoryAsync(Guid id, CancellationToken cancellationToken = default);

    // Semesters
    Task<IReadOnlyList<SemesterDto>> GetSemestersAsync(CancellationToken cancellationToken = default);
    Task<SemesterDto> CreateSemesterAsync(CreateSemesterRequest request, CancellationToken cancellationToken = default);
    Task<SemesterDto> UpdateSemesterAsync(Guid id, UpdateSemesterRequest request, CancellationToken cancellationToken = default);
    Task<SemesterDto> SetCurrentSemesterAsync(Guid id, CancellationToken cancellationToken = default);
    Task<SemesterDto> ToggleSemesterLockAsync(Guid id, ToggleSemesterLockRequest request, CancellationToken cancellationToken = default);
}

public class AdminMasterDataService : IAdminMasterDataService
{
    private readonly IFacultyRepository _facultyRepository;
    private readonly IDrlCategoryRepository _drlCategoryRepository;
    private readonly ISemesterRepository _semesterRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IDateTimeProvider _clock;
    private readonly IValidator<CreateFacultyRequest> _createFacultyValidator;
    private readonly IValidator<UpdateFacultyRequest> _updateFacultyValidator;
    private readonly IValidator<CreateDrlCategoryRequest> _createDrlValidator;
    private readonly IValidator<UpdateDrlCategoryRequest> _updateDrlValidator;
    private readonly IValidator<CreateSemesterRequest> _createSemesterValidator;
    private readonly IValidator<UpdateSemesterRequest> _updateSemesterValidator;

    public AdminMasterDataService(
        IFacultyRepository facultyRepository,
        IDrlCategoryRepository drlCategoryRepository,
        ISemesterRepository semesterRepository,
        IUnitOfWork unitOfWork,
        IDateTimeProvider clock,
        IValidator<CreateFacultyRequest> createFacultyValidator,
        IValidator<UpdateFacultyRequest> updateFacultyValidator,
        IValidator<CreateDrlCategoryRequest> createDrlValidator,
        IValidator<UpdateDrlCategoryRequest> updateDrlValidator,
        IValidator<CreateSemesterRequest> createSemesterValidator,
        IValidator<UpdateSemesterRequest> updateSemesterValidator)
    {
        _facultyRepository = facultyRepository;
        _drlCategoryRepository = drlCategoryRepository;
        _semesterRepository = semesterRepository;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _createFacultyValidator = createFacultyValidator;
        _updateFacultyValidator = updateFacultyValidator;
        _createDrlValidator = createDrlValidator;
        _updateDrlValidator = updateDrlValidator;
        _createSemesterValidator = createSemesterValidator;
        _updateSemesterValidator = updateSemesterValidator;
    }

    // --- Faculties / Units ---

    public async Task<IReadOnlyList<FacultyDto>> GetFacultiesAsync(CancellationToken cancellationToken = default)
    {
        var list = await _facultyRepository.ListAllAsync(cancellationToken);
        return list
            .OrderBy(f => f.Code)
            .Select(MapFaculty)
            .ToList();
    }

    public async Task<FacultyDto> CreateFacultyAsync(CreateFacultyRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createFacultyValidator, request, cancellationToken);
        var code = request.Code.Trim().ToUpperInvariant();

        if (await _facultyRepository.ExistsByCodeAsync(code, null, cancellationToken))
        {
            throw new ConflictException($"Mã Khoa / Đơn vị '{code}' đã tồn tại.", "FACULTY_CODE_EXISTS");
        }

        var entity = new Faculty
        {
            Code = code,
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            ContactEmail = string.IsNullOrWhiteSpace(request.ContactEmail) ? null : request.ContactEmail.Trim().ToLowerInvariant(),
            IsActive = true,
            CreatedAt = _clock.UtcNow
        };

        await _facultyRepository.AddAsync(entity, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return MapFaculty(entity);
    }

    public async Task<FacultyDto> UpdateFacultyAsync(Guid id, UpdateFacultyRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateFacultyValidator, request, cancellationToken);

        var entity = await _facultyRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị.", "FACULTY_NOT_FOUND");

        var code = request.Code.Trim().ToUpperInvariant();
        if (await _facultyRepository.ExistsByCodeAsync(code, id, cancellationToken))
        {
            throw new ConflictException($"Mã Khoa / Đơn vị '{code}' đã tồn tại.", "FACULTY_CODE_EXISTS");
        }

        entity.Code = code;
        entity.Name = request.Name.Trim();
        entity.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        entity.ContactEmail = string.IsNullOrWhiteSpace(request.ContactEmail) ? null : request.ContactEmail.Trim().ToLowerInvariant();
        entity.IsActive = request.IsActive;
        entity.UpdatedAt = _clock.UtcNow;

        _facultyRepository.Update(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return MapFaculty(entity);
    }

    public async Task<FacultyDto> ToggleFacultyStatusAsync(
        Guid id,
        ToggleFacultyStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var entity = await _facultyRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị.", "FACULTY_NOT_FOUND");

        entity.IsActive = request.IsActive;
        entity.UpdatedAt = _clock.UtcNow;
        _facultyRepository.Update(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return MapFaculty(entity);
    }

    public async Task DeleteFacultyAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var entity = await _facultyRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy Khoa / Đơn vị.", "FACULTY_NOT_FOUND");

        if (await _facultyRepository.HasDependenciesAsync(id, cancellationToken))
        {
            throw new ConflictException(
                "Không thể xóa Khoa / Đơn vị vì đang có tài khoản hoặc sự kiện trực thuộc.",
                "FACULTY_IN_USE");
        }

        _facultyRepository.Remove(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    // --- DRL Categories ---

    public async Task<IReadOnlyList<DrlCategoryDto>> GetDrlCategoriesAsync(CancellationToken cancellationToken = default)
    {
        var list = await _drlCategoryRepository.ListAllAsync(cancellationToken);
        return list
            .OrderBy(c => c.Code)
            .Select(c => new DrlCategoryDto(c.Id, c.Code, c.Name, c.Description, c.MaxPoints))
            .ToList();
    }

    public async Task<DrlCategoryDto> CreateDrlCategoryAsync(CreateDrlCategoryRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createDrlValidator, request, cancellationToken);
        var code = request.Code.Trim().ToUpperInvariant();

        if (await _drlCategoryRepository.ExistsByCodeAsync(code, null, cancellationToken))
        {
            throw new ConflictException($"Mã tiêu chí ĐRL '{code}' đã tồn tại.", "DRL_CATEGORY_CODE_EXISTS");
        }

        var entity = new DrlCategory
        {
            Code = code,
            Name = request.Name.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            MaxPoints = request.MaxPoints,
            CreatedAt = _clock.UtcNow
        };

        await _drlCategoryRepository.AddAsync(entity, cancellationToken);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return new DrlCategoryDto(entity.Id, entity.Code, entity.Name, entity.Description, entity.MaxPoints);
    }

    public async Task<DrlCategoryDto> UpdateDrlCategoryAsync(Guid id, UpdateDrlCategoryRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateDrlValidator, request, cancellationToken);

        var entity = await _drlCategoryRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tiêu chí ĐRL.", "DRL_CATEGORY_NOT_FOUND");

        var code = request.Code.Trim().ToUpperInvariant();
        if (await _drlCategoryRepository.ExistsByCodeAsync(code, id, cancellationToken))
        {
            throw new ConflictException($"Mã tiêu chí ĐRL '{code}' đã tồn tại.", "DRL_CATEGORY_CODE_EXISTS");
        }

        entity.Code = code;
        entity.Name = request.Name.Trim();
        entity.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        entity.MaxPoints = request.MaxPoints;
        entity.UpdatedAt = _clock.UtcNow;

        _drlCategoryRepository.Update(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return new DrlCategoryDto(entity.Id, entity.Code, entity.Name, entity.Description, entity.MaxPoints);
    }

    public async Task DeleteDrlCategoryAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var entity = await _drlCategoryRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy tiêu chí ĐRL.", "DRL_CATEGORY_NOT_FOUND");

        if (await _drlCategoryRepository.HasEventsAsync(id, cancellationToken))
        {
            throw new ConflictException(
                "Không thể xóa tiêu chí ĐRL vì đã có sự kiện sử dụng tiêu chí này.",
                "DRL_CATEGORY_IN_USE");
        }

        _drlCategoryRepository.Remove(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
    }

    // --- Semesters ---

    public async Task<IReadOnlyList<SemesterDto>> GetSemestersAsync(CancellationToken cancellationToken = default)
    {
        var list = await _semesterRepository.ListAllOrderedAsync(cancellationToken);
        return list.Select(MapSemester).ToList();
    }

    public async Task<SemesterDto> CreateSemesterAsync(CreateSemesterRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createSemesterValidator, request, cancellationToken);
        var code = request.Code.Trim().ToUpperInvariant();

        if (await _semesterRepository.ExistsByCodeAsync(code, null, cancellationToken))
        {
            throw new ConflictException($"Mã học kỳ '{code}' đã tồn tại.", "SEMESTER_CODE_EXISTS");
        }

        var created = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            if (request.IsCurrent)
            {
                await _semesterRepository.ClearCurrentFlagAsync(null, ct);
                await _unitOfWork.SaveChangesAsync(ct);
            }

            var entity = new Semester
            {
                Code = code,
                Name = request.Name.Trim(),
                StartDate = request.StartDate.ToUniversalTime(),
                EndDate = request.EndDate.ToUniversalTime(),
                IsCurrent = request.IsCurrent,
                IsLocked = false,
                CreatedAt = _clock.UtcNow
            };

            await _semesterRepository.AddAsync(entity, ct);
            await _unitOfWork.SaveChangesAsync(ct);
            return entity;
        }, cancellationToken);

        return MapSemester(created);
    }

    public async Task<SemesterDto> UpdateSemesterAsync(Guid id, UpdateSemesterRequest request, CancellationToken cancellationToken = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateSemesterValidator, request, cancellationToken);

        var entity = await _semesterRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy học kỳ.", "SEMESTER_NOT_FOUND");

        var code = request.Code.Trim().ToUpperInvariant();
        if (await _semesterRepository.ExistsByCodeAsync(code, id, cancellationToken))
        {
            throw new ConflictException($"Mã học kỳ '{code}' đã tồn tại.", "SEMESTER_CODE_EXISTS");
        }

        entity.Code = code;
        entity.Name = request.Name.Trim();
        entity.StartDate = request.StartDate.ToUniversalTime();
        entity.EndDate = request.EndDate.ToUniversalTime();
        entity.UpdatedAt = _clock.UtcNow;

        _semesterRepository.Update(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return MapSemester(entity);
    }

    public async Task<SemesterDto> SetCurrentSemesterAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var updated = await _unitOfWork.ExecuteInTransactionAsync(async ct =>
        {
            var entity = await _semesterRepository.GetByIdAsync(id, ct)
                ?? throw new NotFoundException("Không tìm thấy học kỳ.", "SEMESTER_NOT_FOUND");

            if (!entity.IsCurrent)
            {
                await _semesterRepository.ClearCurrentFlagAsync(id, ct);
                await _unitOfWork.SaveChangesAsync(ct);

                entity.IsCurrent = true;
                entity.UpdatedAt = _clock.UtcNow;
                _semesterRepository.Update(entity);
                await _unitOfWork.SaveChangesAsync(ct);
            }

            return entity;
        }, cancellationToken);

        return MapSemester(updated);
    }

    public async Task<SemesterDto> ToggleSemesterLockAsync(
        Guid id,
        ToggleSemesterLockRequest request,
        CancellationToken cancellationToken = default)
    {
        var entity = await _semesterRepository.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("Không tìm thấy học kỳ.", "SEMESTER_NOT_FOUND");

        entity.IsLocked = request.IsLocked;
        entity.UpdatedAt = _clock.UtcNow;
        _semesterRepository.Update(entity);
        await _unitOfWork.SaveChangesAsync(cancellationToken);
        return MapSemester(entity);
    }

    private static FacultyDto MapFaculty(Faculty f) => new(
        f.Id,
        f.Code,
        f.Name,
        f.Description,
        f.ContactEmail,
        f.IsActive);

    private static SemesterDto MapSemester(Semester s) => new(
        s.Id,
        s.Code,
        s.Name,
        s.StartDate,
        s.EndDate,
        s.IsCurrent,
        s.IsLocked);
}
