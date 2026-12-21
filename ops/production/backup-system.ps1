<#
.SYNOPSIS
    Sao luu toan dien Production: PostgreSQL 16 (pg_dump -Fc) + du lieu tep tinh uploads (poster, minh chung, PDF chung nhan).

.DESCRIPTION
    - Sao luu PostgreSQL bang pg_dump dinh dang custom nen (-Fc) an toan nhi phan tren Windows PowerShell 5.1/7+.
    - Kiem tra tinh toan ven ban dump ngay bang pg_restore --list.
    - Sao luu toan bo tep tinh uploads (/app/wwwroot/uploads): tu dong nhan dien Docker named volume, bind mount, hoac duong dan trong container.
    - Tao file SHA256SUMS va manifest.json cho tung ban backup theo timestamp (backup_yyyyMMdd_HHmmss).
    - Tu dong don dep cac ban backup cu qua 14 ngay (chi xoa sau khi ban backup moi thanh cong).

.EXAMPLE
    .\backup-system.ps1
    .\backup-system.ps1 -RetentionDays 14 -BackupRoot "D:\Backups\UniEvent"
    .\backup-system.ps1 -UploadsVolume "student-event-system_uploads_data"
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$BackupRoot = (Join-Path $PSScriptRoot "backups"),

    [Parameter(Mandatory = $false)]
    [int]$RetentionDays = 14,

    [Parameter(Mandatory = $false)]
    [string]$PgContainer = "student-event-postgres",

    [Parameter(Mandatory = $false)]
    [string]$PgUser,

    [Parameter(Mandatory = $false)]
    [string]$PgDb,

    [Parameter(Mandatory = $false)]
    [string]$BackendContainer = "student-event-api",

    [Parameter(Mandatory = $false)]
    [string]$UploadsVolume,

    [Parameter(Mandatory = $false)]
    [string]$EnvFilePath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# --- Helper: Doc file .env (read-only) de lay POSTGRES_USER / POSTGRES_DB neu khong truyen tham so ---
function Read-DotEnvFile {
    param([string]$Path)
    $map = @{}
    if (-not [string]::IsNullOrWhiteSpace($Path) -and (Test-Path -LiteralPath $Path)) {
        foreach ($line in (Get-Content -LiteralPath $Path)) {
            $trimmed = $line.Trim()
            if ([string]::IsNullOrWhiteSpace($trimmed) -or $trimmed.StartsWith("#")) { continue }
            $idx = $trimmed.IndexOf("=")
            if ($idx -gt 0) {
                $k = $trimmed.Substring(0, $idx).Trim()
                $v = $trimmed.Substring($idx + 1).Trim().Trim('"').Trim("'")
                $map[$k] = $v
            }
        }
    }
    return $map
}

function Write-Utf8NoBomLf {
    param([string]$FilePath, [string]$Content)
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($FilePath, ($Content -replace "`r`n", "`n"), $utf8NoBom)
}

