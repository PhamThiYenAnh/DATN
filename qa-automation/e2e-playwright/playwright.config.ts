import { defineConfig, devices } from '@playwright/test';

const BASE_URL = (process.env.E2E_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '');

// Tọa độ thật Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội
export const HALL_GEOLOCATION = {
  latitude: 20.94711,
  longitude: 105.75925,
  accuracy: 10,
};

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 1,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  use: {
    baseURL: BASE_URL,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    permissions: ['geolocation'],
    geolocation: HALL_GEOLOCATION,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mobile-iphone-13',
      use: {
        ...devices['iPhone 13'],
        // Sử dụng Chromium engine với viewport/UA/touch của iPhone 13 để giả lập GPS ổn định trên Windows
        browserName: 'chromium',
        permissions: ['geolocation'],
        geolocation: HALL_GEOLOCATION,
      },
    },
    {
      name: 'chromium-desktop',
      use: {
        ...devices['Desktop Chrome'],
        permissions: ['geolocation'],
        geolocation: HALL_GEOLOCATION,
      },
    },
  ],
});
