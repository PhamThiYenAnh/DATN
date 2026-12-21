#!/usr/bin/env bash
# ==============================================================================
# UniEvent Production Restore Script (Linux / Ubuntu Cloud VPS)
# Khoi phuc an toan:
#   1. Xac thuc SHA256SUMS truoc khi cham vao du lieu Production
#   2. Yeu cau xac nhan ro rang (go 'RESTORE') truoc khi ghi de du lieu
#   3. Tam dung Backend API trong luc khoi phuc PostgreSQL de tranh lock Hangfire/EF Core
#   4. Khoi phuc PostgreSQL (pg_restore) + Static Uploads (/app/wwwroot/uploads)
#   5. Tu dong khoi dong lai Backend API
#
# Cach dung:
#   ./restore-system.sh
#   ./restore-system.sh --backup-dir ./backups/backup_20261219_233000
#   ./restore-system.sh --latest
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

BACKUP_DIR=""
BACKUP_ROOT="${BACKUP_ROOT:-${SCRIPT_DIR}/backups}"
USE_LATEST=false
PG_CONTAINER="${PG_CONTAINER:-student-event-postgres}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-student-event-api}"
UPLOADS_VOLUME="${UPLOADS_VOLUME:-}"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/student-event-system/.env}"
PG_USER="${POSTGRES_USER:-}"
PG_DB="${POSTGRES_DB:-}"
SKIP_DB=false
SKIP_UPLOADS=false
SKIP_CHECKSUM=false
FORCE=false

usage() {
  cat <<EOF
Su dung: $(basename "$0") [tuy chon]
  --backup-dir DIR          Thu muc ban backup cu the (vd: ./backups/backup_20261219_020000)
  --backup-root DIR         Thu muc goc chua cac ban backup (mac dinh: ./backups)
  --latest                  Tu dong chon ban backup moi nhat
  --pg-container NAME       Ten container PostgreSQL (mac dinh: student-event-postgres)
  --pg-user USER            User PostgreSQL (doc tu .env hoac 'postgres')
  --pg-db DB                Ten database PostgreSQL (doc tu .env hoac 'student_event_db')
  --backend-container NAME  Ten container Backend API (mac dinh: student-event-api)
  --uploads-volume NAME     Ten Docker volume chua /app/wwwroot/uploads
  --env-file PATH           Duong dan file .env (read-only)
  --skip-db                 Chi khoi phuc uploads, bo qua database
  --skip-uploads            Chi khoi phuc database, bo qua uploads
  --skip-checksum           Bo qua kiem tra SHA256SUMS
  --yes                     Bo qua buoc go xac nhan 'RESTORE' (chi dung cho automation)
  -h, --help                Hien thi huong dan nay
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --backup-dir)        BACKUP_DIR="$2"; shift 2 ;;
    --backup-root)       BACKUP_ROOT="$2"; shift 2 ;;
    --latest)            USE_LATEST=true; shift ;;
    --pg-container)      PG_CONTAINER="$2"; shift 2 ;;
    --pg-user)           PG_USER="$2"; shift 2 ;;
    --pg-db)             PG_DB="$2"; shift 2 ;;
    --backend-container) BACKEND_CONTAINER="$2"; shift 2 ;;
    --uploads-volume)    UPLOADS_VOLUME="$2"; shift 2 ;;
    --env-file)          ENV_FILE="$2"; shift 2 ;;
    --skip-db)           SKIP_DB=true; shift ;;
    --skip-uploads)      SKIP_UPLOADS=true; shift ;;
    --skip-checksum)     SKIP_CHECKSUM=true; shift ;;
    --yes)               FORCE=true; shift ;;
    -h|--help)           usage; exit 0 ;;
    *)
      echo "[ERROR] Tham so khong hop le: $1" >&2
      usage
      exit 1
      ;;
  esac
done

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

if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker chua cai dat hoac daemon khong hoat dong." >&2
  exit 1
fi

