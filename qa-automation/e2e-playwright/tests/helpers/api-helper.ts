import { APIRequestContext, expect, Page } from '@playwright/test';
import { HALL_GEOLOCATION } from '../../playwright.config';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errorCode?: string | null;
}

export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    studentCode?: string | null;
    email: string;
    fullName: string;
    role: 'Student' | 'TicketScanner' | 'EventManager' | 'Admin';
    facultyId?: string | null;
  };
}

export interface EventDetailPayload {
  id: string;
  title: string;
  description: string;
  posterUrl?: string | null;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  locationName: string;
  latitude?: number | null;
  longitude?: number | null;
  checkInRadiusMeters: number;
  maxCapacity: number;
  drlPoints: number;
  status: string;
  requireCheckOut: boolean;
  facultyId: string;
  managerUserId: string;
  drlCategoryId: string;
}

export const SEED_ACCOUNTS = {
  admin: {
    email: process.env.E2E_ADMIN_EMAIL || 'admin',
    password: process.env.E2E_ADMIN_PASSWORD || 'admin123',
  },
  manager: {
    email: process.env.E2E_MANAGER_EMAIL || 'chunhiem',
    password: process.env.E2E_MANAGER_PASSWORD || 'chunhiem123',
  },
  scanner: {
    email: process.env.E2E_SCANNER_EMAIL || 'soatve',
    password: process.env.E2E_SCANNER_PASSWORD || 'soatve123',
  },
  student: {
    email: process.env.E2E_STUDENT_EMAIL || 'sinhvien',
    code: 'SINHVIEN',
    password: process.env.E2E_STUDENT_PASSWORD || 'sinhvien123',
  },
};

export function getApiBaseUrl(): string {
  const raw = process.env.E2E_API_URL || 'http://localhost:5000';
  return raw.replace(/\/+$/, '').replace(/\/api$/i, '');
}

export async function loginApi(
  request: APIRequestContext,
  emailOrStudentCode: string,
  password: string
): Promise<AuthPayload> {
  const res = await request.post(`${getApiBaseUrl()}/api/auth/login`, {
    data: { emailOrStudentCode, password },
  });
  expect(res.ok(), `API login failed for ${emailOrStudentCode}: ${await res.text()}`).toBeTruthy();
  const body = (await res.json()) as ApiResponse<AuthPayload>;
  expect(body.success).toBe(true);
  return body.data;
}

