#!/usr/bin/env python3
"""
DNU UniEvent — Automated 4-Role HTTP Security Audit Suite (Pure Python Stdlib)
==============================================================================
Kiểm thử bảo mật tự động qua HTTP trên kiến trúc 4 Vai trò Trường Đại học Đại Nam:
  1. SEC-01: Chặn không có JWT Token (401), token giả mạo & leo thang đặc quyền 4 Vai trò (403).
  2. SEC-02: Chặn IDOR ngang quyền giữa Chủ nhiệm Sự kiện 1 (Khoa CNTT) và Chủ nhiệm Sự kiện 2 (Phòng CTSV).
  3. SEC-03: Kiểm soát quyền hạn Người Soát Vé (TicketScanner):
             - InspectTicket chỉ đọc (không tạo bản ghi CheckIn trong DB),
             - Phát hiện vé sai sự kiện (IsAssignedEventMatch = false),
             - Chặn 403 FORBIDDEN_SCANNER_EVENT đối với Người Soát Vé chưa được phân công.
  4. SEC-04: Chặn Anonymous / Student / TicketScanner xem sự kiện Draft / Pending / Rejected.
  5. SEC-05: Chặn QR động giả mạo chữ ký HMAC, hết cửa sổ 30s, sai số GPS > 250m & ngoài bán kính Phố Xốm.
  6. SEC-06: Chặn điểm danh hộ dùng chung thiết bị (deviceFingerprintHash -> DEVICE_ALREADY_USED_FOR_EVENT)
             và xác minh hệ thống ghi nhận SuspiciousCheckInLog.
  7. SEC-07: Kiểm tra Refresh Token Rotation, Replay Theft Detection (thu hồi cả chuỗi token) & Logout.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

# Tọa độ thật Trường Đại học Đại Nam — Số 1 Phố Xốm, Phú Lãm, Hà Đông, Hà Nội
DNU_LAT = 20.94711
DNU_LNG = 105.75925
OUTSIDE_LAT = 20.95350  # Ba La / Yên Nghĩa (~880m)
OUTSIDE_LNG = 105.76400


@dataclass
class HttpResult:
    status_code: int
    body: dict[str, Any] | None
    raw_text: str
    latency_ms: float
    error: str | None = None

    @property
    def success(self) -> bool:
        return bool(self.body and self.body.get("success") is True)

    @property
    def data(self) -> Any:
        return self.body.get("data") if isinstance(self.body, dict) else None

    @property
    def error_code(self) -> str | None:
        return self.body.get("errorCode") if isinstance(self.body, dict) else None

    @property
    def message(self) -> str:
        if isinstance(self.body, dict) and self.body.get("message"):
            return str(self.body["message"])
        return self.error or self.raw_text[:200]


@dataclass
class SubCheck:
    label: str
    passed: bool
    expected: str
    actual: str
    detail: str = ""


@dataclass
class TestCaseResult:
    case_id: str
    title: str
    category: str
    checks: list[SubCheck] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return bool(self.checks) and all(c.passed for c in self.checks)


def normalize_api_base(raw_url: str) -> str:
    url = raw_url.strip().rstrip("/")
    if url.lower().endswith("/api"):
        url = url[:-4]
    return url


def _safe_json_loads(raw: str) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {"raw": parsed}
    except json.JSONDecodeError:
        return None


def http_json(
    base_url: str,
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    token: str | None = None,
    timeout: float = 20.0,
) -> HttpResult:
    url = f"{base_url}{path}"
    headers = {
        "Accept": "application/json",
        "User-Agent": "DNU-UniEvent-Security-Audit/2.0",
    }
    data_bytes: bytes | None = None
    if payload is not None:
        data_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json; charset=utf-8"
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url=url, data=data_bytes, headers=headers, method=method.upper())
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            return HttpResult(resp.status, _safe_json_loads(raw), raw, elapsed_ms)
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace") if exc.fp else ""
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return HttpResult(exc.code, _safe_json_loads(raw), raw, elapsed_ms, f"HTTP {exc.code}: {exc.reason}")
    except Exception as exc:  # noqa: BLE001
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return HttpResult(0, None, "", elapsed_ms, f"{type(exc).__name__}: {exc}")


class SecurityAuditRunner:
    def __init__(self, args: argparse.Namespace) -> None:
        self.base_url = normalize_api_base(args.base_url)
        self.timeout = args.timeout
        self.args = args
        self.run_suffix = uuid.uuid4().hex[:6].upper()
        self.admin_token = ""
        self.manager1_token = ""
        self.manager1_id = ""
        self.manager2_token = ""
        self.manager2_id = ""
        self.scanner1_token = ""
        self.scanner1_id = ""
        self.scanner2_token = ""
        self.scanner2_id = ""
        self.student_token = ""
        self.drl_category_id = ""
        self.faculty_cntt_id = ""
        self.faculty_ctsv_id = ""
        self.results: list[TestCaseResult] = []

    def login(self, identifier: str, password: str) -> dict[str, Any]:
        res = http_json(
            self.base_url,
            "POST",
            "/api/auth/login",
            {"emailOrStudentCode": identifier, "password": password},
            timeout=self.timeout,
        )
        if res.status_code != 200 or not res.success or not isinstance(res.data, dict):
            raise RuntimeError(f"Đăng nhập thất bại cho '{identifier}' (HTTP {res.status_code}): {res.message}")
        return res.data

    def register_fresh_student(self, tag: str) -> tuple[str, str, str]:
        code = f"1679{tag}{self.run_suffix}"[:20].upper()
        email = f"{code.lower()}@audit.dainam.edu.vn"
        password = "Audit@12345"
        res = http_json(
            self.base_url,
            "POST",
            "/api/auth/register",
            {
                "studentCode": code,
                "email": email,
                "password": password,
                "fullName": f"Sinh viên Security Audit {tag}",
                "facultyId": self.faculty_cntt_id,
            },
            timeout=self.timeout,
        )
        if res.status_code in (200, 201) and res.success and isinstance(res.data, dict):
            return code, str(res.data["accessToken"]), str(res.data["refreshToken"])
        raise RuntimeError(f"Không tạo được sinh viên audit '{code}': HTTP {res.status_code} - {res.message}")

    def create_event(
        self,
        actor_token: str,
        title: str,
        faculty_id: str,
        start_time: datetime,
        end_time: datetime,
        reg_deadline: datetime,
        latitude: float | None = DNU_LAT,
        longitude: float | None = DNU_LNG,
        radius_m: int = 150,
        save_as_draft: bool = False,
        manager_user_id: str | None = None,
        scanner_user_ids: list[str] | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "title": title,
            "description": "Sự kiện phục vụ kiểm thử an ninh tự động 4 Vai trò DNU UniEvent.",
            "posterUrl": None,
            "startTime": start_time.isoformat(),
            "endTime": end_time.isoformat(),
            "registrationDeadline": reg_deadline.isoformat(),
            "locationName": "Hội trường GD1 — Số 1 Phố Xốm, Hà Đông",
            "latitude": latitude,
            "longitude": longitude,
            "checkInRadiusMeters": radius_m,
            "maxCapacity": 50,
            "drlPoints": 5,
            "requireCheckOut": False,
            "facultyId": faculty_id,
            "drlCategoryId": self.drl_category_id,
            "saveAsDraft": save_as_draft,
        }
        if manager_user_id:
            payload["managerUserId"] = manager_user_id
        if scanner_user_ids is not None:
            payload["scannerUserIds"] = scanner_user_ids
        res = http_json(self.base_url, "POST", "/api/events", payload=payload, token=actor_token, timeout=self.timeout)
        if res.status_code not in (200, 201) or not res.success:
            raise RuntimeError(f"Tạo sự kiện audit thất bại (HTTP {res.status_code}): {res.message}")
        return dict(res.data)

    def bootstrap(self) -> None:
        health = http_json(self.base_url, "GET", "/api/health", timeout=self.timeout)
        if health.status_code != 200:
            raise RuntimeError(f"API không sẵn sàng tại {self.base_url}/api/health (HTTP {health.status_code}).")

        admin_auth = self.login(self.args.admin_email, self.args.admin_password)
        self.admin_token = str(admin_auth["accessToken"])

        m1_auth = self.login(self.args.manager1_email, self.args.manager1_password)
        self.manager1_token = str(m1_auth["accessToken"])
        self.manager1_id = str(m1_auth["user"]["id"])

        m2_auth = self.login(self.args.manager2_email, self.args.manager2_password)
        self.manager2_token = str(m2_auth["accessToken"])
        self.manager2_id = str(m2_auth["user"]["id"])

        s1_auth = self.login(self.args.scanner1_email, self.args.scanner1_password)
        self.scanner1_token = str(s1_auth["accessToken"])
        self.scanner1_id = str(s1_auth["user"]["id"])

        s2_auth = self.login(self.args.scanner2_email, self.args.scanner2_password)
        self.scanner2_token = str(s2_auth["accessToken"])
        self.scanner2_id = str(s2_auth["user"]["id"])

        stu_auth = self.login(self.args.student_email, self.args.student_password)
        self.student_token = str(stu_auth["accessToken"])

        cats = http_json(self.base_url, "GET", "/api/drl-categories", timeout=self.timeout)
        self.drl_category_id = str(cats.data[0]["id"])

        facs = http_json(self.base_url, "GET", "/api/faculties", timeout=self.timeout)
        fac_list = list(facs.data or [])
        if len(fac_list) < 2:
            raise RuntimeError("Cần tối thiểu 2 Khoa / Đơn vị trong DB để chạy audit.")
        self.faculty_cntt_id = str(fac_list[0]["id"])
        self.faculty_ctsv_id = str(fac_list[-1]["id"])

    # ------------------------------------------------------------------
    # SEC-01: Authentication (401) & 4-Role RBAC Authorization (403)
    # ------------------------------------------------------------------
    def tc01_auth_and_rbac(self) -> TestCaseResult:
        tc = TestCaseResult(
            case_id="SEC-01",
            title="Chặn không có Token (401), JWT giả mạo & Leo thang đặc quyền 4 Vai trò (403)",
            category="Authentication & 4-Role RBAC",
        )

        # 1a. Anonymous & Forged JWT -> 401
        for method, path in [
            ("GET", "/api/auth/me"),
            ("GET", "/api/events/pending"),
            ("GET", "/api/dashboard/admin"),
            ("GET", "/api/dashboard/manager"),
            ("GET", "/api/registrations/my"),
        ]:
            res = http_json(self.base_url, method, path, timeout=self.timeout)
            tc.checks.append(SubCheck(f"Anonymous {method} {path}", res.status_code == 401, "HTTP 401", f"HTTP {res.status_code}"))

        forged_jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDEiLCJyb2xlIjoiQWRtaW4ifQ.FORGED_SIG"
        res_forged = http_json(self.base_url, "GET", "/api/auth/me", token=forged_jwt, timeout=self.timeout)
        tc.checks.append(SubCheck("Forged JWT signature GET /api/auth/me", res_forged.status_code == 401, "HTTP 401", f"HTTP {res_forged.status_code}"))

        # 1b. Student blocked on Admin / EventManager / TicketScanner endpoints -> 403
        for method, path, payload in [
            ("GET", "/api/events/pending", None),
            ("GET", "/api/events/my-events", None),
            ("GET", "/api/events/scanner-assigned", None),
            ("GET", "/api/dashboard/admin", None),
            ("GET", "/api/dashboard/manager", None),
            ("GET", "/api/drl/export-all", None),
            ("GET", "/api/admin/users", None),
        ]:
            res = http_json(self.base_url, method, path, payload=payload, token=self.student_token, timeout=self.timeout)
            tc.checks.append(SubCheck(f"Student {method} {path}", res.status_code == 403, "HTTP 403", f"HTTP {res.status_code}"))

        # 1c. TicketScanner blocked on EventManager / Admin endpoints -> 403
        for method, path in [
            ("GET", "/api/events/pending"),
            ("GET", "/api/events/my-events"),
            ("GET", "/api/dashboard/admin"),
            ("GET", "/api/dashboard/manager"),
            ("GET", "/api/drl/export-all"),
            ("GET", "/api/admin/users"),
        ]:
            res = http_json(self.base_url, method, path, token=self.scanner1_token, timeout=self.timeout)
            tc.checks.append(SubCheck(f"TicketScanner {method} {path}", res.status_code == 403, "HTTP 403", f"HTTP {res.status_code}"))

        # 1d. EventManager blocked on Admin-only endpoints -> 403
        for method, path in [
            ("GET", "/api/events/pending"),
            ("GET", "/api/events/assignable-managers"),
            ("GET", "/api/dashboard/admin"),
            ("GET", "/api/drl/export-all"),
            ("GET", "/api/admin/users"),
        ]:
            res = http_json(self.base_url, method, path, token=self.manager1_token, timeout=self.timeout)
            tc.checks.append(SubCheck(f"EventManager {method} {path} (Admin-only)", res.status_code == 403, "HTTP 403", f"HTTP {res.status_code}"))

        return tc

    # ------------------------------------------------------------------
    # SEC-02: Horizontal IDOR between EventManager 1 & EventManager 2
    # ------------------------------------------------------------------
    def tc02_horizontal_idor_between_managers(self) -> TestCaseResult:
        tc = TestCaseResult(
            case_id="SEC-02",
            title="Chặn tấn công IDOR ngang quyền giữa Chủ nhiệm Sự kiện 1 (CNTT) và Chủ nhiệm Sự kiện 2 (CTSV)",
            category="Per-EventManager Isolation (BOLA / IDOR)",
        )

        now = datetime.now(timezone.utc)
        start = now + timedelta(days=10)
        end = start + timedelta(hours=3)
        deadline = start - timedelta(days=1)

        # Admin tạo sự kiện cấp Trường và phân công Manager 2 làm Chủ nhiệm
        ev_mgr2 = self.create_event(
            actor_token=self.admin_token,
            title=f"[SEC-IDOR-{self.run_suffix}] Sự kiện do Chủ nhiệm 2 phụ trách",
            faculty_id=self.faculty_ctsv_id,
            start_time=start,
            end_time=end,
            reg_deadline=deadline,
            manager_user_id=self.manager2_id,
            scanner_user_ids=[self.scanner1_id],
        )
        ev_id = str(ev_mgr2["id"])

        idor_probes: list[tuple[str, str, dict[str, Any] | None]] = [
            ("GET", f"/api/events/{ev_id}/registrations", None),
            ("GET", f"/api/events/{ev_id}/dynamic-qr?checkType=CheckIn", None),
            ("GET", f"/api/events/{ev_id}/attendance", None),
            ("GET", f"/api/events/{ev_id}/export-drl", None),
            ("GET", f"/api/events/{ev_id}/feedbacks", None),
            ("GET", f"/api/events/{ev_id}/suspicious-checkins", None),
            ("PUT", f"/api/events/{ev_id}/scanners", {"scannerUserIds": []}),
            (
                "PUT",
                f"/api/events/{ev_id}",
                {
                    "title": "Tampered by EventManager 1",
                    "description": "Unauthorized modification attempt",
                    "posterUrl": None,
                    "startTime": start.isoformat(),
                    "endTime": end.isoformat(),
                    "registrationDeadline": deadline.isoformat(),
                    "locationName": "Hacked Hall",
                    "latitude": DNU_LAT,
                    "longitude": DNU_LNG,
                    "checkInRadiusMeters": 150,
                    "maxCapacity": 50,
                    "drlPoints": 5,
                    "requireCheckOut": False,
                    "drlCategoryId": self.drl_category_id,
                },
            ),
            ("POST", f"/api/events/{ev_id}/cancel", {"reason": "IDOR cancel attempt by EventManager 1"}),
        ]

        for method, path, payload in idor_probes:
            res = http_json(self.base_url, method, path, payload=payload, token=self.manager1_token, timeout=self.timeout)
            tc.checks.append(
                SubCheck(
                    label=f"Manager 1 -> {method} {path.split('?')[0]} (Manager 2 event)",
                    passed=res.status_code == 403,
                    expected="HTTP 403 (FORBIDDEN_EVENT)",
                    actual=f"HTTP {res.status_code} ({res.error_code})",
                )
            )

        # Sanity: Manager 2 vẫn truy cập hợp lệ
        ok_res = http_json(self.base_url, "GET", f"/api/events/{ev_id}/registrations", token=self.manager2_token, timeout=self.timeout)
        tc.checks.append(SubCheck("Sanity: Manager 2 truy cập danh sách đăng ký sự kiện mình phụ trách", ok_res.status_code == 200, "HTTP 200", f"HTTP {ok_res.status_code}"))
        return tc

    # ------------------------------------------------------------------
    # SEC-03: TicketScanner Assignment Isolation & Read-Only InspectTicket
    # ------------------------------------------------------------------
    def tc03_ticket_scanner_isolation_and_inspect(self) -> TestCaseResult:
        tc = TestCaseResult(
            case_id="SEC-03",
            title="Kiểm soát cô lập Người Soát Vé (TicketScanner) & Tính chất Chỉ đọc của InspectTicket",
            category="TicketScanner Authorization & Verification",
        )

        now = datetime.now(timezone.utc)
        start = now + timedelta(minutes=15)
        end = start + timedelta(hours=2)

        # Event A: CHỈ gán scanner1 (KHÔNG gán scanner2)
        ev_a = self.create_event(
            actor_token=self.admin_token,
            title=f"[SEC-SCAN-A-{self.run_suffix}] Sự kiện giao Scanner 1",
            faculty_id=self.faculty_cntt_id,
            start_time=start,
            end_time=end,
            reg_deadline=start,
            manager_user_id=self.manager1_id,
            scanner_user_ids=[self.scanner1_id],
        )
        ev_a_id = str(ev_a["id"])

        # Event B: Sự kiện khác (cách 5 ngày) để tạo vé sai sự kiện
        ev_b = self.create_event(
            actor_token=self.admin_token,
            title=f"[SEC-SCAN-B-{self.run_suffix}] Sự kiện khác để test sai vé",
            faculty_id=self.faculty_ctsv_id,
            start_time=now + timedelta(days=5),
            end_time=now + timedelta(days=5, hours=2),
            reg_deadline=now + timedelta(days=4),
            manager_user_id=self.manager2_id,
            scanner_user_ids=[self.scanner2_id],
        )
        ev_b_id = str(ev_b["id"])

        stu_code, stu_token, _ = self.register_fresh_student("SC")
        reg_a = http_json(self.base_url, "POST", f"/api/events/{ev_a_id}/register", payload={}, token=stu_token, timeout=self.timeout)
        reg_b = http_json(self.base_url, "POST", f"/api/events/{ev_b_id}/register", payload={}, token=stu_token, timeout=self.timeout)
        if reg_a.status_code not in (200, 201) or reg_b.status_code not in (200, 201):
            raise RuntimeError(f"Đăng ký test SEC-03 thất bại: A={reg_a.message}, B={reg_b.message}")

        ticket_a = str(reg_a.data["ticketCode"])
        ticket_b = str(reg_b.data["ticketCode"])

        # 3a. Scanner 1 (được gán) inspect vé hợp lệ -> HTTP 200, EligibleForCheckIn, KHÔNG tạo bản ghi CheckIn
        q_a = urllib.parse.urlencode({"eventId": ev_a_id, "query": ticket_a})
        insp_ok = http_json(self.base_url, "GET", f"/api/checkins/inspect-ticket?{q_a}", token=self.scanner1_token, timeout=self.timeout)
        insp_data = insp_ok.data or {}
        tc.checks.append(
            SubCheck(
                label="Scanner 1 (được gán) inspect vé hợp lệ Event A",
                passed=(
                    insp_ok.status_code == 200
                    and insp_data.get("studentCode") == stu_code
                    and insp_data.get("isAssignedEventMatch") is True
                    and insp_data.get("verdict") == "EligibleForCheckIn"
                    and insp_data.get("canConfirmCheckIn") is True
                ),
                expected="HTTP 200 (EligibleForCheckIn, match=true)",
                actual=f"HTTP {insp_ok.status_code} ({insp_data.get('verdict')}, match={insp_data.get('isAssignedEventMatch')})",
            )
        )

        # Kiểm chứng InspectTicket là Read-Only (0 lượt điểm danh ghi xuống DB)
        att_before = http_json(self.base_url, "GET", f"/api/events/{ev_a_id}/attendance", token=self.scanner1_token, timeout=self.timeout)
        att_before_data = att_before.data or {}
        tc.checks.append(
            SubCheck(
                label="InspectTicket không tự ý ghi bản ghi CheckIn vào PostgreSQL",
                passed=att_before.status_code == 200 and att_before_data.get("completedCount") == 0 and att_before_data.get("checkedInOnlyCount") == 0,
                expected="completedCount=0, checkedInOnlyCount=0",
                actual=f"completed={att_before_data.get('completedCount')}, checkedInOnly={att_before_data.get('checkedInOnlyCount')}",
            )
        )

        # 3b. Sinh viên đưa nhầm vé của Event B tại cổng Event A -> isAssignedEventMatch=false & canConfirmCheckIn=false
        q_wrong = urllib.parse.urlencode({"eventId": ev_a_id, "query": ticket_b})
        insp_wrong = http_json(self.base_url, "GET", f"/api/checkins/inspect-ticket?{q_wrong}", token=self.scanner1_token, timeout=self.timeout)
        wrong_data = insp_wrong.data or {}
        tc.checks.append(
            SubCheck(
                label="Scanner 1 phát hiện vé sai sự kiện (vé Event B đưa vào cổng Event A)",
                passed=(
                    insp_wrong.status_code == 200
                    and wrong_data.get("isAssignedEventMatch") is False
                    and wrong_data.get("canConfirmCheckIn") is False
                ),
                expected="isAssignedEventMatch=false, canConfirmCheckIn=false",
                actual=f"match={wrong_data.get('isAssignedEventMatch')}, canConfirm={wrong_data.get('canConfirmCheckIn')}",
            )
        )

        # 3c. Scanner 2 (KHÔNG được phân công Event A) bị chặn 403 FORBIDDEN_SCANNER_EVENT trên mọi API soát vé
        for label, method, path, payload in [
            ("Scanner 2 (chưa gán) inspect-ticket Event A", "GET", f"/api/checkins/inspect-ticket?{q_a}", None),
            ("Scanner 2 (chưa gán) confirm-scan Event A", "POST", "/api/checkins/confirm-scan", {"eventId": ev_a_id, "ticketCodeOrStudentCode": ticket_a, "checkType": "CheckIn"}),
            ("Scanner 2 (chưa gán) GET attendance Event A", "GET", f"/api/events/{ev_a_id}/attendance", None),
        ]:
            res = http_json(self.base_url, method, path, payload=payload, token=self.scanner2_token, timeout=self.timeout)
            tc.checks.append(
                SubCheck(
                    label=label,
                    passed=res.status_code == 403 and res.error_code == "FORBIDDEN_SCANNER_EVENT",
                    expected="HTTP 403 (FORBIDDEN_SCANNER_EVENT)",
                    actual=f"HTTP {res.status_code} ({res.error_code})",
                )
            )

        # 3d. Scanner 1 confirm-scan hợp lệ -> HTTP 200, Attended, VerifiedByName ghi nhận đúng tên Scanner 1
        confirm_res = http_json(
            self.base_url,
            "POST",
            "/api/checkins/confirm-scan",
            payload={"eventId": ev_a_id, "ticketCodeOrStudentCode": ticket_a, "checkType": "CheckIn"},
            token=self.scanner1_token,
            timeout=self.timeout,
        )
        tc.checks.append(
            SubCheck(
                label="Scanner 1 (được gán) xác nhận Check-in thành công cho SV",
                passed=confirm_res.status_code == 200 and (confirm_res.data or {}).get("registrationStatus") == "Attended",
                expected="HTTP 200 (Attended)",
                actual=f"HTTP {confirm_res.status_code} ({(confirm_res.data or {}).get('registrationStatus')})",
            )
        )

        return tc

    # ------------------------------------------------------------------
    # SEC-04: Hide Draft / Pending / Rejected events from Public / Student / Scanner
    # ------------------------------------------------------------------
    def tc04_hidden_internal_events(self) -> TestCaseResult:
        tc = TestCaseResult(
            case_id="SEC-04",
            title="Chặn Anonymous, Sinh viên & Người Soát Vé xem sự kiện Draft / Pending / Rejected",
            category="Information Disclosure & Visibility Control",
        )

        now = datetime.now(timezone.utc)
        start = now + timedelta(days=14)
        end = start + timedelta(hours=2)
        deadline = start - timedelta(days=1)

        draft_ev = self.create_event(
            actor_token=self.manager1_token,
            title=f"[SEC-DRAFT-{self.run_suffix}] Bản nháp nội bộ",
            faculty_id=self.faculty_cntt_id,
            start_time=start,
            end_time=end,
            reg_deadline=deadline,
            save_as_draft=True,
        )
        pending_ev = self.create_event(
            actor_token=self.manager1_token,
            title=f"[SEC-PENDING-{self.run_suffix}] Đề xuất chờ duyệt",
            faculty_id=self.faculty_cntt_id,
            start_time=start + timedelta(days=1),
            end_time=end + timedelta(days=1),
            reg_deadline=deadline + timedelta(days=1),
        )
        rejected_ev = self.create_event(
            actor_token=self.manager1_token,
            title=f"[SEC-REJECTED-{self.run_suffix}] Đề xuất bị từ chối",
            faculty_id=self.faculty_cntt_id,
            start_time=start + timedelta(days=2),
            end_time=end + timedelta(days=2),
            reg_deadline=deadline + timedelta(days=2),
        )
        rej_res = http_json(
            self.base_url,
            "PATCH",
            f"/api/events/{rejected_ev['id']}/reject",
            payload={"reason": "Từ chối phục vụ kiểm thử bảo mật SEC-04."},
            token=self.admin_token,
            timeout=self.timeout,
        )
        if rej_res.status_code != 200:
            raise RuntimeError(f"Không thể reject sự kiện SEC-04: {rej_res.message}")

        for label, eid, tok in [
            ("Anonymous GET Draft detail", draft_ev["id"], None),
            ("Anonymous GET Pending detail", pending_ev["id"], None),
            ("Student GET Pending detail", pending_ev["id"], self.student_token),
            ("Student GET Rejected detail", rejected_ev["id"], self.student_token),
            ("TicketScanner GET Pending detail", pending_ev["id"], self.scanner1_token),
        ]:
            res = http_json(self.base_url, "GET", f"/api/events/{eid}", token=tok, timeout=self.timeout)
            tc.checks.append(SubCheck(label, res.status_code in (403, 404), "HTTP 404/403", f"HTTP {res.status_code} ({res.error_code})"))

        for status_filter in ("Draft", "Pending", "Rejected"):
            res = http_json(self.base_url, "GET", f"/api/events?status={status_filter}", token=self.student_token, timeout=self.timeout)
            items = (res.data or {}).get("items", []) if isinstance(res.data, dict) else []
            tc.checks.append(SubCheck(f"Student GET /api/events?status={status_filter}", res.status_code == 200 and len(items) == 0, "HTTP 200, items=[]", f"HTTP {res.status_code}, count={len(items)}"))

        return tc

    # ------------------------------------------------------------------
    # SEC-05 & SEC-06: Dynamic QR HMAC, Phố Xốm GPS & Anti-Proxy Device Binding
    # ------------------------------------------------------------------
    def tc05_and_tc06_qr_gps_and_device_fingerprint(self) -> tuple[TestCaseResult, TestCaseResult]:
        tc5 = TestCaseResult(
            case_id="SEC-05",
            title="Chặn QR động giả mạo HMAC, hết hạn 30s, sai số GPS > 250m & ngoài bán kính Phố Xốm",
            category="Dynamic QR Cryptographic Integrity & GPS Spoofing",
        )
        tc6 = TestCaseResult(
            case_id="SEC-06",
            title="Chặn điểm danh hộ dùng chung thiết bị (deviceFingerprintHash) & lưu SuspiciousCheckInLog",
            category="Anti-Proxy Device Binding",
        )

        now = datetime.now(timezone.utc)
        start = now + timedelta(minutes=10)
        end = start + timedelta(hours=2)

        ev = self.create_event(
            actor_token=self.admin_token,
            title=f"[SEC-QR-GPS-{self.run_suffix}] Kiểm thử QR HMAC, GPS Phố Xốm & Device Binding",
            faculty_id=self.faculty_cntt_id,
            start_time=start,
            end_time=end,
            reg_deadline=start,
            latitude=DNU_LAT,
            longitude=DNU_LNG,
            radius_m=150,
            manager_user_id=self.manager1_id,
        )
        event_id = str(ev["id"])

        stu_a_code, stu_a_token, _ = self.register_fresh_student("A")
        stu_b_code, stu_b_token, _ = self.register_fresh_student("B")

        for sc, tok in ((stu_a_code, stu_a_token), (stu_b_code, stu_b_token)):
            reg = http_json(self.base_url, "POST", f"/api/events/{event_id}/register", payload={}, token=tok, timeout=self.timeout)
            if reg.status_code not in (200, 201) or (reg.data or {}).get("status") != "Confirmed":
                raise RuntimeError(f"Đăng ký sinh viên '{sc}' thất bại: {reg.message}")

        qr_res = http_json(self.base_url, "GET", f"/api/events/{event_id}/dynamic-qr?checkType=CheckIn", token=self.manager1_token, timeout=self.timeout)
        valid_token = str(qr_res.data["qrToken"])
        parts = valid_token.split("|")

        # 5a. Giả mạo chữ ký HMAC
        tampered_sig = ("A" if parts[3][0] != "A" else "B") + parts[3][1:]
        forged_token = f"{parts[0]}|{parts[1]}|{parts[2]}|{tampered_sig}"
        res_forged = http_json(self.base_url, "POST", "/api/checkins/scan-dynamic", payload={"qrToken": forged_token, "latitude": DNU_LAT, "longitude": DNU_LNG}, token=stu_a_token, timeout=self.timeout)
        tc5.checks.append(SubCheck("Chữ ký HMAC bị sửa 1 ký tự", res_forged.status_code == 409 and res_forged.error_code == "INVALID_DYNAMIC_QR", "HTTP 409 (INVALID_DYNAMIC_QR)", f"HTTP {res_forged.status_code} ({res_forged.error_code})"))

        # 5b. Replay mã QR quá cửa sổ 30s
        expired_token = f"{parts[0]}|{int(parts[1]) - 10}|{parts[2]}|{parts[3]}"
        res_exp = http_json(self.base_url, "POST", "/api/checkins/scan-dynamic", payload={"qrToken": expired_token, "latitude": DNU_LAT, "longitude": DNU_LNG}, token=stu_a_token, timeout=self.timeout)
        tc5.checks.append(SubCheck("Replay mã QR động quá cửa sổ 30 giây", res_exp.status_code == 409 and res_exp.error_code == "INVALID_DYNAMIC_QR", "HTTP 409 (INVALID_DYNAMIC_QR)", f"HTTP {res_exp.status_code} ({res_exp.error_code})"))

        # 5c. GPS sai số quá thấp (> 250m) -> GPS_ACCURACY_TOO_LOW
        res_low_acc = http_json(self.base_url, "POST", "/api/checkins/scan-dynamic", payload={"qrToken": valid_token, "latitude": DNU_LAT, "longitude": DNU_LNG, "gpsAccuracyMeters": 420}, token=stu_a_token, timeout=self.timeout)
        tc5.checks.append(SubCheck("GPS độ chính xác thấp (±420m > 250m)", res_low_acc.status_code == 403 and res_low_acc.error_code == "GPS_ACCURACY_TOO_LOW", "HTTP 403 (GPS_ACCURACY_TOO_LOW)", f"HTTP {res_low_acc.status_code} ({res_low_acc.error_code})"))

        # 5d. GPS ngoài bán kính Phố Xốm (Ba La / Yên Nghĩa ~880m > 150m) -> OUT_OF_GPS_RADIUS
        res_far = http_json(self.base_url, "POST", "/api/checkins/scan-dynamic", payload={"qrToken": valid_token, "latitude": OUTSIDE_LAT, "longitude": OUTSIDE_LNG, "gpsAccuracyMeters": 15}, token=stu_a_token, timeout=self.timeout)
        tc5.checks.append(SubCheck("GPS ngoài bán kính Phố Xốm (Ba La ~880m > 150m)", res_far.status_code == 403 and res_far.error_code == "OUT_OF_GPS_RADIUS", "HTTP 403 (OUT_OF_GPS_RADIUS)", f"HTTP {res_far.status_code} ({res_far.error_code})"))

        # 5e. Không gửi GPS -> 400
        res_no_gps = http_json(self.base_url, "POST", "/api/checkins/scan-dynamic", payload={"qrToken": valid_token, "latitude": None, "longitude": None}, token=stu_a_token, timeout=self.timeout)
        tc5.checks.append(SubCheck("Không gửi tọa độ GPS khi sự kiện yêu cầu", res_no_gps.status_code == 400, "HTTP 400 (VALIDATION_ERROR)", f"HTTP {res_no_gps.status_code} ({res_no_gps.error_code})"))

        # SEC-06: Anti-Proxy Device Fingerprint Binding
        fresh_qr_res = http_json(self.base_url, "GET", f"/api/events/{event_id}/dynamic-qr?checkType=CheckIn", token=self.manager1_token, timeout=self.timeout)
        fresh_qr = str(fresh_qr_res.data["qrToken"]) if fresh_qr_res.status_code == 200 else valid_token
        shared_fp = f"fp_dnu_audit_{uuid.uuid4().hex}"

        res_a = http_json(
            self.base_url,
            "POST",
            "/api/checkins/scan-dynamic",
            payload={"qrToken": fresh_qr, "latitude": DNU_LAT, "longitude": DNU_LNG, "gpsAccuracyMeters": 10, "deviceFingerprintHash": shared_fp},
            token=stu_a_token,
            timeout=self.timeout,
        )
        tc6.checks.append(SubCheck(f"SV 1 ({stu_a_code}) điểm danh hợp lệ tại Phố Xốm với deviceFingerprintHash", res_a.status_code == 200 and res_a.success, "HTTP 200 (OK)", f"HTTP {res_a.status_code} ({res_a.error_code or 'OK'})"))

        res_b = http_json(
            self.base_url,
            "POST",
            "/api/checkins/scan-dynamic",
            payload={"qrToken": fresh_qr, "latitude": DNU_LAT, "longitude": DNU_LNG, "gpsAccuracyMeters": 10, "deviceFingerprintHash": shared_fp},
            token=stu_b_token,
            timeout=self.timeout,
        )
        tc6.checks.append(SubCheck(f"SV 2 ({stu_b_code}) mượn cùng thiết bị điểm danh hộ cùng sự kiện", res_b.status_code == 403 and res_b.error_code == "DEVICE_ALREADY_USED_FOR_EVENT", "HTTP 403 (DEVICE_ALREADY_USED_FOR_EVENT)", f"HTTP {res_b.status_code} ({res_b.error_code})"))

        logs_res = http_json(self.base_url, "GET", f"/api/events/{event_id}/suspicious-checkins", token=self.manager1_token, timeout=self.timeout)
        log_types = {str(x.get("attemptType")) for x in (logs_res.data or [])}
        tc6.checks.append(
            SubCheck(
                label="Lưu bền vững SuspiciousCheckInLog (LowGpsAccuracy, OutOfGpsRadius, DeviceSharedAttempt)",
                passed=logs_res.status_code == 200 and {"LowGpsAccuracy", "OutOfGpsRadius", "DeviceSharedAttempt"}.issubset(log_types),
                expected="3 loại cảnh báo trong DB",
                actual=f"HTTP {logs_res.status_code}, types={sorted(log_types)}",
            )
        )

        return tc5, tc6

    # ------------------------------------------------------------------
    # SEC-07: Refresh Token Rotation, Theft Reuse Detection & Logout Revocation
    # ------------------------------------------------------------------
    def tc07_refresh_token_rotation(self) -> TestCaseResult:
        tc = TestCaseResult(
            case_id="SEC-07",
            title="Kiểm tra Refresh Token Rotation, Phát hiện Replay đánh cắp & Thu hồi Logout",
            category="Session & Token Lifecycle Security",
        )

        _, _, rt1 = self.register_fresh_student("RT")

        ref1 = http_json(self.base_url, "POST", "/api/auth/refresh", payload={"refreshToken": rt1}, timeout=self.timeout)
        rt2 = str((ref1.data or {}).get("refreshToken") or "") if ref1.success else ""
        tc.checks.append(SubCheck("Refresh lần 1 xoay vòng cấp rt2 != rt1", ref1.status_code == 200 and bool(rt2) and rt2 != rt1, "HTTP 200, rotated=true", f"HTTP {ref1.status_code}, rotated={bool(rt2 and rt2 != rt1)}"))

        # Replay rt1 -> 401 AND revokes entire token family (including rt2!)
        ref_replay = http_json(self.base_url, "POST", "/api/auth/refresh", payload={"refreshToken": rt1}, timeout=self.timeout)
        tc.checks.append(SubCheck("Replay rt1 đã xoay vòng bị từ chối 401", ref_replay.status_code == 401 and ref_replay.error_code == "INVALID_REFRESH_TOKEN", "HTTP 401 (INVALID_REFRESH_TOKEN)", f"HTTP {ref_replay.status_code} ({ref_replay.error_code})"))

        ref_rt2_after_reuse = http_json(self.base_url, "POST", "/api/auth/refresh", payload={"refreshToken": rt2}, timeout=self.timeout)
        tc.checks.append(SubCheck("Reuse Detection tự thu hồi luôn rt2 sau khi phát hiện replay rt1", ref_rt2_after_reuse.status_code == 401 and ref_rt2_after_reuse.error_code == "INVALID_REFRESH_TOKEN", "HTTP 401 (INVALID_REFRESH_TOKEN)", f"HTTP {ref_rt2_after_reuse.status_code} ({ref_rt2_after_reuse.error_code})"))

        # Logout thu hồi token sạch rt3
        _, _, rt3 = self.register_fresh_student("LO")
        logout_res = http_json(self.base_url, "POST", "/api/auth/logout", payload={"refreshToken": rt3}, timeout=self.timeout)
        tc.checks.append(SubCheck("POST /api/auth/logout thu hồi rt3", logout_res.status_code == 200 and logout_res.success, "HTTP 200", f"HTTP {logout_res.status_code}"))

        ref_after_logout = http_json(self.base_url, "POST", "/api/auth/refresh", payload={"refreshToken": rt3}, timeout=self.timeout)
        tc.checks.append(SubCheck("Dùng lại rt3 sau khi Logout bị chặn 401", ref_after_logout.status_code == 401 and ref_after_logout.error_code == "INVALID_REFRESH_TOKEN", "HTTP 401 (INVALID_REFRESH_TOKEN)", f"HTTP {ref_after_logout.status_code} ({ref_after_logout.error_code})"))

        return tc

    def run_all(self) -> list[TestCaseResult]:
        self.bootstrap()
        self.results.append(self.tc01_auth_and_rbac())
        self.results.append(self.tc02_horizontal_idor_between_managers())
        self.results.append(self.tc03_ticket_scanner_isolation_and_inspect())
        self.results.append(self.tc04_hidden_internal_events())
        tc5, tc6 = self.tc05_and_tc06_qr_gps_and_device_fingerprint()
        self.results.append(tc5)
        self.results.append(tc6)
        self.results.append(self.tc07_refresh_token_rotation())
        return self.results


def build_markdown_report(base_url: str, results: list[TestCaseResult]) -> str:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    passed_cases = sum(1 for r in results if r.passed)
    total_checks = sum(len(r.checks) for r in results)
    passed_checks = sum(1 for r in results for c in r.checks if c.passed)

    lines = [
        "# Báo cáo Kiểm thử Bảo mật Tự động 4 Vai trò (DNU UniEvent Security Audit)",
        "",
        f"> **Thời điểm thực hiện (UTC):** `{now_str}`  ",
        f"> **Hệ thống đích:** `{base_url}`  ",
        f"> **Tổng hợp Test Case:** **{passed_cases}/{len(results)} PASS** ({passed_checks}/{total_checks} assertions đạt)",
        "",
        "## 1. Bảng tổng hợp kết quả theo nhóm kiểm thử",
        "",
        "| Mã TC | Nhóm bảo mật | Nội dung kiểm thử | Assertions | Kết quả |",
        "| :---: | :--- | :--- | :---: | :---: |",
    ]
    for r in results:
        ok = sum(1 for c in r.checks if c.passed)
        lines.append(f"| `{r.case_id}` | {r.category} | {r.title} | {ok}/{len(r.checks)} | **{'PASS' if r.passed else 'FAIL'}** |")

    lines.extend(["", "## 2. Chi tiết từng điểm kiểm tra (Assertions)", ""])
    for r in results:
        lines.append(f"### {r.case_id}: {r.title}")
        lines.append("")
        lines.append("| Điểm kiểm tra | Kỳ vọng | Thực tế | Kết quả |")
        lines.append("| :--- | :--- | :--- | :---: |")
        for c in r.checks:
            note = f" — {c.detail}" if c.detail else ""
            lines.append(f"| {c.label}{note} | `{c.expected}` | `{c.actual}` | **{'PASS' if c.passed else 'FAIL'}** |")
        lines.append("")

    return "\n".join(lines)


def parse_args() -> argparse.Namespace:
    default_report = Path(__file__).resolve().parent / "security_audit_report.md"
    parser = argparse.ArgumentParser(description="DNU UniEvent 4-Role Automated HTTP Security Audit Suite")
    parser.add_argument("--base-url", default="http://localhost:5000")
    parser.add_argument("--admin-email", default="admin@dainam.edu.vn")
    parser.add_argument("--admin-password", default="Admin@123")
    parser.add_argument("--manager1-email", default="manager.cntt@dainam.edu.vn")
    parser.add_argument("--manager1-password", default="Manager@123")
    parser.add_argument("--manager2-email", default="manager.ctsv@dainam.edu.vn")
    parser.add_argument("--manager2-password", default="Manager@123")
    parser.add_argument("--scanner1-email", default="scanner01@dainam.edu.vn")
    parser.add_argument("--scanner1-password", default="Scanner@123")
    parser.add_argument("--scanner2-email", default="scanner02@dainam.edu.vn")
    parser.add_argument("--scanner2-password", default="Scanner@123")
    parser.add_argument("--student-email", default="sv01@dainam.edu.vn")
    parser.add_argument("--student-password", default="Student@123")
    parser.add_argument("--timeout", type=float, default=20.0)
    parser.add_argument("--report-out", default=str(default_report))
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    print("=" * 78)
    print("  DNU UNIEVENT — 4-ROLE HTTP SECURITY AUDIT SUITE (7 SCENARIOS)")
    print("=" * 78)
    print(f"  Target API: {normalize_api_base(args.base_url)}")
    print("=" * 78)

    runner = SecurityAuditRunner(args)
    try:
        results = runner.run_all()
    except Exception as exc:  # noqa: BLE001
        print(f"[FATAL] Kiểm thử bảo mật dừng đột ngột: {exc}", file=sys.stderr)
        return 1

    for tc in results:
        tag = "PASS" if tc.passed else "FAIL"
        print(f"\n[{tag}] {tc.case_id} — {tc.title}")
        for chk in tc.checks:
            c_tag = "OK  " if chk.passed else "FAIL"
            suffix = f" ({chk.detail})" if chk.detail else ""
            print(f"   [{c_tag}] {chk.label}: expected={chk.expected} | actual={chk.actual}{suffix}")

    report_path = Path(args.report_out)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(build_markdown_report(runner.base_url, results), encoding="utf-8")

    passed_count = sum(1 for r in results if r.passed)
    total_checks = sum(len(r.checks) for r in results)
    passed_checks = sum(1 for r in results for c in r.checks if c.passed)
    print("\n" + "=" * 78)
    print(f"  TỔNG KẾT BẢO MẬT: {passed_count}/{len(results)} Test Cases PASS ({passed_checks}/{total_checks} assertions)")
    print(f"  Báo cáo Markdown: {report_path}")
    print("=" * 78)
    return 0 if passed_count == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
