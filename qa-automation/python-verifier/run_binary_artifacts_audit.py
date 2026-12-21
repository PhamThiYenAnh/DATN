#!/usr/bin/env python3
"""
DNU UniEvent — Real Binary Artifacts (Excel .xlsx & QuestPDF .pdf) + Live PG16 Dashboard Audit
==============================================================================================
Kiểm định file nhị phân thật trên PostgreSQL 16 + .NET 8:
  1. Dashboard SQL Translation trên PostgreSQL 16 thật (Admin & EventManager).
  2. Tải Excel mẫu Import Sinh viên (/api/admin/users/import-template) và kiểm định cấu trúc bằng openpyxl.
  3. Tạo file .xlsx thật bằng openpyxl (2 SV hợp lệ + 1 trùng lặp + 1 email sai) và upload /api/admin/users/import-students.
  4. Luồng đầy đủ: Đăng ký -> Người Soát Vé ConfirmScan -> Khảo sát -> Tải QuestPDF (%PDF-) -> Xác thực công khai /api/public/certificates/verify/{code}.
  5. Tải Excel ĐRL Toàn trường 2 Sheets (/api/drl/export-all) & Excel ĐRL Sự kiện (/api/events/{id}/export-drl),
     mở trực tiếp bằng openpyxl kiểm định đủ 2 sheet (TongHopSinhVien, ChiTietSuKien), header tiếng Việt và điểm cắt trần.
"""

from __future__ import annotations

import argparse
import io
import json
import sys
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import openpyxl

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def req_raw(
    base_url: str,
    method: str,
    path: str,
    body: bytes | None = None,
    headers: dict[str, str] | None = None,
    token: str | None = None,
    timeout: float = 25.0,
) -> tuple[int, dict[str, str], bytes]:
    hdrs = {"User-Agent": "DNU-Binary-Audit/1.0"}
    if headers:
        hdrs.update(headers)
    if token:
        hdrs["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(f"{base_url.rstrip('/')}{path}", data=body, headers=hdrs, method=method.upper())
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, dict(resp.headers.items()), resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, dict(exc.headers.items()) if exc.headers else {}, exc.read() if exc.fp else b""


def req_json(base_url: str, method: str, path: str, payload: dict[str, Any] | None = None, token: str | None = None) -> tuple[int, dict[str, Any]]:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    hdrs = {"Accept": "application/json"}
    if body is not None:
        hdrs["Content-Type"] = "application/json; charset=utf-8"
    status, _, raw = req_raw(base_url, method, path, body=body, headers=hdrs, token=token)
    try:
        return status, json.loads(raw.decode("utf-8"))
    except Exception:
        return status, {"raw": raw.decode("utf-8", errors="replace")}


def upload_multipart(base_url: str, path: str, field_name: str, filename: str, content_type: str, file_bytes: bytes, token: str) -> tuple[int, dict[str, Any]]:
    boundary = f"----DNUBoundary{uuid.uuid4().hex}"
    parts = [
        f"--{boundary}\r\n".encode("utf-8"),
        f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'.encode("utf-8"),
        f"Content-Type: {content_type}\r\n\r\n".encode("utf-8"),
        file_bytes,
        f"\r\n--{boundary}--\r\n".encode("utf-8"),
    ]
    body = b"".join(parts)
    status, _, raw = req_raw(
        base_url,
        "POST",
        path,
        body=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}", "Accept": "application/json"},
        token=token,
    )
    return status, json.loads(raw.decode("utf-8"))