export async function registerFreshStudentApi(
  request: APIRequestContext,
  tag: string
): Promise<{ code: string; email: string; password: string; fullName: string; auth: AuthPayload }> {
  const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`;
  const code = `167E2E${tag}${suffix}`.slice(0, 20).toUpperCase();
  const email = `${code.toLowerCase()}@e2e.dainam.edu.vn`;
  const password = 'E2eStudent@123';
  const fullName = `Sinh viên E2E ${tag} ${suffix}`;

  const facsRes = await request.get(`${getApiBaseUrl()}/api/faculties`);
  const facs = facsRes.ok() ? ((await facsRes.json()) as ApiResponse<Array<{ id: string }>>).data : [];
  const facultyId = facs.length > 0 ? facs[0].id : null;

  const res = await request.post(`${getApiBaseUrl()}/api/auth/register`, {
    data: { studentCode: code, email, password, fullName, facultyId },
  });
  expect(res.status(), `Failed to register E2E student: ${await res.text()}`).toBe(201);
  const body = (await res.json()) as ApiResponse<AuthPayload>;
  return { code, email, password, fullName, auth: body.data };
}

export async function createAndApproveActiveEventApi(
  request: APIRequestContext,
  titlePrefix: string,
  options?: { vipCapacity?: number }
): Promise<{
  event: EventDetailPayload;
  adminToken: string;
  managerToken: string;
  scannerToken: string;
}> {
  const [admin, manager, scanner] = await Promise.all([
    loginApi(request, SEED_ACCOUNTS.admin.email, SEED_ACCOUNTS.admin.password),
    loginApi(request, SEED_ACCOUNTS.manager.email, SEED_ACCOUNTS.manager.password),
    loginApi(request, SEED_ACCOUNTS.scanner.email, SEED_ACCOUNTS.scanner.password),
  ]);

  const [catsRes, facsRes] = await Promise.all([
    request.get(`${getApiBaseUrl()}/api/drl-categories`),
    request.get(`${getApiBaseUrl()}/api/faculties`),
  ]);
  const cats = ((await catsRes.json()) as ApiResponse<Array<{ id: string }>>).data;
  const facs = ((await facsRes.json()) as ApiResponse<Array<{ id: string }>>).data;

  // StartTime = +15 phút để mở ngay cổng Check-in (StartTime - 60 phút <= Now <= EndTime)
  const now = Date.now();
  const start = new Date(now + 15 * 60 * 1000);
  const end = new Date(start.getTime() + 2 * 3600 * 1000);

  const createRes = await request.post(`${getApiBaseUrl()}/api/events`, {
    headers: { Authorization: `Bearer ${admin.accessToken}` },
    data: {
      title: `${titlePrefix} ${Date.now().toString().slice(-6)}`,
      description:
        'Sự kiện kiểm thử tự động E2E Playwright cho mô hình 4 Vai trò Trường Đại học Đại Nam.',
      posterUrl: '/assets/dnu/real/hoi-thao-cntt-ai.jpg',
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      registrationDeadline: start.toISOString(),
      locationName: 'Quảng trường Trung tâm — Số 1 Phố Xốm, Hà Đông',
      latitude: HALL_GEOLOCATION.latitude,
      longitude: HALL_GEOLOCATION.longitude,
      checkInRadiusMeters: 150,
      maxCapacity: 50,
      vipCapacity: options?.vipCapacity ?? 0,
      drlPoints: 6,
      requireCheckOut: false,
      facultyId: manager.user.facultyId || facs[0].id,
      drlCategoryId: cats[0].id,
      managerUserId: manager.user.id,
      scannerUserIds: [scanner.user.id],
      saveAsDraft: false,
    },
  });
  expect(createRes.status(), `Create E2E event failed: ${await createRes.text()}`).toBe(201);
  const created = ((await createRes.json()) as ApiResponse<EventDetailPayload>).data;

  return {
    event: { ...created, status: 'Approved' },
    adminToken: admin.accessToken,
    managerToken: manager.accessToken,
    scannerToken: scanner.accessToken,
  };
}

export async function markEventEndedApi(
  request: APIRequestContext,
  adminToken: string,
  event: EventDetailPayload
): Promise<void> {
  const now = Date.now();
  const start = new Date(now - 2 * 3600 * 1000);
  const end = new Date(now - 5 * 60 * 1000);

  const res = await request.put(`${getApiBaseUrl()}/api/events/${event.id}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: {
      title: event.title,
      description: event.description,
      posterUrl: event.posterUrl ?? null,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      registrationDeadline: start.toISOString(),
      locationName: event.locationName,
      latitude: event.latitude ?? HALL_GEOLOCATION.latitude,
      longitude: event.longitude ?? HALL_GEOLOCATION.longitude,
      checkInRadiusMeters: event.checkInRadiusMeters,
      maxCapacity: event.maxCapacity,
      drlPoints: event.drlPoints,
      requireCheckOut: event.requireCheckOut,
      drlCategoryId: event.drlCategoryId,
    },
  });
  expect(res.ok(), `Mark event ended failed: ${await res.text()}`).toBeTruthy();
}

export async function uiLogin(
  page: Page,
  emailOrStudentCode: string,
  password: string
): Promise<void> {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /Đăng nhập/i }).first()).toBeVisible();
  await page.locator('input[type="text"]').first().fill(emailOrStudentCode);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /^Đăng nhập$/i }).click();
}
