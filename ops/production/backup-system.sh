#!/usr/bin/env bash
# ==============================================================================
# UniEvent Production Backup Script (Linux / Ubuntu Cloud VPS)
# Sao luu toan dien:
#   1. PostgreSQL 16 Database (pg_dump -Fc + xac thuc pg_restore --list)
#   2. Static Uploads (/app/wwwroot/uploads: posters, minh chung, PDF chung nhan)
#   3. Tao SHA256SUMS + manifest.json theo timestamp (backup_YYYYMMDD_HHMMSS)
#   4. Tu dong don cac ban backup cu qua 14 ngay (mac dinh RETENTION_DAYS=14)
#
# Cach dung:
#   ./backup-system.sh
#   ./backup-system.sh --backup-root /var/backups/unievent --retention-days 14
#   ./backup-system.sh --uploads-volume student-event-system_uploads_data
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

BACKUP_ROOT="${BACKUP_ROOT:-${SCRIPT_DIR}/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
PG_CONTAINER="${PG_CONTAINER:-student-event-postgres}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-student-event-api}"
UPLOADS_VOLUME="${UPLOADS_VOLUME:-}"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/student-event-system/.env}"
PG_USER="${POSTGRES_USER:-}"
PG_DB="${POSTGRES_DB:-}"

usage() {
  cat <<EOF
Su dung: $(basename "$0") [tuy chon]
  --backup-root DIR         Thu muc goc chua cac ban backup (mac dinh: ./backups)
  --retention-days N        So ngay giu lai ban backup (mac dinh: 14)
  --pg-container NAME       Ten container PostgreSQL (mac dinh: student-event-postgres)
  --pg-user USER            User PostgreSQL (tu dong doc tu .env hoac 'postgres')
  --pg-db DB                Ten database PostgreSQL (tu dong doc tu .env hoac 'student_event_db')
  --backend-container NAME  Ten container Backend API (mac dinh: student-event-api)
  --uploads-volume NAME     Ten Docker volume chua /app/wwwroot/uploads (tu dong phat hien neu bo trong)
  --env-file PATH           Duong dan file .env (read-only)
  -h, --help                Hien thi huong dan nay
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --backup-root)       BACKUP_ROOT="$2"; shift 2 ;;
    --retention-days)    RETENTION_DAYS="$2"; shift 2 ;;
    --pg-container)      PG_CONTAINER="$2"; shift 2 ;;
    --pg-user)           PG_USER="$2"; shift 2 ;;
    --pg-db)             PG_DB="$2"; shift 2 ;;
    --backend-container) BACKEND_CONTAINER="$2"; shift 2 ;;
    --uploads-volume)    UPLOADS_VOLUME="$2"; shift 2 ;;
    --env-file)          ENV_FILE="$2"; shift 2 ;;
    -h|--help)           usage; exit 0 ;;
    *)
      echo "[ERROR] Tham so khong hop le: $1" >&2
      usage
      exit 1
      ;;
  esac
done

# Doc read-only bien tu file .env neu co
read_env_var() {
  local file="$1"
  local key="$2"
  if [[ -f "$file" ]]; then
    local val
    val="$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 | cut -d'=' -f2- | tr -d '\r' | sed -E 's/^["'\'']|["'\'']$//g')"
    printf '%s' "$val"
  fi
}

if [[ -z "$PG_USER" ]]; then
  PG_USER="$(read_env_var "$ENV_FILE" "POSTGRES_USER")"
  PG_USER="${PG_USER:-postgres}"
fi

if [[ -z "$PG_DB" ]]; then
  PG_DB="$(read_env_var "$ENV_FILE" "POSTGRES_DB")"
  PG_DB="${PG_DB:-student_event_db}"
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "[ERROR] Khong tim thay lenh 'docker'." >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker daemon khong hoat dong hoac khong du quyen truy cap Docker socket." >&2
  exit 1
fi

if [[ "$(docker inspect -f '{{.State.Running}}' "$PG_CONTAINER" 2>/dev/null || true)" != "true" ]]; then
  echo "[ERROR] Container PostgreSQL '${PG_CONTAINER}' khong ton tai hoac chua chay." >&2
  exit 1
fi

compute_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    openssl dgst -sha256 "$1" | awk '{print $NF}'
  fi
}

file_size_bytes() {
  stat -c%s "$1" 2>/dev/null || stat -f%z "$1"
}

TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
CREATED_UTC="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

