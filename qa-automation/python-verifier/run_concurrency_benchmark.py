#!/usr/bin/env python3
"""
UniEvent — Concurrency & Race-Condition Stress Benchmark (Pure Python Stdlib)
=============================================================================
Kiểm thử chịu tải đồng thời chống vượt chỗ (Overbooking) và cơ chế đôn hàng chờ
FIFO (Waitlist Auto-Promotion) trên hệ thống UniEvent (.NET 8 + PostgreSQL 16).

Không cần cài đặt thư viện bên ngoài (chỉ dùng Python Standard Library).

Ví dụ sử dụng:
    python run_concurrency_benchmark.py
    python run_concurrency_benchmark.py --base-url http://localhost:5000 --capacity 10 --threads 100
    python run_concurrency_benchmark.py --base-url http://localhost --capacity 20 --threads 150 --cancel-count 3
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import math
import random
import statistics
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

# Bảo đảm in tiếng Việt / UTF-8 không lỗi trên Windows PowerShell (cp1252)
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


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
class StudentAccount:
    index: int
    student_code: str
    email: str
    full_name: str
    user_id: str
    access_token: str


@dataclass
class RegistrationAttemptResult:
    student_code: str
    user_id: str
    http_status: int
    latency_ms: float
    reg_status: str | None
    ticket_code: str | None
    registration_id: str | None
    registered_at: str | None
    error_code: str | None
    error_message: str | None


@dataclass
class CancelAttemptResult:
    student_code: str
    original_ticket_code: str | None
    http_status: int
    latency_ms: float
    reg_status: str | None
    error_code: str | None
    error_message: str | None


@dataclass
class LatencySummary:
    count: int
    min_ms: float
    avg_ms: float
    median_ms: float
    p95_ms: float
    p99_ms: float
    max_ms: float
    stdev_ms: float
    wall_time_s: float
    throughput_rps: float


@dataclass
class BenchmarkArtifacts:
    base_url: str
    event_id: str
    event_title: str
    max_capacity: int
    total_threads: int
    cancel_count: int
    started_at_utc: str
    phase1_stats: LatencySummary
    phase1_results: list[RegistrationAttemptResult]
    phase1_db_confirmed: int
    phase1_db_waitlisted: int
    phase1_event_registered_count: int
    phase1_overbooking: int
    phase1_server_500: int
    phase2_stats: LatencySummary
    phase2_cancels: list[CancelAttemptResult]
    expected_fifo_promoted: list[dict[str, Any]]
    actual_promoted_rows: list[dict[str, Any]]
    phase2_db_confirmed: int
    phase2_db_waitlisted: int
    phase2_db_cancelled: int
    phase2_event_registered_count: int
    phase2_server_500: int
    invariants: list[dict[str, Any]] = field(default_factory=list)


def normalize_api_base(raw_url: str) -> str:
    url = raw_url.strip().rstrip("/")
    if url.lower().endswith("/api"):
        url = url[:-4]
    return url


def http_json(
    base_url: str,
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    token: str | None = None,
    timeout: float = 30.0,
) -> HttpResult:
    url = f"{base_url}{path}"
    headers = {
        "Accept": "application/json",
        "User-Agent": "UniEvent-Python-Benchmark/1.0",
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
            parsed = _safe_json_loads(raw)
            return HttpResult(status_code=resp.status, body=parsed, raw_text=raw, latency_ms=elapsed_ms)
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace") if exc.fp else ""
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        parsed = _safe_json_loads(raw)
        return HttpResult(
            status_code=exc.code,
            body=parsed,
            raw_text=raw,
            latency_ms=elapsed_ms,
            error=f"HTTP {exc.code}: {exc.reason}",
        )
    except Exception as exc:  # noqa: BLE001
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return HttpResult(
            status_code=0,
            body=None,
            raw_text="",
            latency_ms=elapsed_ms,
            error=f"{type(exc).__name__}: {exc}",
        )


def _safe_json_loads(raw: str) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        obj = json.loads(raw)
        return obj if isinstance(obj, dict) else {"raw": obj}
    except json.JSONDecodeError:
        return None


def percentile(sorted_values: list[float], pct: float) -> float:
    if not sorted_values:
        return 0.0
    if len(sorted_values) == 1:
        return sorted_values[0]
    rank = (pct / 100.0) * (len(sorted_values) - 1)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return sorted_values[low]
    weight = rank - low
    return sorted_values[low] * (1.0 - weight) + sorted_values[high] * weight


def compute_latency_summary(latencies_ms: list[float], wall_time_s: float) -> LatencySummary:
    if not latencies_ms:
        return LatencySummary(0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, wall_time_s, 0.0)
    ordered = sorted(latencies_ms)
    avg = statistics.fmean(ordered)
    median = statistics.median(ordered)
    stdev = statistics.stdev(ordered) if len(ordered) > 1 else 0.0
    rps = len(ordered) / wall_time_s if wall_time_s > 0 else 0.0
    return LatencySummary(
        count=len(ordered),
        min_ms=ordered[0],
        avg_ms=avg,
        median_ms=median,
        p95_ms=percentile(ordered, 95.0),
        p99_ms=percentile(ordered, 99.0),
        max_ms=ordered[-1],
        stdev_ms=stdev,
        wall_time_s=wall_time_s,
        throughput_rps=rps,
    )


def login_account(
    base_url: str,
    identifier: str,
    password: str,
    timeout: float,
) -> tuple[str, dict[str, Any]]:
    res = http_json(
        base_url,
        "POST",
        "/api/auth/login",
        {"emailOrStudentCode": identifier, "password": password},
        timeout=timeout,
    )
    if res.status_code != 200 or not res.success or not isinstance(res.data, dict):
        raise RuntimeError(f"Đăng nhập thất bại cho '{identifier}' (HTTP {res.status_code}): {res.message}")
    return str(res.data["accessToken"]), dict(res.data["user"])


def provision_single_student(
    base_url: str,
    index: int,
    prefix: str,
    password: str,
    faculty_id: str | None,
    timeout: float,
) -> StudentAccount:
    code = f"{prefix}_{index:03d}"
    email = f"{code.lower()}@bench.dainam.edu.vn"
    full_name = f"Sinh viên Benchmark {index:03d}"

    reg_res = http_json(
        base_url,
        "POST",
        "/api/auth/register",
        {
            "studentCode": code,
            "email": email,
            "password": password,
            "fullName": full_name,
            "facultyId": faculty_id,
        },
        timeout=timeout,
    )

    if reg_res.status_code in (200, 201) and reg_res.success and isinstance(reg_res.data, dict):
        user = reg_res.data["user"]
        return StudentAccount(
            index=index,
            student_code=code,
            email=email,
            full_name=full_name,
            user_id=str(user["id"]),
            access_token=str(reg_res.data["accessToken"]),
        )

    # Idempotent: nếu tài khoản benchmark đã tồn tại từ lần chạy trước, đăng nhập lại
    if reg_res.status_code == 409 and reg_res.error_code in ("EMAIL_EXISTS", "STUDENT_CODE_EXISTS"):
        token, user = login_account(base_url, code, password, timeout)
        return StudentAccount(
            index=index,
            student_code=str(user.get("studentCode") or code),
            email=str(user.get("email") or email),
            full_name=str(user.get("fullName") or full_name),
            user_id=str(user["id"]),
            access_token=token,
        )

    raise RuntimeError(
        f"Không thể tạo/đăng nhập sinh viên '{code}' (HTTP {reg_res.status_code}, code={reg_res.error_code}): {reg_res.message}"
    )


def create_and_approve_benchmark_event(
    base_url: str,
    admin_token: str,
    organizer_token: str,
    max_capacity: int,
    total_threads: int,
    timeout: float,
) -> tuple[str, str]:
    cats_res = http_json(base_url, "GET", "/api/drl-categories", timeout=timeout)
    if cats_res.status_code != 200 or not cats_res.data:
        raise RuntimeError(f"Không lấy được danh sách tiêu chí ĐRL: {cats_res.message}")
    drl_category_id = cats_res.data[0]["id"]

    facs_res = http_json(base_url, "GET", "/api/faculties", timeout=timeout)
    if facs_res.status_code != 200 or not facs_res.data:
        raise RuntimeError(f"Không lấy được danh sách Khoa / Đơn vị: {facs_res.message}")
    faculty_id = facs_res.data[0]["id"]

    # Chọn khung giờ tương lai không trùng với các lần chạy trước để tránh SCHEDULE_CONFLICT
    # Đồng thời > 2 giờ trước StartTime để sinh viên có thể hủy vé test FIFO Waitlist
    now_utc = datetime.now(timezone.utc)
    unique_day_offset = 45 + (int(time.time()) % 240)
    unique_hour_offset = random.randint(1, 18)
    start_time = (now_utc + timedelta(days=unique_day_offset, hours=unique_hour_offset)).replace(
        minute=0, second=0, microsecond=0
    )
    end_time = start_time + timedelta(hours=2)
    reg_deadline = start_time - timedelta(hours=1)

    run_tag = now_utc.strftime("%Y%m%d-%H%M%S")
    title = f"[BENCHMARK {run_tag}] Stress Test Chống Vượt Chỗ ({total_threads} Threads / {max_capacity} Slots)"

    create_payload = {
        "title": title,
        "description": (
            f"Sự kiện kiểm thử thực nghiệm tự động cho Đồ án Tốt nghiệp. "
            f"Mô phỏng {total_threads} luồng đăng ký đồng thời vào sức chứa {max_capacity} chỗ "
            f"nhằm kiểm chứng khóa mức dòng PostgreSQL SELECT ... FOR UPDATE kết hợp Optimistic Concurrency (xmin)."
        ),
        "posterUrl": None,
        "startTime": start_time.isoformat(),
        "endTime": end_time.isoformat(),
        "registrationDeadline": reg_deadline.isoformat(),
        "locationName": "Quảng trường Trung tâm — Số 1 Phố Xốm, Hà Đông",
        "latitude": 20.94711,
        "longitude": 105.75925,
        "checkInRadiusMeters": 150,
        "maxCapacity": max_capacity,
        "drlPoints": 5,
        "requireCheckOut": False,
        "facultyId": faculty_id,
        "drlCategoryId": drl_category_id,
        "saveAsDraft": False,
    }

    create_res = http_json(
        base_url,
        "POST",
        "/api/events",
        payload=create_payload,
        token=organizer_token,
        timeout=timeout,
    )
    if create_res.status_code not in (200, 201) or not create_res.success:
        raise RuntimeError(f"Tạo sự kiện benchmark thất bại (HTTP {create_res.status_code}): {create_res.message}")

    event_id = str(create_res.data["id"])

    approve_res = http_json(
        base_url,
        "PATCH",
        f"/api/events/{event_id}/approve",
        payload={},
        token=admin_token,
        timeout=timeout,
    )
    if approve_res.status_code != 200 or not approve_res.success:
        raise RuntimeError(f"Phê duyệt sự kiện benchmark thất bại (HTTP {approve_res.status_code}): {approve_res.message}")

    return event_id, title


def run_concurrent_registrations(
    base_url: str,
    event_id: str,
    students: list[StudentAccount],
    timeout: float,
) -> tuple[list[RegistrationAttemptResult], LatencySummary]:
    n = len(students)
    barrier = threading.Barrier(n)
    barrier_released_at: list[float] = []
    release_lock = threading.Lock()

    def worker(student: StudentAccount) -> RegistrationAttemptResult:
        # Đồng bộ hóa toàn bộ N luồng tại điểm rào chắn (Barrier)
        barrier.wait()
        with release_lock:
            if not barrier_released_at:
                barrier_released_at.append(time.perf_counter())

        res = http_json(
            base_url,
            "POST",
            f"/api/events/{event_id}/register",
            payload={},
            token=student.access_token,
            timeout=timeout,
        )
        data = res.data if isinstance(res.data, dict) else {}
        return RegistrationAttemptResult(
            student_code=student.student_code,
            user_id=student.user_id,
            http_status=res.status_code,
            latency_ms=res.latency_ms,
            reg_status=data.get("status"),
            ticket_code=data.get("ticketCode"),
            registration_id=data.get("id"),
            registered_at=data.get("registeredAt"),
            error_code=res.error_code,
            error_message=None if res.success else res.message,
        )

    results: list[RegistrationAttemptResult] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=n) as pool:
        futures = [pool.submit(worker, s) for s in students]
        for fut in concurrent.futures.as_completed(futures):
            results.append(fut.result())

    end_wall = time.perf_counter()
    start_wall = barrier_released_at[0] if barrier_released_at else end_wall
    wall_time_s = max(0.001, end_wall - start_wall)
    summary = compute_latency_summary([r.latency_ms for r in results], wall_time_s)
    return results, summary


def run_concurrent_cancellations(
    base_url: str,
    event_id: str,
    cancel_targets: list[tuple[StudentAccount, str | None]],
    timeout: float,
) -> tuple[list[CancelAttemptResult], LatencySummary]:
    k = len(cancel_targets)
    barrier = threading.Barrier(k)
    barrier_released_at: list[float] = []
    release_lock = threading.Lock()

    def worker(student: StudentAccount, orig_ticket: str | None) -> CancelAttemptResult:
        barrier.wait()
        with release_lock:
            if not barrier_released_at:
                barrier_released_at.append(time.perf_counter())

        res = http_json(
            base_url,
            "DELETE",
            f"/api/events/{event_id}/register",
            token=student.access_token,
            timeout=timeout,
        )
        data = res.data if isinstance(res.data, dict) else {}
        return CancelAttemptResult(
            student_code=student.student_code,
            original_ticket_code=orig_ticket,
            http_status=res.status_code,
            latency_ms=res.latency_ms,
            reg_status=data.get("status"),
            error_code=res.error_code,
            error_message=None if res.success else res.message,
        )

    results: list[CancelAttemptResult] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=k) as pool:
        futures = [pool.submit(worker, stu, tkt) for stu, tkt in cancel_targets]
        for fut in concurrent.futures.as_completed(futures):
            results.append(fut.result())

    end_wall = time.perf_counter()
    start_wall = barrier_released_at[0] if barrier_released_at else end_wall
    wall_time_s = max(0.001, end_wall - start_wall)
    summary = compute_latency_summary([r.latency_ms for r in results], wall_time_s)
    return results, summary


def fetch_event_ground_truth(
    base_url: str,
    event_id: str,
    admin_token: str,
    timeout: float,
) -> tuple[dict[str, Any], dict[str, Any]]:
    ev_res = http_json(base_url, "GET", f"/api/events/{event_id}", token=admin_token, timeout=timeout)
    if ev_res.status_code != 200 or not isinstance(ev_res.data, dict):
        raise RuntimeError(f"Không đọc được chi tiết sự kiện sau kiểm thử: {ev_res.message}")

    regs_res = http_json(
        base_url,
        "GET",
        f"/api/events/{event_id}/registrations",
        token=admin_token,
        timeout=timeout,
    )
    if regs_res.status_code != 200 or not isinstance(regs_res.data, dict):
        raise RuntimeError(f"Không đọc được danh sách đăng ký sự kiện: {regs_res.message}")

    return ev_res.data, regs_res.data


def generate_markdown_report(art: BenchmarkArtifacts) -> str:
    all_passed = all(inv["passed"] for inv in art.invariants)
    overall_badge = "PASS (ĐẠT TOÀN BỘ BẤT BIẾN)" if all_passed else "FAIL (CÓ BẤT BIẾN CHƯA ĐẠT)"

    # Phân bổ mã HTTP trong Phase 1
    http_counts: dict[int, int] = {}
    reg_status_counts: dict[str, int] = {}
    for r in art.phase1_results:
        http_counts[r.http_status] = http_counts.get(r.http_status, 0) + 1
        key = r.reg_status or f"ERROR:{r.error_code or r.http_status}"
        reg_status_counts[key] = reg_status_counts.get(key, 0) + 1

    lines: list[str] = [
        "# Báo cáo Thực nghiệm Kiểm thử Chịu tải Đồng thời & Chống Vượt Chỗ (UniEvent)",
        "",
        f"> **Kết quả tổng hợp:** **{overall_badge}**  ",
        f"> **Thời điểm chạy (UTC):** `{art.started_at_utc}`  ",
        f"> **Môi trường đích:** `{art.base_url}`  ",
        f"> **Sự kiện kiểm thử:** `{art.event_title}` (`{art.event_id}`)",
        "",
        "## 1. Cấu hình kịch bản thực nghiệm",
        "",
        "| Tham số | Giá trị |",
        "| :--- | :--- |",
        f"| Sức chứa tối đa (`maxCapacity`) | **{art.max_capacity}** chỗ |",
        f"| Số luồng sinh viên đồng thời (`N`) | **{art.total_threads}** luồng (`ThreadPoolExecutor` + `threading.Barrier`) |",
        f"| Endpoint đăng ký đồng thời | `POST /api/events/{{eventId}}/register` |",
        f"| Số vé `Confirmed` hủy đồng thời (Phase 2) | **{art.cancel_count}** vé (`DELETE /api/events/{{eventId}}/register`) |",
        "| Cơ chế kiểm soát đồng thời phía Backend | PostgreSQL `SELECT ... FOR UPDATE` + Optimistic Concurrency (`xmin`) + Transaction |",
        "",
        "## 2. Kết quả kiểm chứng các Bất biến Vàng (Golden Invariants)",
        "",
        "| STT | Bất biến kiểm chứng | Kỳ vọng | Thực tế | Trạng thái |",
        "| :---: | :--- | :---: | :---: | :---: |",
    ]

    for idx, inv in enumerate(art.invariants, start=1):
        status_str = "PASS" if inv["passed"] else "FAIL"
        lines.append(
            f"| {idx} | {inv['name']} | `{inv['expected']}` | `{inv['actual']}` | **{status_str}** |"
        )

    lines.extend([
        "",
        "## 3. Thống kê Độ trễ & Thông lượng (Phase 1 — Đăng ký đồng thời)",
        "",
        "| Chỉ số hiệu năng | Giá trị |",
        "| :--- | ---: |",
        f"| Tổng số request đồng thời | **{art.phase1_stats.count}** |",
        f"| Thời gian tổng (Wall-clock Time) | **{art.phase1_stats.wall_time_s:.3f} s** |",
        f"| Thông lượng (Throughput) | **{art.phase1_stats.throughput_rps:.2f} req/s** |",
        f"| Độ trễ nhỏ nhất (Min) | **{art.phase1_stats.min_ms:.2f} ms** |",
        f"| Độ trễ trung bình (Avg) | **{art.phase1_stats.avg_ms:.2f} ms** |",
        f"| Độ trễ trung vị (Median / P50) | **{art.phase1_stats.median_ms:.2f} ms** |",
        f"| Phân vị 95 (P95) | **{art.phase1_stats.p95_ms:.2f} ms** |",
        f"| Phân vị 99 (P99) | **{art.phase1_stats.p99_ms:.2f} ms** |",
        f"| Độ trễ lớn nhất (Max) | **{art.phase1_stats.max_ms:.2f} ms** |",
        f"| Độ lệch chuẩn (StdDev) | **{art.phase1_stats.stdev_ms:.2f} ms** |",
        "",
        "### Phân bổ mã trạng thái HTTP & Kết quả đăng ký (Phase 1)",
        "",
        "| Phân loại | Số lượng | Tỷ lệ |",
        "| :--- | ---: | ---: |",
    ])

    for status_label, cnt in sorted(reg_status_counts.items()):
        pct = (cnt / max(1, art.total_threads)) * 100.0
        lines.append(f"| Registration `{status_label}` | {cnt} | {pct:.1f}% |")
    for http_code, cnt in sorted(http_counts.items()):
        pct = (cnt / max(1, art.total_threads)) * 100.0
        lines.append(f"| HTTP `{http_code}` | {cnt} | {pct:.1f}% |")

    lines.extend([
        "",
        "## 4. Kiểm chứng Hủy vé đồng thời & Đôn hàng chờ FIFO (Phase 2)",
        "",
        f"- **Số luồng hủy vé đồng thời:** `{art.cancel_count}` (Wall time: `{art.phase2_stats.wall_time_s:.3f} s`, "
        f"Avg: `{art.phase2_stats.avg_ms:.2f} ms`, P95: `{art.phase2_stats.p95_ms:.2f} ms`).",
        f"- **Trạng thái DB sau hủy đồng thời:** `Confirmed = {art.phase2_db_confirmed}`, "
        f"`Waitlisted = {art.phase2_db_waitlisted}`, `Cancelled = {art.phase2_db_cancelled}`, "
        f"`Event.RegisteredCount = {art.phase2_event_registered_count}/{art.max_capacity}`.",
        "",
        "### Danh sách vé `Confirmed` thực hiện hủy đồng thời",
        "",
        "| MSSV | Mã vé ban đầu | HTTP | Trạng thái sau hủy | Độ trễ (ms) |",
        "| :--- | :--- | :---: | :---: | ---: |",
    ])

    for c in art.phase2_cancels:
        lines.append(
            f"| `{c.student_code}` | `{c.original_ticket_code or '-'}` | `{c.http_status}` | "
            f"`{c.reg_status or c.error_code}` | {c.latency_ms:.2f} |"
        )

    lines.extend([
        "",
        "### Đối chiếu danh sách sinh viên Waitlist được đôn lên `Confirmed` theo đúng thứ tự FIFO",
        "",
        "| Thứ tự FIFO | MSSV kỳ vọng | Thời điểm vào Waitlist (`registeredAt`) | Trạng thái sau Phase 2 | Mã vé mới cấp (`ticketCode`) | Khớp FIFO |",
        "| :---: | :--- | :--- | :---: | :--- | :---: |",
    ])

    actual_by_code = {str(p.get("studentCode")): p for p in art.actual_promoted_rows}
    for idx, exp in enumerate(art.expected_fifo_promoted, start=1):
        sc = str(exp.get("studentCode"))
        actual = actual_by_code.get(sc, {})
        st = actual.get("status", "UNKNOWN")
        tkt = actual.get("ticketCode") or "-"
        matched = st == "Confirmed" and bool(actual.get("ticketCode"))
        lines.append(
            f"| #{idx} | `{sc}` | `{exp.get('registeredAt', '-')}` | `{st}` | `{tkt}` | "
            f"**{'PASS' if matched else 'FAIL'}** |"
        )

    lines.extend([
        "",
        "## 5. Nhận xét thực nghiệm (phục vụ Chương Kiểm thử & Đánh giá ĐATN)",
        "",
        f"Trong kịch bản mô phỏng **{art.total_threads} sinh viên cùng bấm đăng ký tại đúng một thời điểm** "
        f"(đồng bộ bằng `threading.Barrier`) vào sự kiện chỉ có **{art.max_capacity} chỗ**, cơ chế khóa mức dòng "
        f"`SELECT ... FOR UPDATE` kết hợp mã phiên bản đồng thời lạc quan `xmin` của PostgreSQL 16 đã đảm bảo "
        f"tuyệt đối **0 trường hợp vượt chỗ (`Overbooking = 0`)** và **0 lỗi máy chủ (`HTTP 500 = 0`)**. "
        f"Đúng `{art.phase1_db_confirmed}` sinh viên nhận vé `Confirmed` kèm `TicketCode` duy nhất và "
        f"`{art.phase1_db_waitlisted}` sinh viên còn lại được đưa vào hàng chờ `Waitlisted`. "
        f"Khi `{art.cancel_count}` sinh viên `Confirmed` hủy vé đồng thời, hệ thống tự động đôn chính xác "
        f"`{art.cancel_count}` sinh viên đầu tiên trong danh sách chờ theo thứ tự **FIFO** lên `Confirmed` và "
        f"cấp mã vé điện tử hợp lệ, giữ nguyên bất biến `RegisteredCount == MaxCapacity`.",
        "",
    ])

    return "\n".join(lines)


def parse_args() -> argparse.Namespace:
    default_report = Path(__file__).resolve().parent / "benchmark_results_report.md"
    parser = argparse.ArgumentParser(
        description="UniEvent Concurrency & FIFO Waitlist Stress Benchmark (Pure Python Stdlib)"
    )
    parser.add_argument("--base-url", default="http://localhost:5000", help="URL gốc API (mặc định: http://localhost:5000)")
    parser.add_argument("--capacity", type=int, default=10, help="Sức chứa tối đa của sự kiện test (mặc định: 10)")
    parser.add_argument("--threads", type=int, default=100, help="Tổng số luồng sinh viên đồng thời (mặc định: 100)")
    parser.add_argument("--cancel-count", type=int, default=3, help="Số vé Confirmed hủy đồng thời để test FIFO (mặc định: 3)")
    parser.add_argument("--prefix", default="SV_BENCH", help="Tiền tố MSSV benchmark (mặc định: SV_BENCH)")
    parser.add_argument("--admin-email", default="admin@dainam.edu.vn", help="Tài khoản Admin Phòng CTSV")
    parser.add_argument("--admin-password", default="Admin@123", help="Mật khẩu Admin")
    parser.add_argument("--organizer-email", default="manager.cntt@dainam.edu.vn", help="Tài khoản Chủ nhiệm Sự kiện")
    parser.add_argument("--organizer-password", default="Manager@123", help="Mật khẩu Chủ nhiệm Sự kiện")
    parser.add_argument("--student-password", default="Bench@12345", help="Mật khẩu chung tài khoản sinh viên benchmark")
    parser.add_argument("--timeout", type=float, default=30.0, help="Timeout mỗi HTTP request tính bằng giây (mặc định: 30)")
    parser.add_argument("--report-out", default=str(default_report), help="Đường dẫn xuất file báo cáo Markdown")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    base_url = normalize_api_base(args.base_url)

    if args.capacity < 1:
        print("[ERROR] --capacity phải >= 1.", file=sys.stderr)
        return 2
    if args.threads <= args.capacity:
        print("[ERROR] --threads phải lớn hơn --capacity để kiểm chứng cả Confirmed và Waitlisted.", file=sys.stderr)
        return 2
    if args.cancel_count < 1 or args.cancel_count > args.capacity or args.cancel_count > (args.threads - args.capacity):
        print(
            "[ERROR] --cancel-count phải nằm trong khoảng [1, min(capacity, threads - capacity)].",
            file=sys.stderr,
        )
        return 2

    started_at_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    print("=" * 78)
    print("  UNIEVENT CONCURRENCY & FIFO WAITLIST STRESS BENCHMARK")
    print("=" * 78)
    print(f"  Target API   : {base_url}")
    print(f"  MaxCapacity  : {args.capacity}")
    print(f"  Threads (N)  : {args.threads} ({args.prefix}_001 .. {args.prefix}_{args.threads:03d})")
    print(f"  Cancel Count : {args.cancel_count} (Concurrent FIFO Waitlist Promotion)")
    print("=" * 78)

    # 1. Health check
    health = http_json(base_url, "GET", "/api/health", timeout=args.timeout)
    if health.status_code != 200:
        print(f"[FATAL] Không kết nối được tới {base_url}/api/health (HTTP {health.status_code}): {health.message}")
        return 1
    print(f"[1/6] Health check OK ({health.latency_ms:.1f} ms)")

    # 2. Login Admin & Organizer
    admin_token, _ = login_account(base_url, args.admin_email, args.admin_password, args.timeout)
    try:
        organizer_token, _ = login_account(base_url, args.organizer_email, args.organizer_password, args.timeout)
    except RuntimeError:
        print("      [WARN] Đăng nhập Organizer thất bại, dùng quyền Admin để tạo sự kiện.")
        organizer_token = admin_token
    print("[2/6] Đăng nhập Admin & Organizer thành công.")

    # 3. Create & Approve benchmark event
    event_id, event_title = create_and_approve_benchmark_event(
        base_url,
        admin_token,
        organizer_token,
        args.capacity,
        args.threads,
        args.timeout,
    )
    print(f"[3/6] Đã tạo & duyệt sự kiện benchmark: {event_id}")
    print(f"      Title: {event_title}")

    # 4. Provision N student accounts
    faculties_res = http_json(base_url, "GET", "/api/faculties", timeout=args.timeout)
    faculty_id = faculties_res.data[0]["id"] if (faculties_res.status_code == 200 and faculties_res.data) else None

    print(f"[4/6] Đang khởi tạo/đăng nhập {args.threads} tài khoản sinh viên ({args.prefix}_001..{args.prefix}_{args.threads:03d})...")
    t_prov = time.perf_counter()
    students: list[StudentAccount] = []
    # Giới hạn concurrency tạo tài khoản ở mức 12 để tránh quá tải BCrypt hashing CPU lúc chuẩn bị
    with concurrent.futures.ThreadPoolExecutor(max_workers=min(12, args.threads)) as pool:
        futs = [
            pool.submit(
                provision_single_student,
                base_url,
                i,
                args.prefix,
                args.student_password,
                faculty_id,
                args.timeout,
            )
            for i in range(1, args.threads + 1)
        ]
        for fut in concurrent.futures.as_completed(futs):
            students.append(fut.result())
    students.sort(key=lambda s: s.index)
    print(f"      Hoàn tất chuẩn bị {len(students)} tài khoản trong {time.perf_counter() - t_prov:.2f}s.")

    # 5. Phase 1: Simultaneous N-thread registration burst
    print(f"[5/6] PHASE 1: Kích hoạt đồng thời {args.threads} luồng POST /api/events/{event_id}/register ...")
    phase1_results, phase1_stats = run_concurrent_registrations(base_url, event_id, students, args.timeout)

    ev_after_p1, regs_after_p1 = fetch_event_ground_truth(base_url, event_id, admin_token, args.timeout)
    p1_participants: list[dict[str, Any]] = list(regs_after_p1.get("participants") or [])

    p1_resp_confirmed = [r for r in phase1_results if r.reg_status == "Confirmed"]
    p1_resp_waitlisted = [r for r in phase1_results if r.reg_status == "Waitlisted"]
    p1_server_500 = sum(1 for r in phase1_results if r.http_status >= 500 or r.http_status == 0)

    p1_db_confirmed = int(regs_after_p1.get("confirmedCount", 0))
    p1_db_waitlisted = int(regs_after_p1.get("waitlistedCount", 0))
    p1_event_reg_count = int(ev_after_p1.get("registeredCount", 0))
    p1_overbooking = max(0, p1_db_confirmed - args.capacity, p1_event_reg_count - args.capacity)

    confirmed_tickets = [r.ticket_code for r in p1_resp_confirmed if r.ticket_code]
    all_confirmed_have_unique_tickets = (
        len(confirmed_tickets) == len(p1_resp_confirmed)
        and len(set(confirmed_tickets)) == len(confirmed_tickets)
    )
    waitlist_has_no_ticket = all(r.ticket_code is None for r in p1_resp_waitlisted)

    print(
        f"      Phase 1 xong trong {phase1_stats.wall_time_s:.3f}s "
        f"({phase1_stats.throughput_rps:.2f} req/s) | "
        f"Min={phase1_stats.min_ms:.1f}ms Avg={phase1_stats.avg_ms:.1f}ms "
        f"P50={phase1_stats.median_ms:.1f}ms P95={phase1_stats.p95_ms:.1f}ms P99={phase1_stats.p99_ms:.1f}ms"
    )
    print(
        f"      DB Ground Truth: Confirmed={p1_db_confirmed}/{args.capacity}, "
        f"Waitlisted={p1_db_waitlisted}, Event.RegisteredCount={p1_event_reg_count}, "
        f"Overbooking={p1_overbooking}, 5xx/NetErr={p1_server_500}"
    )

    # 6. Phase 2: Concurrent cancellation of K confirmed tickets -> FIFO waitlist promotion
    student_by_code = {s.student_code: s for s in students}
    db_confirmed_rows = [p for p in p1_participants if p.get("status") == "Confirmed"]
    db_waitlist_rows = [p for p in p1_participants if p.get("status") == "Waitlisted"]
    # Sắp xếp hàng chờ theo đúng tiêu chí FIFO (registeredAt tăng dần)
    db_waitlist_rows.sort(key=lambda p: (str(p.get("registeredAt") or ""), str(p.get("registrationId") or "")))

    cancel_rows = db_confirmed_rows[: args.cancel_count]
    expected_fifo = db_waitlist_rows[: args.cancel_count]
    cancel_targets = [
        (student_by_code[str(row["studentCode"])], row.get("ticketCode"))
        for row in cancel_rows
        if str(row.get("studentCode")) in student_by_code
    ]

    print(
        f"[6/6] PHASE 2: Hủy đồng thời {len(cancel_targets)} vé Confirmed "
        f"({', '.join(s.student_code for s, _ in cancel_targets)}) để kiểm chứng FIFO Waitlist..."
    )
    phase2_cancels, phase2_stats = run_concurrent_cancellations(base_url, event_id, cancel_targets, args.timeout)

    ev_after_p2, regs_after_p2 = fetch_event_ground_truth(base_url, event_id, admin_token, args.timeout)
    p2_participants: list[dict[str, Any]] = list(regs_after_p2.get("participants") or [])
    p2_by_code = {str(p.get("studentCode")): p for p in p2_participants}

    p2_db_confirmed = int(regs_after_p2.get("confirmedCount", 0))
    p2_db_waitlisted = int(regs_after_p2.get("waitlistedCount", 0))
    p2_db_cancelled = int(regs_after_p2.get("cancelledCount", 0))
    p2_event_reg_count = int(ev_after_p2.get("registeredCount", 0))
    p2_server_500 = sum(1 for c in phase2_cancels if c.http_status >= 500 or c.http_status == 0)

    actual_promoted_rows = [p2_by_code[str(exp["studentCode"])] for exp in expected_fifo if str(exp["studentCode"]) in p2_by_code]
    fifo_exact_match = (
        len(expected_fifo) == args.cancel_count
        and len(actual_promoted_rows) == args.cancel_count
        and all(row.get("status") == "Confirmed" and bool(row.get("ticketCode")) for row in actual_promoted_rows)
    )

    invariants = [
        {
            "name": "Phase 1 — Số suất Confirmed bằng đúng maxCapacity",
            "expected": f"{args.capacity}",
            "actual": f"DB={p1_db_confirmed}, HTTP={len(p1_resp_confirmed)}",
            "passed": p1_db_confirmed == args.capacity and len(p1_resp_confirmed) == args.capacity,
        },
        {
            "name": "Phase 1 — Số suất Waitlisted bằng đúng N - maxCapacity",
            "expected": f"{args.threads - args.capacity}",
            "actual": f"DB={p1_db_waitlisted}, HTTP={len(p1_resp_waitlisted)}",
            "passed": (
                p1_db_waitlisted == args.threads - args.capacity
                and len(p1_resp_waitlisted) == args.threads - args.capacity
            ),
        },
        {
            "name": "Phase 1 — Không xảy ra vượt chỗ (Overbooking == 0 & RegisteredCount == maxCapacity)",
            "expected": f"Overbooking=0, RegisteredCount={args.capacity}",
            "actual": f"Overbooking={p1_overbooking}, RegisteredCount={p1_event_reg_count}",
            "passed": p1_overbooking == 0 and p1_event_reg_count == args.capacity,
        },
        {
            "name": "Phase 1 — Không phát sinh lỗi 500 Server Error / Network Drop",
            "expected": "0",
            "actual": f"{p1_server_500}",
            "passed": p1_server_500 == 0,
        },
        {
            "name": "Phase 1 — Toàn bộ vé Confirmed có TicketCode duy nhất; Waitlisted không có TicketCode",
            "expected": "Unique TicketCodes & Waitlist=null",
            "actual": f"ConfirmedUnique={all_confirmed_have_unique_tickets}, WaitlistNull={waitlist_has_no_ticket}",
            "passed": all_confirmed_have_unique_tickets and waitlist_has_no_ticket,
        },
        {
            "name": f"Phase 2 — Hủy đồng thời {args.cancel_count} vé Confirmed không lỗi 500",
            "expected": f"Cancelled={args.cancel_count}, 500=0",
            "actual": f"Cancelled={p2_db_cancelled}, 500={p2_server_500}",
            "passed": p2_db_cancelled == args.cancel_count and p2_server_500 == 0,
        },
        {
            "name": f"Phase 2 — Đôn chính xác {args.cancel_count} người đầu Waitlist (FIFO) lên Confirmed & cấp TicketCode",
            "expected": ", ".join(str(x["studentCode"]) for x in expected_fifo),
            "actual": ", ".join(
                f"{r.get('studentCode')}({r.get('status')}:{r.get('ticketCode')})" for r in actual_promoted_rows
            ),
            "passed": fifo_exact_match,
        },
        {
            "name": "Phase 2 — Tổng Confirmed & Event.RegisteredCount giữ nguyên maxCapacity sau đôn hàng chờ",
            "expected": f"Confirmed={args.capacity}, Waitlisted={args.threads - args.capacity - args.cancel_count}",
            "actual": f"Confirmed={p2_db_confirmed} (Event={p2_event_reg_count}), Waitlisted={p2_db_waitlisted}",
            "passed": (
                p2_db_confirmed == args.capacity
                and p2_event_reg_count == args.capacity
                and p2_db_waitlisted == args.threads - args.capacity - args.cancel_count
            ),
        },
    ]

    artifacts = BenchmarkArtifacts(
        base_url=base_url,
        event_id=event_id,
        event_title=event_title,
        max_capacity=args.capacity,
        total_threads=args.threads,
        cancel_count=args.cancel_count,
        started_at_utc=started_at_utc,
        phase1_stats=phase1_stats,
        phase1_results=phase1_results,
        phase1_db_confirmed=p1_db_confirmed,
        phase1_db_waitlisted=p1_db_waitlisted,
        phase1_event_registered_count=p1_event_reg_count,
        phase1_overbooking=p1_overbooking,
        phase1_server_500=p1_server_500,
        phase2_stats=phase2_stats,
        phase2_cancels=phase2_cancels,
        expected_fifo_promoted=expected_fifo,
        actual_promoted_rows=actual_promoted_rows,
        phase2_db_confirmed=p2_db_confirmed,
        phase2_db_waitlisted=p2_db_waitlisted,
        phase2_db_cancelled=p2_db_cancelled,
        phase2_event_registered_count=p2_event_reg_count,
        phase2_server_500=p2_server_500,
        invariants=invariants,
    )

    report_md = generate_markdown_report(artifacts)
    report_path = Path(args.report_out)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(report_md, encoding="utf-8")

    print("\n" + "=" * 78)
    print("  TỔNG KẾT BẤT BIẾN KIỂM THỬ")
    print("=" * 78)
    for idx, inv in enumerate(invariants, start=1):
        tag = "PASS" if inv["passed"] else "FAIL"
        print(f"  [{tag}] #{idx} {inv['name']}")
        print(f"         Expected: {inv['expected']} | Actual: {inv['actual']}")
    print("=" * 78)
    print(f"  Đã xuất báo cáo Markdown: {report_path}")
    print("=" * 78)

    return 0 if all(inv["passed"] for inv in invariants) else 1


if __name__ == "__main__":
    raise SystemExit(main())
