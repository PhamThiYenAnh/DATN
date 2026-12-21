/**
 * UniEvent — Grafana k6 Hall Check-In Burst Test (150 Students in 30s Window)
 * ===========================================================================
 * Mô phỏng 150 sinh viên có vé Confirmed cùng quét mã QR động 30 giây kèm GPS
 * Haversine tại cửa hội trường trong cửa sổ 30 giây.
 *
 * Cách chạy:
 *   k6 run k6-hall-checkin-burst.js
 *   k6 run -e BASE_URL=http://localhost -e TOTAL_STUDENTS=150 -e STAGGER_SECONDS=20 k6-hall-checkin-burst.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:5000').replace(/\/+$/, '').replace(/\/api$/i, '');
const TOTAL_STUDENTS = Number(__ENV.TOTAL_STUDENTS || 150);
const STAGGER_SECONDS = Number(__ENV.STAGGER_SECONDS || 18);
const ADMIN_EMAIL = __ENV.ADMIN_EMAIL || 'admin@dainam.edu.vn';
const ADMIN_PASSWORD = __ENV.ADMIN_PASSWORD || 'Admin@123';
const MANAGER_EMAIL = __ENV.MANAGER_EMAIL || 'manager.cntt@dainam.edu.vn';
const MANAGER_PASSWORD = __ENV.MANAGER_PASSWORD || 'Manager@123';
const STUDENT_PASSWORD = __ENV.STUDENT_PASSWORD || 'K6CheckIn@123';

// Tọa độ Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông (bán kính 150m)
const HALL_LAT = 20.94711;
const HALL_LNG = 105.75925;

const checkInDuration = new Trend('checkin_scan_duration', true);
const checkInSuccess = new Counter('checkin_success_total');
const checkInFailed = new Counter('checkin_failed_total');

export const options = {
  setupTimeout: '300s',
  teardownTimeout: '60s',
  scenarios: {
    hall_door_checkin_burst: {
      executor: 'per-vu-iterations',
      vus: TOTAL_STUDENTS,
      iterations: 1,
      maxDuration: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    checkin_scan_duration: ['p(95)<500'],
    checkin_failed_total: ['count==0'],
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

  const adminToken = login(ADMIN_EMAIL, ADMIN_PASSWORD).accessToken;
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

  // StartTime = hiện tại + 15 phút -> hợp lệ khi tạo sự kiện (StartTime > Now)
  // và đã mở cổng Check-in ngay lập tức (StartTime - 60 phút <= Now <= EndTime)
  const runTag = String(Date.now()).slice(-6);
  const nowMs = Date.now();
  const start = new Date(nowMs + 15 * 60 * 1000);
  const end = new Date(start.getTime() + 2 * 3600 * 1000);
  const deadline = new Date(start.getTime());

  const createRes = http.post(
    `${BASE_URL}/api/events`,
    JSON.stringify({
      title: `[K6 CHECKIN ${runTag}] Kiểm thử Bùng nổ Điểm danh Hội trường (${TOTAL_STUDENTS} SV / 30s)`,
      description: 'Sự kiện kiểm thử chịu tải quét mã QR động 30 giây + GPS tại cửa hội trường.',
      posterUrl: null,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      registrationDeadline: deadline.toISOString(),
      locationName: 'Hội trường GD1 — Số 1 Phố Xốm, Hà Đông',
      latitude: HALL_LAT,
      longitude: HALL_LNG,
      checkInRadiusMeters: 150,
      maxCapacity: TOTAL_STUDENTS + 50,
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

  // Bước 1: Tạo song song TOTAL_STUDENTS sinh viên
  const studentTokens = [];
  const batchSize = 10;
  for (let startIdx = 1; startIdx <= TOTAL_STUDENTS; startIdx += batchSize) {
    const reqs = [];
    const endIdx = Math.min(TOTAL_STUDENTS, startIdx + batchSize - 1);
    for (let i = startIdx; i <= endIdx; i++) {
      const padded = String(i).padStart(3, '0');
      const code = `K6C${runTag}_${padded}`;
      reqs.push([
        'POST',
        `${BASE_URL}/api/auth/register`,
        JSON.stringify({
          studentCode: code,
          email: `${code.toLowerCase()}@k6.dainam.edu.vn`,
          password: STUDENT_PASSWORD,
          fullName: `K6 CheckIn Student ${padded}`,
          facultyId,
        }),
        jsonHeaders(),
      ]);
    }
    const responses = http.batch(reqs);
    for (let j = 0; j < responses.length; j++) {
      const r = responses[j];
      const parsed = parseApi(r);
      if ((r.status === 201 || r.status === 200) && parsed?.data?.accessToken) {
        studentTokens.push(parsed.data.accessToken);
      } else {
        throw new Error(`Provision student #${startIdx + j} failed: HTTP ${r.status} ${r.body}`);
      }
    }
  }

  // Bước 2: Đăng ký vé Confirmed cho cả 150 sinh viên trước khi mở cửa điểm danh
  for (let startIdx = 0; startIdx < studentTokens.length; startIdx += batchSize) {
    const slice = studentTokens.slice(startIdx, startIdx + batchSize);
    const reqs = slice.map((tok) => [
      'POST',
      `${BASE_URL}/api/events/${eventId}/register`,
      JSON.stringify({}),
      jsonHeaders(tok),
    ]);
    const responses = http.batch(reqs);
    for (let j = 0; j < responses.length; j++) {
      const r = responses[j];
      const parsed = parseApi(r);
      if (r.status !== 201 || parsed?.data?.status !== 'Confirmed') {
        throw new Error(`Pre-register student #${startIdx + j + 1} failed: HTTP ${r.status} ${r.body}`);
      }
    }
  }

  // Bước 3: Lấy mã QR động mới nhất ngay trước khi bắt đầu cửa sổ burst 30 giây
  // Lưu ý: QrSecurityService chấp nhận cửa sổ 30s hiện tại và cửa sổ liền trước (hiệu lực 30-60s)
  const qrRes = http.get(
    `${BASE_URL}/api/events/${eventId}/dynamic-qr?checkType=CheckIn`,
    jsonHeaders(managerToken)
  );
  const qrBody = parseApi(qrRes);
  if (qrRes.status !== 200 || !qrBody?.data?.qrToken) {
    throw new Error(`Fetch Dynamic QR failed: HTTP ${qrRes.status} ${qrRes.body}`);
  }

  console.log(
    `[k6 setup] Event=${eventId} | ConfirmedStudents=${studentTokens.length} | QR expiresIn=${qrBody.data.expiresInSeconds}s`
  );

  return {
    runTag,
    eventId,
    adminToken,
    managerToken,
    studentTokens,
    initialQrToken: qrBody.data.qrToken,
    qrFetchedAtMs: Date.now(),
  };
}

export default function (data) {
  const vuIndex = exec.vu.idInTest - 1;
  if (vuIndex >= data.studentTokens.length) {
    return;
  }

  // Rải đều thời điểm 150 sinh viên quét mã trong cửa sổ 30s tại cửa hội trường
  if (STAGGER_SECONDS > 0) {
    sleep(Math.random() * STAGGER_SECONDS);
  }

  // Nếu đã trôi quá 20 giây kể từ lúc lấy mã ban đầu, lấy mã QR động mới nhất như màn chiếu thực tế
  let activeQrToken = data.initialQrToken;
  if (Date.now() - data.qrFetchedAtMs > 20000) {
    const freshQrRes = http.get(
      `${BASE_URL}/api/events/${data.eventId}/dynamic-qr?checkType=CheckIn`,
      jsonHeaders(data.managerToken)
    );
    const freshBody = parseApi(freshQrRes);
    if (freshQrRes.status === 200 && freshBody?.data?.qrToken) {
      activeQrToken = freshBody.data.qrToken;
    }
  }

  const studentToken = data.studentTokens[vuIndex];
  // Dao động GPS thực tế trong phạm vi ~25m quanh tâm hội trường (nằm gọn trong bán kính 150m)
  const jitterLat = HALL_LAT + (Math.random() - 0.5) * 0.0004;
  const jitterLng = HALL_LNG + (Math.random() - 0.5) * 0.0004;
  // Mỗi sinh viên sử dụng 1 thiết bị riêng biệt (deviceFingerprintHash duy nhất)
  const deviceFingerprintHash = `k6-mobile-${data.runTag}-vu-${String(exec.vu.idInTest).padStart(3, '0')}`;

  const scanRes = http.post(
    `${BASE_URL}/api/checkins/scan-dynamic`,
    JSON.stringify({
      qrToken: activeQrToken,
      latitude: Number(jitterLat.toFixed(6)),
      longitude: Number(jitterLng.toFixed(6)),
      deviceFingerprintHash,
    }),
    jsonHeaders(studentToken)
  );

  checkInDuration.add(scanRes.timings.duration);
  const scanBody = parseApi(scanRes);

  const ok = check(scanRes, {
    'scan-dynamic HTTP 200': (r) => r.status === 200,
    'scan-dynamic success=true': () => Boolean(scanBody && scanBody.success === true),
    'registrationStatus is Attended': () =>
      Boolean(scanBody && scanBody.data && scanBody.data.registrationStatus === 'Attended'),
    'distanceMeters <= 150': () =>
      Boolean(scanBody && scanBody.data && Number(scanBody.data.distanceMeters) <= 150),
  });

  if (ok) {
    checkInSuccess.add(1);
  } else {
    checkInFailed.add(1);
    console.error(
      `[k6 checkin fail] VU=${exec.vu.idInTest} HTTP=${scanRes.status} body=${scanRes.body}`
    );
  }
}

export function teardown(data) {
  const attRes = http.get(
    `${BASE_URL}/api/events/${data.eventId}/attendance`,
    jsonHeaders(data.adminToken)
  );
  const att = parseApi(attRes)?.data;
  if (att) {
    console.log(
      `[k6 teardown] Event=${data.eventId} | TotalEligible=${att.totalEligible} | ` +
        `Completed=${att.completedCount} | NotArrived=${att.notArrivedCount}`
    );
  }
}