mkdir -p "$BACKUP_ROOT"
BACKUP_ROOT="$(cd "$BACKUP_ROOT" && pwd)"
RUN_DIR="${BACKUP_ROOT}/backup_${TIMESTAMP}"
mkdir -p "$RUN_DIR"

DB_FILENAME="db_${TIMESTAMP}.dump"
DB_LOCAL_PATH="${RUN_DIR}/${DB_FILENAME}"
UPLOADS_FILENAME="uploads_${TIMESTAMP}.tar.gz"
UPLOADS_LOCAL_PATH="${RUN_DIR}/${UPLOADS_FILENAME}"

CONTAINER_DB_TMP="/tmp/${DB_FILENAME}"
CONTAINER_UPLOADS_TMP="/tmp/${UPLOADS_FILENAME}"

cleanup_tmp() {
  docker exec "$PG_CONTAINER" rm -f "$CONTAINER_DB_TMP" >/dev/null 2>&1 || true
  docker exec "$BACKEND_CONTAINER" rm -f "$CONTAINER_UPLOADS_TMP" >/dev/null 2>&1 || true
}
trap cleanup_tmp EXIT

echo "=================================================================="
echo "  UNIEVENT PRODUCTION BACKUP - ${TIMESTAMP}"
echo "=================================================================="
echo "  Thu muc luu : ${RUN_DIR}"
echo "  Database    : ${PG_DB} (container: ${PG_CONTAINER}, user: ${PG_USER})"
echo "  Backend     : ${BACKEND_CONTAINER}"
echo "  Luu tru toi : ${RETENTION_DAYS} ngay"
echo ""

# --- 1. Sao luu PostgreSQL (pg_dump -Fc) ---
echo "[1/4] Dang sao luu PostgreSQL bang pg_dump -Fc..."
docker exec "$PG_CONTAINER" pg_dump -U "$PG_USER" -d "$PG_DB" -Fc --no-owner --no-acl -f "$CONTAINER_DB_TMP"
docker exec "$PG_CONTAINER" pg_restore --list "$CONTAINER_DB_TMP" >/dev/null
docker cp "${PG_CONTAINER}:${CONTAINER_DB_TMP}" "$DB_LOCAL_PATH"
docker exec "$PG_CONTAINER" rm -f "$CONTAINER_DB_TMP"

DB_SIZE="$(file_size_bytes "$DB_LOCAL_PATH")"
DB_SHA256="$(compute_sha256 "$DB_LOCAL_PATH")"
echo "      [OK] Database dump: ${DB_FILENAME} (${DB_SIZE} bytes)"

# --- 2. Sao luu du lieu tep tinh uploads ---
echo "[2/4] Dang sao luu tep tinh uploads (/app/wwwroot/uploads)..."
UPLOADS_SOURCE=""

if [[ -n "$UPLOADS_VOLUME" ]]; then
  UPLOADS_SOURCE="volume:${UPLOADS_VOLUME}"
  docker run --rm \
    -v "${UPLOADS_VOLUME}:/source:ro" \
    -v "${RUN_DIR}:/backup" \
    alpine:3.20 tar -czf "/backup/${UPLOADS_FILENAME}" -C /source .
else
  MOUNT_INFO="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/wwwroot/uploads"}}{{.Type}}|{{.Name}}|{{.Source}}{{end}}{{end}}' "$BACKEND_CONTAINER" 2>/dev/null || true)"
  if [[ -n "$MOUNT_INFO" ]]; then
    IFS='|' read -r M_TYPE M_NAME M_SRC <<< "$MOUNT_INFO"
    if [[ "$M_TYPE" == "volume" && -n "$M_NAME" ]]; then
      UPLOADS_SOURCE="volume:${M_NAME}"
      echo "      Phat hien Docker named volume: ${M_NAME}"
      docker run --rm \
        -v "${M_NAME}:/source:ro" \
        -v "${RUN_DIR}:/backup" \
        alpine:3.20 tar -czf "/backup/${UPLOADS_FILENAME}" -C /source .
    elif [[ "$M_TYPE" == "bind" && -n "$M_SRC" ]]; then
      UPLOADS_SOURCE="bind:${M_SRC}"
      echo "      Phat hien bind mount: ${M_SRC}"
      docker run --rm \
        -v "${M_SRC}:/source:ro" \
        -v "${RUN_DIR}:/backup" \
        alpine:3.20 tar -czf "/backup/${UPLOADS_FILENAME}" -C /source .
    fi
  fi

  if [[ -z "$UPLOADS_SOURCE" ]]; then
    if [[ "$(docker inspect -f '{{.State.Running}}' "$BACKEND_CONTAINER" 2>/dev/null || true)" == "true" ]]; then
      echo "      [WARN] Container '${BACKEND_CONTAINER}' chua mount persistent volume tai /app/wwwroot/uploads."
      echo "             Dang sao luu truc tiep tu container (Production nen mount volume 'uploads_data')."
      UPLOADS_SOURCE="container:${BACKEND_CONTAINER}:/app/wwwroot/uploads"
      docker exec "$BACKEND_CONTAINER" sh -c "mkdir -p /app/wwwroot/uploads && tar -czf ${CONTAINER_UPLOADS_TMP} -C /app/wwwroot/uploads ."
      docker cp "${BACKEND_CONTAINER}:${CONTAINER_UPLOADS_TMP}" "$UPLOADS_LOCAL_PATH"
      docker exec "$BACKEND_CONTAINER" rm -f "$CONTAINER_UPLOADS_TMP"
    else
      echo "      [WARN] Khong tim thay volume uploads va '${BACKEND_CONTAINER}' chua chay. Tao tep uploads rong."
      UPLOADS_SOURCE="empty:backend-not-running"
      docker run --rm -v "${RUN_DIR}:/backup" alpine:3.20 sh -c "mkdir -p /tmp/empty && tar -czf /backup/${UPLOADS_FILENAME} -C /tmp/empty ."
    fi
  fi
