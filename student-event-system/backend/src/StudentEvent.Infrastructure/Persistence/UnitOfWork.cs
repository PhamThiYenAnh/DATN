using Microsoft.EntityFrameworkCore;
using Npgsql;
using StudentEvent.Domain.Exceptions;
using StudentEvent.Domain.Interfaces;

namespace StudentEvent.Infrastructure.Persistence;

public class UnitOfWork : IUnitOfWork
{
    private readonly StudentEventDbContext _context;

    public UnitOfWork(StudentEventDbContext context)
    {
        _context = context;
    }

    public async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        try
        {
            return await _context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            _context.ChangeTracker.Clear();
            throw new ConflictException(
                "Dữ liệu sự kiện vừa được cập nhật bởi yêu cầu khác. Vui lòng thử lại.",
                "CONCURRENCY_CONFLICT");
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException pgEx &&
                                           pgEx.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            _context.ChangeTracker.Clear();
            throw MapUniqueConstraintException(pgEx.ConstraintName);
        }
    }

    public async Task<TResult> ExecuteInTransactionAsync<TResult>(
        Func<CancellationToken, Task<TResult>> action,
        CancellationToken cancellationToken = default)
    {
        if (!_context.Database.IsRelational())
        {
            return await action(cancellationToken);
        }

        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);
            try
            {
                var result = await action(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return result;
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken);
                _context.ChangeTracker.Clear();
                throw;
            }
        });
    }

    public async Task ExecuteInTransactionAsync(
        Func<CancellationToken, Task> action,
        CancellationToken cancellationToken = default)
    {
        await ExecuteInTransactionAsync(async ct =>
        {
            await action(ct);
            return true;
        }, cancellationToken);
    }

    private static DomainException MapUniqueConstraintException(string? constraintName) =>
        constraintName switch
        {
            "UX_check_ins_event_device_fingerprint" => new ForbiddenException(
                "Thiết bị này đã được dùng để điểm danh cho một sinh viên khác tại sự kiện này. Vui lòng tới bàn lễ tân để Ban tổ chức quét mã vé trực tiếp nếu điện thoại của bạn gặp sự cố.",
                "DEVICE_ALREADY_USED_FOR_EVENT"),
            "UX_check_ins_registration_id" => new ConflictException(
                "Sinh viên đã thực hiện Check-in cho lượt đăng ký này trước đó.",
                "ALREADY_CHECKED_IN"),
            "UX_registrations_event_student_active" => new ConflictException(
                "Bạn đã đăng ký sự kiện này trước đó.",
                "ALREADY_REGISTERED"),
            "UX_feedbacks_registration_id" => new ConflictException(
                "Bạn đã gửi đánh giá cho sự kiện này trước đó.",
                "ALREADY_REVIEWED"),
            "UX_absence_appeals_registration_id" => new ConflictException(
                "Bạn đã gửi đơn giải trình cho lượt đăng ký này trước đó.",
                "APPEAL_ALREADY_EXISTS"),
            "UX_users_email" => new ConflictException(
                "Email đã tồn tại trong hệ thống.",
                "EMAIL_EXISTS"),
            "UX_users_student_code" => new ConflictException(
                "Mã số sinh viên đã tồn tại trong hệ thống.",
                "STUDENT_CODE_EXISTS"),
            "UX_registrations_ticket_code" or "UX_semesters_is_current_true" => new ConflictException(
                "Xung đột dữ liệu đồng thời. Vui lòng thử lại.",
                "CONCURRENCY_CONFLICT"),
            _ => new ConflictException(
                "Dữ liệu bị trùng lặp với bản ghi đã tồn tại trong hệ thống.",
                "DUPLICATE_RESOURCE")
        };
}