function Get-FileSha256Lower {
    param([string]$FilePath)
    return (Get-FileHash -LiteralPath $FilePath -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Invoke-DockerCapture {
    param([Parameter(Mandatory = $true)][string[]]$Arguments)
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $out = (& docker @Arguments 2>$null | Out-String).Trim()
        return [PSCustomObject]@{ ExitCode = $LASTEXITCODE; Output = $out }
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
}

# --- Kiem tra Docker ---
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Error "Khong tim thay lenh 'docker'. Hay kiem tra cai dat Docker."
    exit 1
}

if ((Invoke-DockerCapture -Arguments @("info")).ExitCode -ne 0) {
    Write-Error "Docker daemon khong hoat dong!"
    exit 1
}

# --- Nap thong so tu student-event-system/.env neu ton tai ---
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if ([string]::IsNullOrWhiteSpace($EnvFilePath)) {
    $candidateEnv = Join-Path $repoRoot "student-event-system\.env"
    if (Test-Path -LiteralPath $candidateEnv) {
        $EnvFilePath = $candidateEnv
    }
}
$dotEnv = Read-DotEnvFile -Path $EnvFilePath

if ([string]::IsNullOrWhiteSpace($PgUser)) {
    $PgUser = if ($dotEnv.ContainsKey("POSTGRES_USER")) { $dotEnv["POSTGRES_USER"] } else { "postgres" }
}
if ([string]::IsNullOrWhiteSpace($PgDb)) {
    $PgDb = if ($dotEnv.ContainsKey("POSTGRES_DB")) { $dotEnv["POSTGRES_DB"] } else { "student_event_db" }
}

# --- Kiem tra container PostgreSQL dang chay ---
$pgCheck = Invoke-DockerCapture -Arguments @("inspect", "-f", "{{.State.Running}}", $PgContainer)
if ($pgCheck.ExitCode -ne 0 -or $pgCheck.Output -ne "true") {
    Write-Error "Container PostgreSQL '$PgContainer' khong ton tai hoac chua chay."
    exit 1
}

# --- Chuan bi thu muc backup theo timestamp ---
$timestamp  = Get-Date -Format "yyyyMMdd_HHmmss"
$createdUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

if (-not (Test-Path -LiteralPath $BackupRoot)) {
    New-Item -ItemType Directory -Path $BackupRoot -Force | Out-Null
}
$resolvedBackupRoot = (Resolve-Path -LiteralPath $BackupRoot).Path
$runDirName = "backup_$timestamp"
$runDir     = Join-Path $resolvedBackupRoot $runDirName
New-Item -ItemType Directory -Path $runDir -Force | Out-Null

$dbFileName      = "db_$timestamp.dump"
$dbLocalPath     = Join-Path $runDir $dbFileName
$uploadsFileName = "uploads_$timestamp.tar.gz"
$uploadsPath     = Join-Path $runDir $uploadsFileName

Write-Host ""
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  UNIEVENT PRODUCTION BACKUP - $timestamp" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  Thu muc luu : $runDir"
Write-Host "  Database    : $PgDb (container: $PgContainer, user: $PgUser)"
Write-Host "  Backend     : $BackendContainer"
Write-Host "  Luu tru toi : $RetentionDays ngay"
Write-Host ""

# --- 1. Sao luu PostgreSQL (pg_dump -Fc an toan nhi phan qua /tmp + docker cp) ---
$containerDumpPath = "/tmp/$dbFileName"
Write-Host "[1/4] Dang sao luu PostgreSQL bang pg_dump -Fc..." -ForegroundColor Cyan
try {
    & docker exec $PgContainer pg_dump -U $PgUser -d $PgDb -Fc --no-owner --no-acl -f $containerDumpPath
    if ($LASTEXITCODE -ne 0) {
        throw "pg_dump that bai voi exit code $LASTEXITCODE."
    }

    # Xac thuc cau truc ban dump ngay truoc khi sao chep ra ngoai
    & docker exec $PgContainer pg_restore --list $containerDumpPath | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "Kiem tra tinh toan ven ban dump (pg_restore --list) that bai!"
    }

    & docker cp "${PgContainer}:${containerDumpPath}" $dbLocalPath
    if ($LASTEXITCODE -ne 0) {
        throw "docker cp ban dump database that bai!"
    }
}
finally {
    & docker exec $PgContainer rm -f $containerDumpPath 2>$null | Out-Null
}

$dbSizeBytes = (Get-Item -LiteralPath $dbLocalPath).Length
$dbSha256    = Get-FileSha256Lower -FilePath $dbLocalPath
Write-Host "      [OK] Database dump: $dbFileName ($([Math]::Round($dbSizeBytes / 1KB, 2)) KB)" -ForegroundColor Green

# --- 2. Sao luu du lieu tep tinh uploads (posters, minh chung, PDF chung nhan) ---
Write-Host "[2/4] Dang sao luu tep tinh uploads (/app/wwwroot/uploads)..." -ForegroundColor Cyan

