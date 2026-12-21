/**
 * UniEvent — Grafana k6 Registration Spike Load Test (200 Virtual Users)
 * ======================================================================
 * Mô phỏng 200 sinh viên (Virtual Users) đổ dồn đăng ký vào thời điểm mở cổng
 * sự kiện hot để kiểm tra độ ổn định, độ trễ P95 < 500ms, tỷ lệ lỗi < 1%
 * và đảm bảo bất biến chống vượt chỗ (Overbooking == 0).
 *
 * Cách chạy:
 *   k6 run k6-registration-spike.js
 *   k6 run -e BASE_URL=http://localhost -e MAX_CAPACITY=50 -e TOTAL_VUS=200 k6-registration-spike.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:5000').replace(/\/+$/, '').replace(/\/api$/i, '');
const MAX_CAPACITY = Number(__ENV.MAX_CAPACITY || 50);
const TOTAL_VUS = Number(__ENV.TOTAL_VUS || 200);
const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@dainam.edu.vn';
const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || 'Admin@123';
const MANAGER_EMAIL = __ENV.MANAGER_EMAIL || 'manager.cntt@dainam.edu.vn';
const MANAGER_PASSWORD = __ENV.MANAGER_PASSWORD || 'Manager@123';
const STUDENT_PASSWORD = __ENV.STUDENT_PASSWORD || 'K6Spike@123';

const registrationDuration = new Trend('registration_duration', true);
const confirmedCounter = new Counter('confirmed_registrations');
const waitlistedCounter = new Counter('waitlisted_registrations');
const overbookingViolations = new Counter('overbooking_violations');

export const options = {
  setupTimeout: '240s',
  teardownTimeout: '60s',
  scenarios: {
    registration_spike: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5s', target: Math.min(50, TOTAL_VUS) },
        { duration: '10s', target: TOTAL_VUS },
        { duration: '20s', target: TOTAL_VUS },
        { duration: '5s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    registration_duration: ['p(95)<500'],
    overbooking_violations: ['count==0'],
  },
};

function jsonHeaders(token) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return { headers };
}

function parseApi(res) {
  try {
    return res.json();
  } catch (_) {
    return null;
  }
}

function login(identifier, password) {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ emailOrStudentCode: identifier, password }),
    jsonHeaders()
  );
  const body = parseApi(res);
  if (res.status !== 200 || !body || !body.success || !body.data) {
    throw new Error(`Login failed for ${identifier}: HTTP ${res.status} ${res.body}`);
  }
  return body.data;
}

export function setup() {
  const health = http.get(`${BASE_URL}/api/health`);
  if (health.status !== 200) {
    throw new Error(`API not reachable at ${BASE_URL}/api/health (HTTP ${health.status})`);
  }

  const adminAuth = login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const adminToken = adminAuth.accessToken;

  let managerToken = adminToken;
  try {
    managerToken = login(MANAGER_EMAIL, MANAGER_PASSWORD).accessToken;
  } catch (_) {
    console.warn('[k6 setup] EventManager login fallback to Admin token.');
  }

  const cats = parseApi(http.get(`${BASE_URL}/api/drl-categories`)).data;
  const facs = parseApi(http.get(`${BASE_URL}/api/faculties`)).data;

  const drlCategoryId = cats[0].id;
  const facultyId = facs && facs.length > 0 ? facs[0].id : null;

  const runTag = String(Date.now()).slice(-6);
  const offsetDays = 60 + (Date.now() % 180);
  const start = new Date(Date.now() + offsetDays * 24 * 3600 * 1000);
  start.setUTCMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 3 * 3600 * 1000);
  const deadline = new Date(start.getTime() - 2 * 3600 * 1000);

  const createRes = http.post(
    `${BASE_URL}/api/events`,
    JSON.stringify({
      title: `[K6 SPIKE ${runTag}] Hội thảo Công nghệ Nóng (${TOTAL_VUS} VUs / ${MAX_CAPACITY} chỗ)`,
      description: 'Sự kiện kiểm thử chịu tải đột biến Grafana k6 (Registration Spike Test).',
      posterUrl: null,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      registrationDeadline: deadline.toISOString(),
      locationName: 'Quảng trường Trung tâm — Số 1 Phố Xốm, Hà Đông',
      latitude: 20.94711,
      longitude: 105.75925,
      checkInRadiusMeters: 150,
      maxCapacity: MAX_CAPACITY,
      drlPoints: 5,
      requireCheckOut: false,
      facultyId,
      drlCategoryId,
      saveAsDraft: false,
    }),
    jsonHeaders(managerToken)
  );
  const created = parseApi(createRes);
  if (createRes.status !== 201 && createRes.status !== 200) {
    throw new Error(`Create event failed: HTTP ${createRes.status} ${createRes.body}`);
  }
  const eventId = created.data.id;

  const approveRes = http.patch(
    `${BASE_URL}/api/events/${eventId}/approve`,
    JSON.stringify({}),
    jsonHeaders(adminToken)
  );
  if (approveRes.status !== 200) {
    throw new Error(`Approve event failed: HTTP ${approveRes.status} ${approveRes.body}`);
  }

  // Tạo song song TOTAL_VUS tài khoản sinh viên duy nhất theo batch để chuẩn bị nhanh
  const studentTokens = [];
  const batchSize = 10;
  for (let startIdx = 1; startIdx <= TOTAL_VUS; startIdx += batchSize) {
    const reqs = [];
    const endIdx = Math.min(TOTAL_VUS, startIdx + batchSize - 1);
    for (let i = startIdx; i <= endIdx; i++) {
      const padded = String(i).padStart(3, '0');
      const code = `K6S${runTag}_${padded}`;
      reqs.push([
        'POST',
        `${BASE_URL}/api/auth/register`,
        JSON.stringify({
          studentCode: code,
          email: `${code.toLowerCase()}@k6.dainam.edu.vn`,
          password: STUDENT_PASSWORD,
          fullName: `K6 Spike Student ${padded}`,
          facultyId,
        }),
        jsonHeaders(),
      ]);
    }
    const responses = http.batch(reqs);
    for (let j = 0; j < responses.length; j++) {
      const r = responses[j];
      const parsed = parseApi(r);
      if ((r.status === 201 || r.status === 200) && parsed && parsed.data && parsed.data.accessToken) {
        studentTokens.push(parsed.data.accessToken);
      } else {
        throw new Error(`Failed to provision k6 student #${startIdx + j}: HTTP ${r.status} ${r.body}`);
      }
    }
  }

  console.log(
    `[k6 setup] Event=${eventId}, MaxCapacity=${MAX_CAPACITY}, ProvisionedStudents=${studentTokens.length}`
  );
  return { eventId, adminToken, studentTokens };
}

export default function (data) {
  const vuIndex = (exec.vu.idInTest - 1) % data.studentTokens.length;
  const token = data.studentTokens[vuIndex];
  const params = jsonHeaders(token);

  // Lượt đầu tiên của mỗi VU: mở trang chi tiết sự kiện và gửi đăng ký ngay trong đợt spike
  if (exec.vu.iterationInInstance === 0) {
    const detailRes = http.get(`${BASE_URL}/api/events/${data.eventId}`, params);
    check(detailRes, {
      'event detail 200': (r) => r.status === 200,
    });

    const regRes = http.post(
      `${BASE_URL}/api/events/${data.eventId}/register`,
      JSON.stringify({}),
      params
    );
    registrationDuration.add(regRes.timings.duration);

    const regBody = parseApi(regRes);
    const status = regBody && regBody.data ? regBody.data.status : null;
    if (status === 'Confirmed') {
      confirmedCounter.add(1);
    } else if (status === 'Waitlisted') {
      waitlistedCounter.add(1);
    }

    check(regRes, {
      'registration HTTP 201': (r) => r.status === 201,
      'registration status Confirmed or Waitlisted': () =>
        status === 'Confirmed' || status === 'Waitlisted',
      'Confirmed has ticketCode & Waitlisted has null ticketCode': () => {
        if (!regBody || !regBody.data) return false;
        return status === 'Confirmed'
          ? Boolean(regBody.data.ticketCode)
          : regBody.data.ticketCode === null;
      },
    });
  } else {
    // Các lượt tiếp theo trong cửa sổ spike: sinh viên làm mới vé cá nhân & khám phá sự kiện
    const myRegs = http.get(`${BASE_URL}/api/registrations/my`, params);
    check(myRegs, { 'my registrations 200': (r) => r.status === 200 });

    const listEvents = http.get(`${BASE_URL}/api/events?status=Approved&page=1&pageSize=12`, params);
    check(listEvents, { 'public events list 200': (r) => r.status === 200 });
  }

  sleep(0.3 + Math.random() * 0.5);
}

export function teardown(data) {
  const evRes = http.get(`${BASE_URL}/api/events/${data.eventId}`, jsonHeaders(data.adminToken));
  const regsRes = http.get(
    `${BASE_URL}/api/events/${data.eventId}/registrations`,
    jsonHeaders(data.adminToken)
  );
  const ev = parseApi(evRes)?.data;
  const summary = parseApi(regsRes)?.data;

  if (ev && summary) {
    const overbooking = Math.max(0, summary.confirmedCount - MAX_CAPACITY, ev.registeredCount - MAX_CAPACITY);
    if (overbooking > 0) {
      overbookingViolations.add(overbooking);
    }
    console.log(
      `[k6 teardown] Event=${data.eventId} | MaxCapacity=${MAX_CAPACITY} | ` +
        `Event.RegisteredCount=${ev.registeredCount} | Confirmed=${summary.confirmedCount} | ` +
        `Waitlisted=${summary.waitlistedCount} | Overbooking=${overbooking}`
    );
  }
}