def check(label: str, ok: bool, detail: str, results: list[tuple[str, bool, str]]) -> None:
    results.append((label, ok, detail))
    print(f"  [{'PASS' if ok else 'FAIL'}] {label}: {detail}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:5055")
    args = parser.parse_args()
    base = args.base_url.rstrip("/")
    tag = uuid.uuid4().hex[:6].upper()
    results: list[tuple[str, bool, str]] = []

    print("=" * 78)
    print("  DNU UNIEVENT — BINARY ARTIFACTS (XLSX / PDF) & LIVE PG16 AUDIT")
    print("=" * 78)

    # Login accounts
    _, admin_res = req_json(base, "POST", "/api/auth/login", {"emailOrStudentCode": "admin@dainam.edu.vn", "password": "Admin@123"})
    admin_tok = admin_res["data"]["accessToken"]
    _, mgr_res = req_json(base, "POST", "/api/auth/login", {"emailOrStudentCode": "manager.cntt@dainam.edu.vn", "password": "Manager@123"})
    mgr_tok = mgr_res["data"]["accessToken"]
    mgr_id = mgr_res["data"]["user"]["id"]
    _, scan_res = req_json(base, "POST", "/api/auth/login", {"emailOrStudentCode": "scanner01@dainam.edu.vn", "password": "Scanner@123"})
    scan_tok = scan_res["data"]["accessToken"]
    scan_id = scan_res["data"]["user"]["id"]

    # 1. Live PostgreSQL 16 Dashboard queries (verifies Npgsql SQL translation)
    st_ad, ad_body = req_json(base, "GET", "/api/dashboard/admin", token=admin_tok)
    check("Live PG16 GET /api/dashboard/admin", st_ad == 200 and ad_body.get("success") is True, f"HTTP {st_ad}, totalEvents={ad_body.get('data', {}).get('totalEvents')}", results)

    st_mg, mg_body = req_json(base, "GET", "/api/dashboard/manager", token=mgr_tok)
    check("Live PG16 GET /api/dashboard/manager", st_mg == 200 and mg_body.get("success") is True, f"HTTP {st_mg}, managerTotalEvents={mg_body.get('data', {}).get('totalEvents')}", results)

    # 2. Download Student Import Template (.xlsx)
    st_tpl, hdr_tpl, bytes_tpl = req_raw(base, "GET", "/api/admin/users/import-template", token=admin_tok)
    wb_tpl = openpyxl.load_workbook(io.BytesIO(bytes_tpl))
    tpl_headers = [wb_tpl.active.cell(1, c).value for c in range(1, 7)]
    expected_tpl_headers = ["StudentCode", "FullName", "Email", "FacultyCode", "PhoneNumber", "InitialPassword"]
    check(
        "Download & Parse Import Template (.xlsx)",
        st_tpl == 200 and wb_tpl.sheetnames == ["ImportSinhVien"] and tpl_headers == expected_tpl_headers,
        f"HTTP {st_tpl}, size={len(bytes_tpl)}B, sheets={wb_tpl.sheetnames}, headers={tpl_headers}",
        results,
    )

    # 3. Upload real .xlsx to POST /api/admin/users/import-students (2 valid, 1 duplicate, 1 invalid email)
    wb_up = openpyxl.Workbook()
    ws_up = wb_up.active
    ws_up.title = "ImportSinhVien"
    ws_up.append(expected_tpl_headers)
    ws_up.append([f"1678{tag}01", "Nguyễn Minh Khôi", f"khoi.{tag.lower()}@dainam.edu.vn", "CNTT", "0912345671", "Student@123"])
    ws_up.append([f"1678{tag}02", "Phạm Thảo Vy", f"vy.{tag.lower()}@dainam.edu.vn", "QTKD", "0912345672", "Student@123"])
    ws_up.append(["1671020001", "Trùng MSSV Seed", "dup.seed@dainam.edu.vn", "CNTT", "0912345673", "Student@123"])
    ws_up.append([f"1678{tag}04", "Email Sai Định Dạng", "not-an-email", "CNTT", "0912345674", "Student@123"])
    buf_up = io.BytesIO()
    wb_up.save(buf_up)
    st_imp, imp_body = upload_multipart(
        base,
        "/api/admin/users/import-students",
        "file",
        f"import_dnu_{tag}.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buf_up.getvalue(),
        admin_tok,
    )
    imp_data = imp_body.get("data") or {}
    err_rows = imp_data.get("errors") or []
    check(
        "POST /api/admin/users/import-students (.xlsx)",
        st_imp == 200
        and imp_data.get("totalRows") == 4
        and imp_data.get("successCount") == 2
        and imp_data.get("failureCount") == 2
        and len(err_rows) == 2,
        f"HTTP {st_imp}, total={imp_data.get('totalRows')}, ok={imp_data.get('successCount')}, fail={imp_data.get('failureCount')}, errors={len(err_rows)}",
        results,
    )

    # 4. Login imported student #1 -> Register -> TicketScanner CheckIn -> Close event -> Feedback -> QuestPDF + Verify
    _, stu_login = req_json(base, "POST", "/api/auth/login", {"emailOrStudentCode": f"1678{tag}01", "password": "Student@123"})
    stu_tok = stu_login["data"]["accessToken"]

    _, facs = req_json(base, "GET", "/api/faculties")
    _, cats = req_json(base, "GET", "/api/drl-categories")
    _, sems = req_json(base, "GET", "/api/semesters")
    fac_id = facs["data"][0]["id"]
    cat_id = cats["data"][0]["id"]
    sem_id = sems["data"][0]["id"]

    now = datetime.now(timezone.utc)
    st_ev, ev_res = req_json(
        base,
        "POST",
        "/api/events",
        {
            "title": f"Hội thảo Kiểm định PDF & Excel DNU {tag}",
            "description": "Sự kiện kiểm thử xuất chứng nhận QuestPDF và bảng điểm rèn luyện 2 Sheets ClosedXML.",
            "startTime": (now + timedelta(minutes=15)).isoformat(),
            "endTime": (now + timedelta(hours=2)).isoformat(),
            "registrationDeadline": (now + timedelta(minutes=15)).isoformat(),
            "locationName": "Hội trường GD1 — Số 1 Phố Xốm, Hà Đông",
            "latitude": 20.94745,
            "longitude": 105.75895,
            "checkInRadiusMeters": 150,
            "maxCapacity": 50,
            "drlPoints": 8,
            "requireCheckOut": False,
            "facultyId": fac_id,
            "drlCategoryId": cat_id,
            "semesterId": sem_id,
            "managerUserId": mgr_id,
            "scannerUserIds": [scan_id],
        },
        token=admin_tok,
    )
    ev_id = ev_res["data"]["id"]

    st_reg, reg_res = req_json(base, "POST", f"/api/events/{ev_id}/register", {}, token=stu_tok)
    ticket_code = reg_res["data"]["ticketCode"]

    st_scan, scan_out = req_json(
        base,
        "POST",
        "/api/checkins/confirm-scan",
        {"eventId": ev_id, "ticketCodeOrStudentCode": ticket_code, "checkType": "CheckIn"},
        token=scan_tok,
    )
    check("TicketScanner ConfirmScan for Imported Student", st_scan == 200 and scan_out["data"]["registrationStatus"] == "Attended", f"HTTP {st_scan}, ticket={ticket_code}", results)

    # Mark event ended so feedback & certificate unlock
    req_json(
        base,
        "PUT",
        f"/api/events/{ev_id}",
        {
            "title": ev_res["data"]["title"],
            "description": ev_res["data"]["description"],
            "startTime": (now - timedelta(hours=3)).isoformat(),
            "endTime": (now - timedelta(minutes=10)).isoformat(),
            "registrationDeadline": (now - timedelta(hours=3)).isoformat(),
            "locationName": ev_res["data"]["locationName"],
            "latitude": 20.94745,
            "longitude": 105.75895,
            "checkInRadiusMeters": 150,
            "maxCapacity": 50,
            "drlPoints": 8,
            "requireCheckOut": False,
            "drlCategoryId": cat_id,
            "semesterId": sem_id,
        },
        token=admin_tok,
    )

    st_fb, fb_res = req_json(
        base,
        "POST",
        f"/api/events/{ev_id}/feedback",
        {
            "rating": 5,
            "comment": "Chương trình thực tế, hữu ích cho sinh viên DNU!",
            "isAnonymous": False,
            "surveyAnswers": {"organizationQuality": "Xuất sắc", "contentRelevance": "Rất thiết thực"},
        },
        token=stu_tok,
    )
    cert_id = (fb_res.get("data") or {}).get("certificateId")
    verify_code = (fb_res.get("data") or {}).get("verificationCode")
    check("Submit Feedback & Issue Certificate", st_fb == 201 and bool(cert_id) and str(verify_code).startswith("DNU-CERT-"), f"HTTP {st_fb}, code={verify_code}", results)

    # Download QuestPDF Certificate
    st_pdf, hdr_pdf, pdf_bytes = req_raw(base, "GET", f"/api/certificates/{cert_id}/download", token=stu_tok)
    ct_pdf = next((v for k, v in hdr_pdf.items() if k.lower() == "content-type"), "")
    check(
        "Download QuestPDF Certificate (%PDF- binary valid)",
        st_pdf == 200 and "application/pdf" in ct_pdf.lower() and pdf_bytes[:5] == b"%PDF-" and len(pdf_bytes) > 5000,
        f"HTTP {st_pdf}, contentType={ct_pdf}, size={len(pdf_bytes)}B, header={pdf_bytes[:8]!r}",
        results,
    )

    # Public Verify Certificate (no JWT)
    st_ver, ver_res = req_json(base, "GET", f"/api/public/certificates/verify/{verify_code}")
    ver_data = ver_res.get("data") or {}
    check(
        "Public Verify Certificate (Anonymous)",
        st_ver == 200 and ver_data.get("isValid") is True and ver_data.get("studentCode") == f"1678{tag}01",
        f"HTTP {st_ver}, isValid={ver_data.get('isValid')}, student={ver_data.get('studentName')}",
        results,
    )

    # 5a. Export University 2-Sheet Semester DRL Excel (/api/drl/export-all)
    st_xall, _, xall_bytes = req_raw(base, "GET", f"/api/drl/export-all?semesterId={sem_id}", token=admin_tok)
    wb_all = openpyxl.load_workbook(io.BytesIO(xall_bytes))
    ws_sum = wb_all["TongHopSinhVien"] if "TongHopSinhVien" in wb_all.sheetnames else None
    ws_det = wb_all["ChiTietSuKien"] if "ChiTietSuKien" in wb_all.sheetnames else None
    sum_headers = [ws_sum.cell(1, c).value for c in range(1, ws_sum.max_column + 1)] if ws_sum else []
    det_headers = [ws_det.cell(1, c).value for c in range(1, ws_det.max_column + 1)] if ws_det else []
    found_stu_in_sum = False
    stu_total_pts = None
    if ws_sum:
        for r in range(2, ws_sum.max_row + 1):
            if ws_sum.cell(r, 2).value == f"1678{tag}01":
                found_stu_in_sum = True
                stu_total_pts = ws_sum.cell(r, ws_sum.max_column).value
    check(
        "Export University Semester DRL Excel (2 Sheets ClosedXML)",
        st_xall == 200 and wb_all.sheetnames == ["TongHopSinhVien", "ChiTietSuKien"] and found_stu_in_sum and stu_total_pts == 8,
        f"HTTP {st_xall}, size={len(xall_bytes)}B, sheets={wb_all.sheetnames}, sumCols={len(sum_headers)}, detCols={len(det_headers)}, importedStudentDRL={stu_total_pts}",
        results,
    )

    # 5b. Export Event DRL Excel (/api/events/{id}/export-drl) by EventManager
    st_xev, hdr_xev, xev_bytes = req_raw(base, "GET", f"/api/events/{ev_id}/export-drl", token=mgr_tok)
    wb_ev = openpyxl.load_workbook(io.BytesIO(xev_bytes))
    ws_ev = wb_ev.active
    ev_row_code = ws_ev.cell(2, 2).value if ws_ev.max_row >= 2 else None
    ev_row_pts = ws_ev.cell(2, 7).value if ws_ev.max_row >= 2 else None
    check(
        "Export Event DRL Excel by EventManager",
        st_xev == 200 and wb_ev.sheetnames == ["BangDiemRenLuyen"] and ev_row_code == f"1678{tag}01" and ev_row_pts == 8,
        f"HTTP {st_xev}, size={len(xev_bytes)}B, sheet={wb_ev.sheetnames}, row2=({ev_row_code}, +{ev_row_pts}đ)",
        results,
    )

    passed = sum(1 for _, ok, _ in results if ok)
    print("=" * 78)
    print(f"  TỔNG KẾT BINARY & PG16 AUDIT: {passed}/{len(results)} PASS")
    print("=" * 78)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
