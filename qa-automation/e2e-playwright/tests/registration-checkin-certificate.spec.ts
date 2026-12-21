import { devices, expect, test } from '@playwright/test';
import { HALL_GEOLOCATION } from '../playwright.config';
import {
  createAndApproveActiveEventApi,
  markEventEndedApi,
  registerFreshStudentApi,
  SEED_ACCOUNTS,
  uiLogin,
} from './helpers/api-helper';

test.describe('4-Role E2E Journey: Student Register -> TicketScanner Inspect & Check-In -> Feedback -> PDF & Public Verify', () => {
  test('Sinh viên đăng ký vé QR -> Người Soát Vé kiểm tra vé & xác nhận Check-in -> Khảo sát -> Tải PDF & xác thực công khai /verify/:code', async ({
    browser,
    request,
  }) => {
    const { event, adminToken } = await createAndApproveActiveEventApi(request, '[E2E 4-Role]');
    const student = await registerFreshStudentApi(request, 'CERT');

    const { defaultBrowserType: _ignored, ...iphone13Options } = devices['iPhone 13'];
    const studentContext = await browser.newContext({
      ...iphone13Options,
      permissions: ['geolocation'],
      geolocation: HALL_GEOLOCATION,
      locale: 'vi-VN',
      acceptDownloads: true,
    });
    const studentPage = await studentContext.newPage();

    const scannerContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      locale: 'vi-VN',
    });
    const scannerPage = await scannerContext.newPage();

    try {
      // BƯỚC 1: SINH VIÊN ĐĂNG KÝ SỰ KIỆN & LẤY MÃ VÉ DNU-...
      await uiLogin(studentPage, student.code, student.password);
      await expect(studentPage).toHaveURL(/\/events/, { timeout: 15_000 });

      await studentPage.goto(`/events/${event.id}`);
      await expect(studentPage.getByRole('heading', { name: event.title })).toBeVisible();
      await studentPage.getByRole('button', { name: /Đăng ký tham gia/i }).click();
      await expect(studentPage.getByText(/Trạng thái của bạn:\s*(Đã xác nhận|Confirmed)/i)).toBeVisible({
        timeout: 15_000,
      });

      await studentPage.getByRole('button', { name: /Xem vé QR/i }).click();
      const ticketText = studentPage.locator('p, span, code, div').filter({ hasText: /^DNU-\d{6}-[A-F0-9]+$/i }).first();
      await expect(ticketText).toBeVisible({ timeout: 10_000 });
      const ticketCode = (await ticketText.textContent())?.trim() || '';
      expect(ticketCode).toMatch(/^DNU-\d{6}-[A-F0-9]+$/i);
      await studentPage.getByRole('button', { name: /Đóng/i }).first().click();

      // BƯỚC 2: NGƯỜI SOÁT VÉ KIỂM TRA THÔNG TIN SINH VIÊN & XÁC NHẬN CHECK-IN TẠI /scanner
      await uiLogin(scannerPage, SEED_ACCOUNTS.scanner.email, SEED_ACCOUNTS.scanner.password);
      await expect(scannerPage).toHaveURL(/\/scanner/, { timeout: 15_000 });

      const eventSelect = scannerPage.locator('#scanner-event-select');
      await expect(eventSelect).toBeVisible({ timeout: 15_000 });
      await expect(eventSelect.locator(`option[value="${event.id}"]`)).toHaveCount(1, {
        timeout: 15_000,
      });
      await eventSelect.selectOption(event.id);
      await expect(eventSelect).toHaveValue(event.id);

      const codeInput = scannerPage.locator('#scanner-ticket-input');
      await codeInput.fill(ticketCode);
      await scannerPage.getByRole('button', { name: /Kiểm tra vé/i }).click();

      await expect(scannerPage.getByText(student.fullName)).toBeVisible({ timeout: 15_000 });
      await expect(scannerPage.getByText(/VÉ HỢP LỆ|Đủ điều kiện/i).first()).toBeVisible();

      await scannerPage.getByRole('button', { name: /Xác nhận Cho Qua Cổng|Xác nhận Check-in/i }).click();
      await expect(scannerPage.getByText(/Thành công|Hoàn thành|Đã Check-in|Attended/i).first()).toBeVisible({
        timeout: 15_000,
      });

      // BƯỚC 3: HOÀN THÀNH KHẢO SÁT -> MỞ KHÓA CHỨNG NHẬN PDF
      await markEventEndedApi(request, adminToken, event);

      await studentPage.goto('/student/registrations');
      await studentPage.getByRole('button', { name: /Lịch sử/i }).click();

      const attendedCard = studentPage
        .locator('div')
        .filter({ hasText: event.title })
        .filter({ has: studentPage.getByRole('button', { name: /Đánh giá & Nhận chứng nhận/i }) })
        .first();
      await expect(attendedCard).toBeVisible({ timeout: 15_000 });
      await attendedCard.getByRole('button', { name: /Đánh giá & Nhận chứng nhận/i }).click();

      await expect(studentPage.getByRole('heading', { name: /Đánh giá & Nhận Chứng nhận/i })).toBeVisible();
      await studentPage
        .locator('textarea')
        .first()
        .fill('Sự kiện Đại học Đại Nam tổ chức bài bản, chuyên nghiệp và ý nghĩa!');
      await studentPage.getByRole('button', { name: /Gửi đánh giá & Mở khóa PDF/i }).click();
      await expect(
        studentPage.getByRole('heading', { name: /Đánh giá & Nhận Chứng nhận/i })
      ).toBeHidden({ timeout: 15_000 });

      // BƯỚC 4: TẢI PDF CHỨNG NHẬN & XÁC THỰC CÔNG KHAI TẠI /verify/:code
      await studentPage.goto('/student/certificates');
      const certCard = studentPage
        .locator('div')
        .filter({ hasText: event.title })
        .filter({ has: studentPage.getByRole('button', { name: /Tải chứng nhận PDF/i }) })
        .first();
      await expect(certCard).toBeVisible({ timeout: 15_000 });

      const codeLocator = certCard.getByText(/DNU-CERT-\d{4}-[A-F0-9]+/i).first();
      await expect(codeLocator).toBeVisible();
      const verificationCode = (await codeLocator.textContent())?.trim() || '';
      expect(verificationCode).toMatch(/^DNU-CERT-\d{4}-[A-F0-9]+$/i);

      const pdfResponsePromise = studentPage.waitForResponse(
        (res) => res.url().includes('/api/certificates/') && res.url().includes('/download')
      );
      await certCard.getByRole('button', { name: /Tải chứng nhận PDF/i }).click();
      const pdfResponse = await pdfResponsePromise;
      expect(pdfResponse.status()).toBe(200);
      expect(pdfResponse.headers()['content-type'] || '').toContain('application/pdf');

      const anonymousContext = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        locale: 'vi-VN',
      });
      const verifyPage = await anonymousContext.newPage();
      await verifyPage.goto(`/verify/${encodeURIComponent(verificationCode)}`);

      await expect(verifyPage.getByText(/CHỨNG NHẬN HỢP LỆ/i)).toBeVisible({ timeout: 15_000 });
      await expect(verifyPage.getByText(verificationCode)).toBeVisible();
      await expect(verifyPage.getByText(student.fullName)).toBeVisible();
      await expect(verifyPage.getByText(event.title)).toBeVisible();

      await anonymousContext.close();
    } finally {
      await studentContext.close();
      await scannerContext.close();
    }
  });
});