$uploadsSourceDesc = ""
$dockerRunDir = ($runDir -replace '\\', '/')

if (-not [string]::IsNullOrWhiteSpace($UploadsVolume)) {
    # Dung Docker named volume duoc chi dinh ro rang
    $uploadsSourceDesc = "volume:$UploadsVolume"
    & docker run --rm `
        -v "${UploadsVolume}:/source:ro" `
        -v "${dockerRunDir}:/backup" `
        alpine:3.20 tar -czf "/backup/$uploadsFileName" -C /source .
    if ($LASTEXITCODE -ne 0) {
        throw "Sao luu Docker volume '$UploadsVolume' that bai (exit code $LASTEXITCODE)."
    }
}
else {
    # Tu dong kiem tra mount /app/wwwroot/uploads tren backend container
    $mountCheck = Invoke-DockerCapture -Arguments @("inspect", "-f", '{{range .Mounts}}{{if eq .Destination "/app/wwwroot/uploads"}}{{.Type}}|{{.Name}}|{{.Source}}{{end}}{{end}}', $BackendContainer)
    $mountStr   = $mountCheck.Output

    if (-not [string]::IsNullOrWhiteSpace($mountStr)) {
        $parts = $mountStr.Split("|")
        $mType = $parts[0]
        $mName = if ($parts.Length -gt 1) { $parts[1] } else { "" }
        $mSrc  = if ($parts.Length -gt 2) { $parts[2] } else { "" }

        if ($mType -eq "volume" -and -not [string]::IsNullOrWhiteSpace($mName)) {
            $uploadsSourceDesc = "volume:$mName"
            Write-Host "      Phat hien Docker named volume: $mName" -ForegroundColor DarkGray
            & docker run --rm `
                -v "${mName}:/source:ro" `
                -v "${dockerRunDir}:/backup" `
                alpine:3.20 tar -czf "/backup/$uploadsFileName" -C /source .
            if ($LASTEXITCODE -ne 0) {
                throw "Sao luu Docker named volume '$mName' that bai."
            }
        }
        elseif ($mType -eq "bind" -and -not [string]::IsNullOrWhiteSpace($mSrc)) {
            $uploadsSourceDesc = "bind:$mSrc"
            $dockerBindSrc = ($mSrc -replace '\\', '/')
            Write-Host "      Phat hien bind mount: $mSrc" -ForegroundColor DarkGray
            & docker run --rm `
                -v "${dockerBindSrc}:/source:ro" `
                -v "${dockerRunDir}:/backup" `
                alpine:3.20 tar -czf "/backup/$uploadsFileName" -C /source .
            if ($LASTEXITCODE -ne 0) {
                throw "Sao luu bind mount '$mSrc' that bai."
            }
        }
    }

    if ([string]::IsNullOrWhiteSpace($uploadsSourceDesc)) {
        # Fallback: lay truc tiep tu /app/wwwroot/uploads ben trong container backend
        $backendCheck = Invoke-DockerCapture -Arguments @("inspect", "-f", "{{.State.Running}}", $BackendContainer)
        if ($backendCheck.ExitCode -ne 0 -or $backendCheck.Output -ne "true") {
            Write-Warning "Khong tim thay volume uploads va container '$BackendContainer' khong chay. Tao tep uploads rong."
            $uploadsSourceDesc = "empty:backend-not-running"
            & docker run --rm -v "${dockerRunDir}:/backup" alpine:3.20 sh -c "mkdir -p /tmp/empty && tar -czf /backup/$uploadsFileName -C /tmp/empty ."
        }
        else {
            Write-Warning "Container '$BackendContainer' chua mount persistent volume tai /app/wwwroot/uploads. Dang sao luu truc tiep tu container (Production nen mount volume 'uploads_data')."
            $uploadsSourceDesc = "container:${BackendContainer}:/app/wwwroot/uploads"
            $containerTarPath  = "/tmp/$uploadsFileName"
            try {
                & docker exec $BackendContainer sh -c "mkdir -p /app/wwwroot/uploads && tar -czf $containerTarPath -C /app/wwwroot/uploads ."
                if ($LASTEXITCODE -ne 0) {
                    throw "Nen /app/wwwroot/uploads trong container '$BackendContainer' that bai."
                }
                & docker cp "${BackendContainer}:${containerTarPath}" $uploadsPath
                if ($LASTEXITCODE -ne 0) {
                    throw "docker cp tep nen uploads that bai."
                }
            }
            finally {
                & docker exec $BackendContainer rm -f $containerTarPath 2>$null | Out-Null
            }
        }
    }
}

$uploadsSizeBytes = (Get-Item -LiteralPath $uploadsPath).Length
$uploadsSha256    = Get-FileSha256Lower -FilePath $uploadsPath
Write-Host "      [OK] Uploads archive: $uploadsFileName ($([Math]::Round($uploadsSizeBytes / 1KB, 2)) KB, nguon: $uploadsSourceDesc)" -ForegroundColor Green

# --- 3. Ghi SHA256SUMS & manifest.json ---
Write-Host "[3/4] Dang ghi SHA256SUMS va manifest.json..." -ForegroundColor Cyan

$checksumContent = "$dbSha256  $dbFileName`n$uploadsSha256  $uploadsFileName`n"
Write-Utf8NoBomLf -FilePath (Join-Path $runDir "SHA256SUMS") -Content $checksumContent

$manifestObj = [ordered]@{
    timestamp         = $timestamp
    createdAtUtc      = $createdUtc
    postgresContainer = $PgContainer
    database          = $PgDb
    postgresUser      = $PgUser
    backendContainer  = $BackendContainer
    uploadsSource     = $uploadsSourceDesc
    retentionDays     = $RetentionDays
    files             = @(
        [ordered]@{
            name      = $dbFileName
            type      = "postgresql-custom-dump"
            sizeBytes = $dbSizeBytes
            sha256    = $dbSha256
        },
        [ordered]@{
            name      = $uploadsFileName
            type      = "uploads-tar-gz"
            sizeBytes = $uploadsSizeBytes
            sha256    = $uploadsSha256
        }
    )
}
$manifestJson = ($manifestObj | ConvertTo-Json -Depth 5) + "`n"
Write-Utf8NoBomLf -FilePath (Join-Path $runDir "manifest.json") -Content $manifestJson

# --- 4. Tu dong don dep cac ban backup cu qua $RetentionDays ngay ---
Write-Host "[4/4] Dang kiem tra va don cac ban backup cu qua $RetentionDays ngay..." -ForegroundColor Cyan
$cutoff = (Get-Date).AddDays(-$RetentionDays)
$prunedCount = 0

Get-ChildItem -LiteralPath $resolvedBackupRoot -Directory -Filter "backup_*" | ForEach-Object {
    if ($_.FullName -ne $runDir -and $_.LastWriteTime -lt $cutoff) {
        Write-Host "      [PRUNE] Xoa ban backup cu: $($_.Name) (ngay tao: $($_.LastWriteTime.ToString('yyyy-MM-dd HH:mm')))" -ForegroundColor Yellow
        Remove-Item -LiteralPath $_.FullName -Recurse -Force
        $prunedCount++
    }
}

if ($prunedCount -eq 0) {
    Write-Host "      Khong co ban backup nao vuot qua $RetentionDays ngay." -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "==================================================================" -ForegroundColor Green
Write-Host "  SAO LUU HOAN TAT THANH CONG!" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Green
Write-Host "  Duong dan : $runDir"
Write-Host "  DB Dump   : $dbFileName (SHA256: $($dbSha256.Substring(0, 16))...)"
Write-Host "  Uploads   : $uploadsFileName (SHA256: $($uploadsSha256.Substring(0, 16))...)"
Write-Host "  Da don    : $prunedCount ban backup cu (> $RetentionDays ngay)"
Write-Host "==================================================================" -ForegroundColor Green
