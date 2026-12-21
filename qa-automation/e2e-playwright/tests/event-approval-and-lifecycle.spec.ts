import { expect, test } from '@playwright/test';
import { SEED_ACCOUNTS, uiLogin } from './helpers/api-helper';

test.describe('4-Role Event Lifecycle (EventManager -> Admin Approve -> Student Portal)', () => {
  test('Chủ nhiệm Sự kiện tạo đề xuất -> Admin xem chi tiết & phê duyệt -> hiển thị trên cổng Sinh viên DNU', async ({
    browser,
  }) => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const eventTitle = `[E2E DNU ${uniqueSuffix}] Hội thảo AI & Kỹ nghệ Phần mềm`;
    const eventLocation = `Hội trường GD1 — Số 1 Phố Xốm (${uniqueSuffix})`;

    // BƯỚC 1: CHỦ NHIỆM SỰ KIỆN TẠO ĐỀ XUẤT (PENDING)
    const managerContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const managerPage = await managerContext.newPage();

    await uiLogin(managerPage, SEED_ACCOUNTS.manager.email, SEED_ACCOUNTS.manager.password);
    await expect(managerPage).toHaveURL(/\/manager/, { timeout: 15_000 });

    await managerPage.goto('/manager/events');
    await expect(
      managerPage.getByRole('button', { name: /Đề xuất sự kiện mới|Tạo & Phân công sự kiện/i })
    ).toBeVisible();
    await managerPage
      .getByRole('button', { name: /Đề xuất sự kiện mới|Tạo & Phân công sự kiện/i })
      .click();

    const createDialog = managerPage.getByRole('dialog');
    await expect(createDialog).toBeVisible();

    await createDialog.locator('input[type="text"]').nth(0).fill(eventTitle);
    await createDialog
      .locator('textarea')
      .first()
      .fill('Đề xuất kiểm thử E2E vòng đời phê duyệt 4 vai trò tại Trường Đại học Đại Nam.');
    await createDialog.locator('input[type="text"]').nth(1).fill(eventLocation);

    await createDialog
      .getByRole('button', { name: /Gửi đề xuất phê duyệt|Tạo & Công bố ngay/i })
      .click();
    await expect(createDialog).toBeHidden({ timeout: 15_000 });
    await expect(managerPage.getByText(eventTitle)).toBeVisible({ timeout: 15_000 });
    await managerContext.close();

    // BƯỚC 2: ADMIN PHÒNG CTSV XEM CHI TIẾT & PHÊ DUYỆT
    const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminPage = await adminContext.newPage();

    await uiLogin(adminPage, SEED_ACCOUNTS.admin.email, SEED_ACCOUNTS.admin.password);
    await expect(adminPage).toHaveURL(/\/admin/, { timeout: 15_000 });

    await adminPage.goto('/admin/approvals');
    const pendingTitleButton = adminPage.getByRole('button', { name: eventTitle });
    await expect(pendingTitleButton).toBeVisible({ timeout: 15_000 });

    const pendingCard = pendingTitleButton.locator('xpath=ancestor::div[contains(@class, "rounded")][1]');
    await pendingCard.getByRole('button', { name: /Xem chi tiết đề xuất/i }).click();

    const detailDrawer = adminPage.getByRole('dialog', { name: /Chi tiết đề xuất sự kiện/i });
    await expect(detailDrawer).toBeVisible();
    await expect(detailDrawer).toContainText(eventTitle);

    await detailDrawer.getByRole('button', { name: /Phê duyệt sự kiện/i }).click();
    await adminPage.getByRole('button', { name: /Phê duyệt ngay/i }).click();
    await expect(detailDrawer).toBeHidden({ timeout: 15_000 });
    await adminContext.close();

    // BƯỚC 3: SINH VIÊN TÌM & XEM SỰ KIỆN ĐÃ DUYỆT TRÊN CỔNG DNU
    const studentContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const studentPage = await studentContext.newPage();

    await uiLogin(studentPage, SEED_ACCOUNTS.student.email, SEED_ACCOUNTS.student.password);
    await expect(studentPage).toHaveURL(/\/events/, { timeout: 15_000 });

    const searchInput = studentPage.locator('input[placeholder*="Tìm"]').last();
    await searchInput.fill(uniqueSuffix);

    const eventLink = studentPage.locator('a[href^="/events/"]').filter({ hasText: eventTitle }).first();
    await expect(eventLink).toBeVisible({ timeout: 15_000 });
    await eventLink.click();

    await expect(studentPage).toHaveURL(/\/events\/[0-9a-f-]+$/i);
    await expect(studentPage.getByRole('heading', { name: eventTitle })).toBeVisible();
    await expect(studentPage.getByText(eventLocation).first()).toBeVisible();
    await studentContext.close();
  });
});
