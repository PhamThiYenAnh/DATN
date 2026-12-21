import { expect, test } from '@playwright/test';
import {
  createAndApproveActiveEventApi,
  getApiBaseUrl,
  registerFreshStudentApi,
  SEED_ACCOUNTS,
  uiLogin,
} from './helpers/api-helper';

test.describe('Per-Event Scoped Permissions + VIP Invitation Pass + Gate VIP Reception', () => {
  test('Chủ nhiệm phân quyền Lễ tân VIP cô lập cho Sự kiện 1 -> Nhân sự tạo Thiệp VIP -> Xem công khai /vip-ticket/:code -> Quét đón VIP tại /scanner', async ({
    browser,
    request,
  }) => {
    // Tạo 2 sự kiện tách biệt có quỹ ghế VIP = 10
    const { event: event1 } = await createAndApproveActiveEventApi(request, '[E2E VIP-PERM-1]', {
      vipCapacity: 10,
    });
    const { event: event2 } = await createAndApproveActiveEventApi(request, '[E2E VIP-PERM-2]', {
      vipCapacity: 10,
    });

    // Tạo một tài khoản sinh viên mới để cấp quyền Lễ tân VIP CHỈ trên Sự kiện 1
    const helper = await registerFreshStudentApi(request, 'VIPHLP');

    const managerContext = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      locale: 'vi-VN',
    });
    const helperContext = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      locale: 'vi-VN',
    });
    const anonymousContext = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      locale: 'vi-VN',
    });
    const scannerContext = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      locale: 'vi-VN',
    });

    const managerPage = await managerContext.newPage();
    const helperPage = await helperContext.newPage();
    const anonymousPage = await anonymousContext.newPage();
    const scannerPage = await scannerContext.newPage();

    try {
      // BƯỚC 1: CHỦ NHIỆM MỞ TAB "PHÂN QUYỀN SỰ KIỆN" CỦA SỰ KIỆN 1 VÀ GIAO GÓI "LỄ TÂN ĐÓN VIP" CHO HELPER
      await uiLogin(managerPage, SEED_ACCOUNTS.manager.email, SEED_ACCOUNTS.manager.password);
      await expect(managerPage).toHaveURL(/\/manager/, { timeout: 15_000 });

      await managerPage.goto(`/manager/events/${event1.id}/registrations`);
      await expect(managerPage.getByRole('button', { name: /Phân quyền Sự kiện/i })).toBeVisible({
        timeout: 15_000,
      });
      await managerPage.getByRole('button', { name: /Phân quyền Sự kiện/i }).click();

      const searchInput = managerPage.locator('#event-perm-user-search');
      await expect(searchInput).toBeVisible({ timeout: 15_000 });
      await searchInput.fill(helper.code);

      const lookupCandidate = managerPage.getByRole('button', { name: new RegExp(helper.code, 'i') }).first();
      await expect(lookupCandidate).toBeVisible({ timeout: 15_000 });
      await lookupCandidate.click();

      // Chọn gói 1 chạm "Lễ tân Đón VIP" (ManageVip + OperateScanner)
      await managerPage.getByRole('button', { name: /Lễ tân Đón VIP/i }).click();
      await managerPage.getByRole('button', { name: /Cấp quyền cho nhân sự/i }).click();

      await expect(managerPage.getByText(helper.fullName).first()).toBeVisible({ timeout: 15_000 });

      // Kiểm chứng cô lập theo sự kiện: Helper bị chặn 403 trên Sự kiện 2
      const forbiddenEvent2Res = await request.get(`${getApiBaseUrl()}/api/events/${event2.id}/vip-guests`, {
        headers: { Authorization: `Bearer ${helper.auth.accessToken}` },
      });
      expect(forbiddenEvent2Res.status()).toBe(403);

      // BƯỚC 2: HELPER ĐĂNG NHẬP -> VÀO "SỰ KIỆN ĐƯỢC PHÂN QUYỀN" -> TẠO THIỆP MỜI KHÁCH VIP TRÊN SỰ KIỆN 1
      await uiLogin(helperPage, helper.code, helper.password);
      await expect(helperPage).toHaveURL(/\/events/, { timeout: 15_000 });

      await helperPage.goto('/scoped-events');
      await expect(helperPage.getByRole('heading', { name: /Sự kiện được phân quyền/i })).toBeVisible({
        timeout: 15_000,
      });
      await expect(helperPage.getByText(event1.title)).toBeVisible({ timeout: 15_000 });
      await expect(helperPage.getByText(event2.title)).toHaveCount(0);

      const scopedCard = helperPage
        .locator('div')
        .filter({ hasText: event1.title })
        .filter({ has: helperPage.getByRole('link', { name: /Trung tâm Điều hành/i }) })
        .first();
      await scopedCard.getByRole('link', { name: /Trung tâm Điều hành/i }).click();
      await expect(helperPage).toHaveURL(new RegExp(`/scoped-events/${event1.id}/manage`), {
        timeout: 15_000,
      });

      // Helper có quyền ManageVip nhưng KHÔNG có ManagePermissions
      const vipTabBtn = helperPage.getByRole('button', { name: /Khách VIP & Đại biểu/i });
      await expect(vipTabBtn).toBeVisible({ timeout: 15_000 });
      await expect(helperPage.getByRole('button', { name: /Phân quyền Sự kiện/i })).toHaveCount(0);
      await vipTabBtn.click();

      await helperPage.getByRole('button', { name: /Tạo Thiệp mời Khách VIP/i }).click();
      const vipDialog = helperPage.getByRole('dialog', { name: /Tạo Thiệp mời Khách VIP/i });
      await expect(vipDialog).toBeVisible();

      const vipName = 'PGS.TS. Nguyễn Minh Quân E2E';
      const vipTitle = 'Phó Hiệu trưởng Trường ĐH Đại Nam';
      const vipSeat = 'VIP-A09';
      const vipNote = 'Đón tại sảnh GD1, dẫn vào bàn Đại biểu hàng 1';

      await vipDialog.locator('input[placeholder*="Phạm Văn Hồng"]').fill(vipName);
      await vipDialog.locator('input[placeholder*="FPT Software"]').fill(vipTitle);
      await vipDialog.locator('input[placeholder="VIP-A01"]').fill(vipSeat);
      await vipDialog.locator('textarea').fill(vipNote);

      await vipDialog.getByRole('button', { name: /Phát hành Thiệp mời VIP/i }).click();
      await expect(vipDialog).toBeHidden({ timeout: 15_000 });

      const vipCodeLocator = helperPage
        .locator('td')
        .filter({ hasText: /DNU-VIP-[A-Z0-9-]+/i })
        .first();
      await expect(vipCodeLocator).toBeVisible({ timeout: 15_000 });
      const vipCellText = (await vipCodeLocator.textContent()) || '';
      const matchedCode = vipCellText.match(/DNU-VIP-[A-Z0-9-]+/i)?.[0] || '';
      expect(matchedCode).toMatch(/^DNU-VIP-[A-Z0-9-]+$/i);

      // BƯỚC 3: MỞ TRANG THIỆP MỜI CÔNG KHAI /vip-ticket/:code KHÔNG CẦN ĐĂNG NHẬP
      await anonymousPage.goto(`/vip-ticket/${encodeURIComponent(matchedCode)}`);
      await expect(anonymousPage).toHaveURL(new RegExp(`/vip-ticket/${matchedCode}`), {
        timeout: 15_000,
      });
      await expect(anonymousPage.getByRole('heading', { name: vipName })).toBeVisible({
        timeout: 15_000,
      });
      await expect(anonymousPage.getByText(vipTitle).first()).toBeVisible();
      await expect(anonymousPage.getByText(new RegExp(vipSeat, 'i')).first()).toBeVisible();
      await expect(anonymousPage.getByText(matchedCode).first()).toBeVisible();
      await expect(anonymousPage.getByText(event1.title).first()).toBeVisible();
      await expect(anonymousPage.locator('svg').first()).toBeVisible();

      // BƯỚC 4: NGƯỜI SOÁT VÉ TẠI /scanner QUÉT MÃ DNU-VIP-... -> HIỂN THỊ THẺ CHÀO ĐÓN VIP & XÁC NHẬN QUA CỔNG
      await uiLogin(scannerPage, SEED_ACCOUNTS.scanner.email, SEED_ACCOUNTS.scanner.password);
      await expect(scannerPage).toHaveURL(/\/scanner/, { timeout: 15_000 });

      const eventSelect = scannerPage.locator('#scanner-event-select');
      await expect(eventSelect).toBeVisible({ timeout: 15_000 });
      await expect(eventSelect.locator(`option[value="${event1.id}"]`)).toHaveCount(1, {
        timeout: 15_000,
      });
      await eventSelect.selectOption(event1.id);

      await scannerPage.locator('#scanner-ticket-input').fill(matchedCode);
      await scannerPage.getByRole('button', { name: /Kiểm tra vé/i }).click();

      await expect(scannerPage.getByText(/CHÀO ĐÓN ĐẠI BIỂU \/ KHÁCH MỜI VIP/i)).toBeVisible({
        timeout: 15_000,
      });
      await expect(scannerPage.getByText(vipName).first()).toBeVisible();
      await expect(scannerPage.getByText(vipTitle).first()).toBeVisible();
      await expect(scannerPage.getByText(new RegExp(`GHẾ ${vipSeat}`, 'i')).first()).toBeVisible();
      await expect(scannerPage.getByText(vipNote).first()).toBeVisible();

      await scannerPage.getByRole('button', { name: /Xác nhận Cho Qua Cổng/i }).click();
      await expect(scannerPage.getByText(/Đã lưu thành công/i).first()).toBeVisible({
        timeout: 15_000,
      });

      // Xác nhận trạng thái trên Thiệp mời công khai đã chuyển sang Đã đón tiếp
      await anonymousPage.reload();
      await expect(anonymousPage.getByText(/Đã đón tiếp điểm danh tại sự kiện/i)).toBeVisible({
        timeout: 15_000,
      });
    } finally {
      await managerContext.close();
      await helperContext.close();
      await anonymousContext.close();
      await scannerContext.close();
    }
  });
});