fi

UPLOADS_SIZE="$(file_size_bytes "$UPLOADS_LOCAL_PATH")"
UPLOADS_SHA256="$(compute_sha256 "$UPLOADS_LOCAL_PATH")"
echo "      [OK] Uploads archive: ${UPLOADS_FILENAME} (${UPLOADS_SIZE} bytes, nguon: ${UPLOADS_SOURCE})"

# --- 3. Ghi SHA256SUMS & manifest.json ---
echo "[3/4] Dang ghi SHA256SUMS va manifest.json..."
printf '%s  %s\n%s  %s\n' "$DB_SHA256" "$DB_FILENAME" "$UPLOADS_SHA256" "$UPLOADS_FILENAME" > "${RUN_DIR}/SHA256SUMS"

cat > "${RUN_DIR}/manifest.json" <<EOF
{
  "timestamp": "${TIMESTAMP}",
  "createdAtUtc": "${CREATED_UTC}",
  "postgresContainer": "${PG_CONTAINER}",
  "database": "${PG_DB}",
  "postgresUser": "${PG_USER}",
  "backendContainer": "${BACKEND_CONTAINER}",
  "uploadsSource": "${UPLOADS_SOURCE}",
  "retentionDays": ${RETENTION_DAYS},
  "files": [
    {
      "name": "${DB_FILENAME}",
      "type": "postgresql-custom-dump",
      "sizeBytes": ${DB_SIZE},
      "sha256": "${DB_SHA256}"
    },
    {
      "name": "${UPLOADS_FILENAME}",
      "type": "uploads-tar-gz",
      "sizeBytes": ${UPLOADS_SIZE},
      "sha256": "${UPLOADS_SHA256}"
    }
  ]
}
EOF

# --- 4. Don dep ban backup cu qua RETENTION_DAYS ngay ---
echo "[4/4] Dang kiem tra va don cac ban backup cu qua ${RETENTION_DAYS} ngay..."
PRUNED_COUNT=0
while IFS= read -r -d '' old_dir; do
  if [[ "$old_dir" != "$RUN_DIR" ]]; then
    echo "      [PRUNE] Xoa ban backup cu: $(basename "$old_dir")"
    rm -rf "$old_dir"
    PRUNED_COUNT=$((PRUNED_COUNT + 1))
  fi
done < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name 'backup_*' -mtime "+${RETENTION_DAYS}" -print0)

if [[ "$PRUNED_COUNT" -eq 0 ]]; then
  echo "      Khong co ban backup nao vuot qua ${RETENTION_DAYS} ngay."
fi

echo ""
echo "=================================================================="
echo "  SAO LUU HOAN TAT THANH CONG!"
echo "=================================================================="
echo "  Duong dan : ${RUN_DIR}"
echo "  DB Dump   : ${DB_FILENAME} (SHA256: ${DB_SHA256:0:16}...)"
echo "  Uploads   : ${UPLOADS_FILENAME} (SHA256: ${UPLOADS_SHA256:0:16}...)"
echo "  Da don    : ${PRUNED_COUNT} ban backup cu (> ${RETENTION_DAYS} ngay)"
echo "=================================================================="
