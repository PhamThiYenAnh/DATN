import { expect, test } from '@playwright/test';
import { registerFreshStudentApi, SEED_ACCOUNTS, uiLogin } from './helpers/api-helper';

test.describe('Authentication, Login-First Entry & 4-Role Guard', () => {
  test('Login-First chuyển hướng / -> /login -> đăng nhập Sinh viên vào /events & chặn truy cập trái phép vào /admin, /manager, /scanner', async ({
    page,
    request,
  }) => {
    const student = await registerFreshStudentApi(request, 'REDIR');

    // 1. Login-First: truy cập "/" khi chưa đăng nhập chuyển thẳng sang "/login"
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(/DNU UniEvent/i).first()).toBeVisible();

    // 2. Đăng nhập bằng MSSV sinh viên mới -> điều hướng vào cổng Sinh viên "/events"
    await uiLogin(page, student.code, student.password);
    await expect(page).toHaveURL(/\/events/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /Khám phá sự kiện/i }).first()).toBeVisible();

    // 3. Kiểm chứng RoleGuard: Sinh viên không vào được /admin/approvals, /manager/events, /scanner
    for (const protectedPath of ['/admin/approvals', '/manager/events', '/scanner']) {
      await page.goto(protectedPath);
      await expect(page).not.toHaveURL(new RegExp(`${protectedPath}$`));
    }
  });

  test('Người Soát Vé đăng nhập vào thẳng /scanner và bị chặn truy cập /admin', async ({ page }) => {
    await uiLogin(page, SEED_ACCOUNTS.scanner.email, SEED_ACCOUNTS.scanner.password);
    await expect(page).toHaveURL(/\/scanner/, { timeout: 15_000 });
    await page.goto('/admin/users');
    await expect(page).not.toHaveURL(/\/admin\/users$/);
  });
});