# --- Chon ban backup ---
if [[ -z "$BACKUP_DIR" ]]; then
  if [[ ! -d "$BACKUP_ROOT" ]]; then
    echo "[ERROR] Khong tim thay thu muc chua backup: ${BACKUP_ROOT}" >&2
    exit 1
  fi

  mapfile -t AVAILABLE < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name 'backup_*' | sort -r)
  if [[ "${#AVAILABLE[@]}" -eq 0 ]]; then
    echo "[ERROR] Khong co ban backup nao trong: ${BACKUP_ROOT}" >&2
    exit 1
  fi

  if [[ "$USE_LATEST" == "true" ]]; then
    BACKUP_DIR="${AVAILABLE[0]}"
  else
    echo ""
    echo "Danh sach cac ban backup hien co trong ${BACKUP_ROOT}:"
    for i in "${!AVAILABLE[@]}"; do
      printf "  [%d] %s\n" "$((i + 1))" "$(basename "${AVAILABLE[$i]}")"
    done
    echo ""
    read -r -p "Chon so thu tu ban backup muon khoi phuc (1-${#AVAILABLE[@]}, hoac 'q' de huy): " CHOICE
    if [[ "$CHOICE" == "q" || "$CHOICE" == "Q" ]]; then
      echo "Da huy khoi phuc."
      exit 0
    fi
    if ! [[ "$CHOICE" =~ ^[0-9]+$ ]] || (( CHOICE < 1 || CHOICE > ${#AVAILABLE[@]} )); then
      echo "[ERROR] Lua chon khong hop le." >&2
      exit 1
    fi
    BACKUP_DIR="${AVAILABLE[$((CHOICE - 1))]}"
  fi
fi

BACKUP_DIR="$(cd "$BACKUP_DIR" && pwd)"
DB_FILE="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'db_*.dump' | head -n 1 || true)"
UPLOADS_FILE="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'uploads_*.tar.gz' | head -n 1 || true)"

if [[ "$SKIP_DB" == "false" && -z "$DB_FILE" ]]; then
  echo "[ERROR] Khong tim thay tep db_*.dump trong ${BACKUP_DIR}." >&2
  exit 1
fi

if [[ "$SKIP_UPLOADS" == "false" && -z "$UPLOADS_FILE" ]]; then
  echo "[ERROR] Khong tim thay tep uploads_*.tar.gz trong ${BACKUP_DIR}." >&2
  exit 1
fi

# --- Kiem tra SHA256SUMS ---
if [[ "$SKIP_CHECKSUM" == "false" && -f "${BACKUP_DIR}/SHA256SUMS" ]]; then
  echo "[CHECK] Dang kiem tra tinh toan ven SHA-256..."
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$BACKUP_DIR" && sha256sum -c SHA256SUMS)
  elif command -v shasum >/dev/null 2>&1; then
    (cd "$BACKUP_DIR" && shasum -a 256 -c SHA256SUMS)
  else
    echo "[WARN] Khong co sha256sum/shasum, bo qua buoc kiem tra tu dong."
  fi
fi

# --- Canh bao va xac nhan an toan ---
echo ""
echo "=================================================================="
echo "  CANH BAO: THAO TAC KHOI PHUC SE GHI DE DU LIEU HIEN TAI!"
echo "=================================================================="
echo "  Nguon backup : ${BACKUP_DIR}"
if [[ "$SKIP_DB" == "false" ]]; then
  echo "  Database     : XOA & GHI DE '${PG_DB}' tren '${PG_CONTAINER}' tu $(basename "$DB_FILE")"
fi
if [[ "$SKIP_UPLOADS" == "false" ]]; then
  echo "  Uploads      : XOA & GHI DE /app/wwwroot/uploads tu $(basename "$UPLOADS_FILE")"
fi
echo "=================================================================="
echo ""

if [[ "$FORCE" == "false" ]]; then
  read -r -p "Go chinh xac tu 'RESTORE' de xac nhan tiep tuc (nhan Enter de huy): " CONFIRM
  if [[ "$CONFIRM" != "RESTORE" ]]; then
    echo "[ABORT] Xac nhan khong khop. Da huy thao tac khoi phuc, du lieu hien tai duoc giu nguyen."
    exit 1
  fi
fi

if [[ "$SKIP_DB" == "false" && "$(docker inspect -f '{{.State.Running}}' "$PG_CONTAINER" 2>/dev/null || true)" != "true" ]]; then
  echo "[ERROR] Container PostgreSQL '${PG_CONTAINER}' chua chay." >&2
  exit 1
fi

BACKEND_WAS_RUNNING=false
if [[ "$(docker inspect -f '{{.State.Running}}' "$BACKEND_CONTAINER" 2>/dev/null || true)" == "true" ]]; then
  BACKEND_WAS_RUNNING=true
fi

CONTAINER_DB_TMP=""
CONTAINER_UPLOADS_TMP=""

cleanup_and_restart() {
  if [[ -n "$CONTAINER_DB_TMP" ]]; then
    docker exec "$PG_CONTAINER" rm -f "$CONTAINER_DB_TMP" >/dev/null 2>&1 || true
  fi
  if [[ -n "$CONTAINER_UPLOADS_TMP" ]]; then
    docker exec "$BACKEND_CONTAINER" rm -f "$CONTAINER_UPLOADS_TMP" >/dev/null 2>&1 || true
  fi
  if [[ "$BACKEND_WAS_RUNNING" == "true" ]]; then
    if [[ "$(docker inspect -f '{{.State.Running}}' "$BACKEND_CONTAINER" 2>/dev/null || true)" != "true" ]]; then
      echo "[4/4] Dang khoi dong lai container Backend '${BACKEND_CONTAINER}'..."
      docker start "$BACKEND_CONTAINER" >/dev/null
    fi
  fi
}
trap cleanup_and_restart EXIT

if [[ "$BACKEND_WAS_RUNNING" == "true" ]]; then
  echo "[1/4] Tam dung container Backend '${BACKEND_CONTAINER}' de ngat ket noi DB/Hangfire..."
  docker stop "$BACKEND_CONTAINER" >/dev/null
else
  echo "[1/4] Container Backend '${BACKEND_CONTAINER}' hien dang dung."
fi

# --- 2. Khoi phuc PostgreSQL ---
if [[ "$SKIP_DB" == "false" ]]; then
  DB_BASENAME="$(basename "$DB_FILE")"
  CONTAINER_DB_TMP="/tmp/restore_${DB_BASENAME}"
  echo "[2/4] Dang khoi phuc PostgreSQL database '${PG_DB}' tu ${DB_BASENAME}..."

  docker cp "$DB_FILE" "${PG_CONTAINER}:${CONTAINER_DB_TMP}"
  docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${PG_DB}' AND pid <> pg_backend_pid();" >/dev/null
  docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS \"${PG_DB}\";"
  docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -v ON_ERROR_STOP=1 \
    -c "CREATE DATABASE \"${PG_DB}\" OWNER \"${PG_USER}\";"
  docker exec "$PG_CONTAINER" pg_restore -U "$PG_USER" -d "$PG_DB" --no-owner --no-acl --exit-on-error "$CONTAINER_DB_TMP"
  docker exec "$PG_CONTAINER" rm -f "$CONTAINER_DB_TMP"
  CONTAINER_DB_TMP=""

  echo "      [OK] Da khoi phuc PostgreSQL database '${PG_DB}' thanh cong!"
else
  echo "[2/4] Bo qua khoi phuc Database (--skip-db)."
fi

# --- 3. Khoi phuc Uploads ---
if [[ "$SKIP_UPLOADS" == "false" ]]; then
  UPLOADS_BASENAME="$(basename "$UPLOADS_FILE")"
  echo "[3/4] Dang khoi phuc tep tinh uploads tu ${UPLOADS_BASENAME}..."
  RESTORED_UPLOADS=false

  if [[ -n "$UPLOADS_VOLUME" ]]; then
    docker run --rm \
      -v "${UPLOADS_VOLUME}:/target" \
      -v "${BACKUP_DIR}:/backup:ro" \
      alpine:3.20 sh -c "find /target -mindepth 1 -delete && tar -xzf /backup/${UPLOADS_BASENAME} -C /target"
    RESTORED_UPLOADS=true
  else
    MOUNT_INFO="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/wwwroot/uploads"}}{{.Type}}|{{.Name}}|{{.Source}}{{end}}{{end}}' "$BACKEND_CONTAINER" 2>/dev/null || true)"
    if [[ -n "$MOUNT_INFO" ]]; then
      IFS='|' read -r M_TYPE M_NAME M_SRC <<< "$MOUNT_INFO"
      if [[ "$M_TYPE" == "volume" && -n "$M_NAME" ]]; then
        echo "      Khoi phuc vao Docker named volume: ${M_NAME}"
        docker run --rm \
          -v "${M_NAME}:/target" \
          -v "${BACKUP_DIR}:/backup:ro" \
          alpine:3.20 sh -c "find /target -mindepth 1 -delete && tar -xzf /backup/${UPLOADS_BASENAME} -C /target"
        RESTORED_UPLOADS=true
      elif [[ "$M_TYPE" == "bind" && -n "$M_SRC" ]]; then
        echo "      Khoi phuc vao bind mount: ${M_SRC}"
        docker run --rm \
          -v "${M_SRC}:/target" \
          -v "${BACKUP_DIR}:/backup:ro" \
          alpine:3.20 sh -c "find /target -mindepth 1 -delete && tar -xzf /backup/${UPLOADS_BASENAME} -C /target"
        RESTORED_UPLOADS=true
      fi
    fi
  fi

  if [[ "$RESTORED_UPLOADS" == "false" ]]; then
    echo "      Khoi phuc truc tiep vao /app/wwwroot/uploads trong container '${BACKEND_CONTAINER}'..."
    docker start "$BACKEND_CONTAINER" >/dev/null
    BACKEND_WAS_RUNNING=true
    CONTAINER_UPLOADS_TMP="/tmp/restore_${UPLOADS_BASENAME}"
    docker cp "$UPLOADS_FILE" "${BACKEND_CONTAINER}:${CONTAINER_UPLOADS_TMP}"
    docker exec "$BACKEND_CONTAINER" sh -c "mkdir -p /app/wwwroot/uploads && find /app/wwwroot/uploads -mindepth 1 -delete && tar -xzf ${CONTAINER_UPLOADS_TMP} -C /app/wwwroot/uploads"
    docker exec "$BACKEND_CONTAINER" rm -f "$CONTAINER_UPLOADS_TMP"
    CONTAINER_UPLOADS_TMP=""
  fi
  echo "      [OK] Da khoi phuc tep tinh uploads thanh cong!"
else
  echo "[3/4] Bo qua khoi phuc Uploads (--skip-uploads)."
fi

# Khoi dong lai backend ngay (cleanup_and_restart se xac nhan lai khi thoat)
if [[ "$BACKEND_WAS_RUNNING" == "true" ]]; then
  if [[ "$(docker inspect -f '{{.State.Running}}' "$BACKEND_CONTAINER" 2>/dev/null || true)" != "true" ]]; then
    echo "[4/4] Dang khoi dong lai container Backend '${BACKEND_CONTAINER}'..."
    docker start "$BACKEND_CONTAINER" >/dev/null
  fi
fi

echo ""
echo "=================================================================="
echo "  KHOI PHUC HE THONG HOAN TAT THANH CONG!"
echo "=================================================================="
echo "  Kiem tra log API: docker logs ${BACKEND_CONTAINER} --tail 25"
echo "=================================================================="
