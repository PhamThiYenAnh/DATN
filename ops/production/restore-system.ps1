<#
.SYNOPSIS
    Khoi phuc an toan he thong Production (PostgreSQL Database + tep tinh uploads) tu ban backup.

.DESCRIPTION
    - Kiem tra tinh toan ven SHA-256 cua file backup truoc khi thao tac len he thong.
    - Yeu cau xac nhan ro rang (go 'RESTORE') truoc khi ghi de du lieu hien tai (tru khi truyen -Force).
    - Tam dung backend container trong luc khoi phuc DB de tranh lock ket noi Hangfire/EF Core, sau do tu dong khoi dong lai.
    - Ho tro khoi phuc chon loc (-SkipDb hoac -SkipUploads) va chon tu dong ban moi nhat (-Latest).

.EXAMPLE
    .\restore-system.ps1
    .\restore-system.ps1 -BackupDir .\backups\backup_20261219_233000
    .\restore-system.ps1 -Latest
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$BackupDir,

    [Parameter(Mandatory = $false)]
    [string]$BackupRoot = (Join-Path $PSScriptRoot "backups"),

    [Parameter(Mandatory = $false)]
    [switch]$Latest,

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
    [string]$EnvFilePath,

    [Parameter(Mandatory = $false)]
    [switch]$SkipDb,

    [Parameter(Mandatory = $false)]
    [switch]$SkipUploads,

    [Parameter(Mandatory = $false)]
    [switch]$SkipChecksumVerify,

    [Parameter(Mandatory = $false)]
    [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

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

function Test-BackupChecksums {
    param([string]$Dir)
    $sumFile = Join-Path $Dir "SHA256SUMS"
    if (-not (Test-Path -LiteralPath $sumFile)) {
        Write-Warning "Khong tim thay file SHA256SUMS trong '$Dir'. Bo qua kiem tra checksum."
        return
    }

    Write-Host "[CHECK] Dang kiem tra tinh toan ven SHA-256 cua ban backup..." -ForegroundColor Cyan
    foreach ($line in (Get-Content -LiteralPath $sumFile)) {
        $trimmed = $line.Trim()
        if ([string]::IsNullOrWhiteSpace($trimmed)) { continue }
        if ($trimmed -match '^([a-fA-F0-9]{64})\s+(.+)$') {
            $expected = $Matches[1].ToLowerInvariant()
            $fileName = $Matches[2].Trim()
            $filePath = Join-Path $Dir $fileName
            if (-not (Test-Path -LiteralPath $filePath)) {
                throw "Thieu tep trong SHA256SUMS: $filePath"
            }
            $actual = (Get-FileHash -LiteralPath $filePath -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($actual -ne $expected) {
                throw "LOI TOAN VEN SHA-256 cho tep '$fileName'! Expected: $expected | Actual: $actual. Huy khoi phuc!"
            }
            Write-Host "        [OK] $fileName" -ForegroundColor Green
        }
    }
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
    Write-Error "Khong tim thay lenh 'docker'."
    exit 1
}
if ((Invoke-DockerCapture -Arguments @("info")).ExitCode -ne 0) {
    Write-Error "Docker daemon khong hoat dong!"
    exit 1
}

# --- Nap thong so .env ---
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

# --- Xac dinh thu muc backup can khoi phuc ---
if ([string]::IsNullOrWhiteSpace($BackupDir)) {
    if (-not (Test-Path -LiteralPath $BackupRoot)) {
        Write-Error "Khong tim thay thu muc chua backup: $BackupRoot"
        exit 1
    }

    $available = @(Get-ChildItem -LiteralPath $BackupRoot -Directory -Filter "backup_*" | Sort-Object -Property Name -Descending)
    if ($available.Count -eq 0) {
        Write-Error "Khong co ban backup nao trong: $BackupRoot"
        exit 1
    }

    if ($Latest) {
        $BackupDir = $available[0].FullName
    }
    else {
        Write-Host ""
        Write-Host "Danh sach cac ban backup hien co trong ${BackupRoot}:" -ForegroundColor Cyan
        for ($i = 0; $i -lt $available.Count; $i++) {
            $d = $available[$i]
            Write-Host ("  [{0}] {1}  (Tao luc: {2})" -f ($i + 1), $d.Name, $d.LastWriteTime.ToString("yyyy-MM-dd HH:mm:ss"))
        }
        Write-Host ""
        $choice = Read-Host "Chon so thu tu ban backup muon khoi phuc (1-$($available.Count), hoac nhan 'q' de huy)"
        if ($choice -eq "q" -or $choice -eq "Q") {
            Write-Host "Da huy khoi phuc." -ForegroundColor Yellow
            exit 0
        }
        $idx = 0
        if (-not [int]::TryParse($choice, [ref]$idx) -or $idx -lt 1 -or $idx -gt $available.Count) {
            Write-Error "Lua chon khong hop le."
            exit 1
        }
        $BackupDir = $available[$idx - 1].FullName
    }
}

$resolvedBackupDir = (Resolve-Path -LiteralPath $BackupDir).Path
$dbFile      = Get-ChildItem -LiteralPath $resolvedBackupDir -File -Filter "db_*.dump" | Select-Object -First 1
$uploadsFile = Get-ChildItem -LiteralPath $resolvedBackupDir -File -Filter "uploads_*.tar.gz" | Select-Object -First 1

if (-not $SkipDb -and $null -eq $dbFile) {
    Write-Error "Khong tim thay tep db_*.dump trong '$resolvedBackupDir' (dung -SkipDb neu chi muon khoi phuc uploads)."
    exit 1
}
if (-not $SkipUploads -and $null -eq $uploadsFile) {
    Write-Error "Khong tim thay tep uploads_*.tar.gz trong '$resolvedBackupDir' (dung -SkipUploads neu chi muon khoi phuc database)."
    exit 1
}

if (-not $SkipChecksumVerify) {
    Test-BackupChecksums -Dir $resolvedBackupDir
}

# --- Canh bao va buoc xac nhan an toan ---
Write-Host ""
Write-Host "==================================================================" -ForegroundColor Red
Write-Host "  CANH BAO: THAO TAC KHOI PHUC SE GHI DE DU LIEU HIEN TAI!" -ForegroundColor Red
Write-Host "==================================================================" -ForegroundColor Red
Write-Host "  Nguon backup : $resolvedBackupDir"
if (-not $SkipDb) {
    Write-Host "  Database     : XOA & GHI DE '$PgDb' tren container '$PgContainer' tu $($dbFile.Name)" -ForegroundColor Yellow
}
if (-not $SkipUploads) {
    Write-Host "  Uploads      : XOA & GHI DE /app/wwwroot/uploads tu $($uploadsFile.Name)" -ForegroundColor Yellow
}
Write-Host "==================================================================" -ForegroundColor Red
Write-Host ""

if (-not $Force) {
    $confirm = Read-Host "Go chinh xac tu 'RESTORE' de xac nhan tiep tuc (nhan Enter de huy)"
    if ($confirm -cne "RESTORE") {
        Write-Host "[ABORT] Xac nhan khong khop. Da huy thao tac khoi phuc, du lieu hien tai duoc giu nguyen." -ForegroundColor Yellow
        exit 1
    }
}

# Kiem tra container PostgreSQL
if (-not $SkipDb) {
    $pgCheck = Invoke-DockerCapture -Arguments @("inspect", "-f", "{{.State.Running}}", $PgContainer)
    if ($pgCheck.ExitCode -ne 0 -or $pgCheck.Output -ne "true") {
        Write-Error "Container PostgreSQL '$PgContainer' chua chay."
        exit 1
    }
}

# Ghi nhan trang thai backend container de tam dung trong luc restore
$backendWasRunning = (Invoke-DockerCapture -Arguments @("inspect", "-f", "{{.State.Running}}", $BackendContainer)).Output -eq "true"
$dockerBackupDir = ($resolvedBackupDir -replace '\\', '/')

try {
    if ($backendWasRunning) {
        Write-Host "[1/4] Tam dung container Backend '$BackendContainer' de ngat ket noi DB/Hangfire..." -ForegroundColor Cyan
        & docker stop $BackendContainer | Out-Null
    }
    else {
        Write-Host "[1/4] Container Backend '$BackendContainer' hien dang dung." -ForegroundColor DarkGray
    }

    # --- 2. Khoi phuc PostgreSQL Database ---
    if (-not $SkipDb) {
        Write-Host "[2/4] Dang khoi phuc PostgreSQL database '$PgDb' tu $($dbFile.Name)..." -ForegroundColor Cyan
        $containerRestoreFile = "/tmp/restore_$($dbFile.Name)"
        try {
            & docker cp $dbFile.FullName "${PgContainer}:${containerRestoreFile}"
            if ($LASTEXITCODE -ne 0) { throw "docker cp tep dump vao container PostgreSQL that bai." }

            # Ngat moi ket noi dang mo vao database muc tieu
            $terminateSql = "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$PgDb' AND pid <> pg_backend_pid();"
            & docker exec $PgContainer psql -U $PgUser -d postgres -v ON_ERROR_STOP=1 -c $terminateSql | Out-Null

            # Xoa sach & tao lai database de tranh ton du bang/schema tu phien ban moi hon
            & docker exec $PgContainer psql -U $PgUser -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS `"$PgDb`";"
            if ($LASTEXITCODE -ne 0) { throw "DROP DATABASE '$PgDb' that bai." }

            & docker exec $PgContainer psql -U $PgUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE `"$PgDb`" OWNER `"$PgUser`";"
            if ($LASTEXITCODE -ne 0) { throw "CREATE DATABASE '$PgDb' that bai." }

            # Khoi phuc tu file pg_dump -Fc (bao gom ca schema public, hangfire va extensions)
            & docker exec $PgContainer pg_restore -U $PgUser -d $PgDb --no-owner --no-acl --exit-on-error $containerRestoreFile
            if ($LASTEXITCODE -ne 0) { throw "pg_restore that bai voi exit code $LASTEXITCODE." }

            Write-Host "      [OK] Da khoi phuc PostgreSQL database '$PgDb' thanh cong!" -ForegroundColor Green
        }
        finally {
            & docker exec $PgContainer rm -f $containerRestoreFile 2>$null | Out-Null
        }
    }
    else {
        Write-Host "[2/4] Bo qua khoi phuc Database (-SkipDb)." -ForegroundColor DarkGray
    }

    # --- 3. Khoi phuc tep tinh uploads ---
    if (-not $SkipUploads) {
        Write-Host "[3/4] Dang khoi phuc tep tinh uploads tu $($uploadsFile.Name)..." -ForegroundColor Cyan
        $restoredUploads = $false

        if (-not [string]::IsNullOrWhiteSpace($UploadsVolume)) {
            & docker run --rm `
                -v "${UploadsVolume}:/target" `
                -v "${dockerBackupDir}:/backup:ro" `
                alpine:3.20 sh -c "find /target -mindepth 1 -delete && tar -xzf /backup/$($uploadsFile.Name) -C /target"
            if ($LASTEXITCODE -ne 0) { throw "Khoi phuc volume '$UploadsVolume' that bai." }
            $restoredUploads = $true
        }
        else {
            $mountStr = (Invoke-DockerCapture -Arguments @("inspect", "-f", '{{range .Mounts}}{{if eq .Destination "/app/wwwroot/uploads"}}{{.Type}}|{{.Name}}|{{.Source}}{{end}}{{end}}', $BackendContainer)).Output

            if (-not [string]::IsNullOrWhiteSpace($mountStr)) {
                $parts = $mountStr.Split("|")
                $mType = $parts[0]
                $mName = if ($parts.Length -gt 1) { $parts[1] } else { "" }
                $mSrc  = if ($parts.Length -gt 2) { $parts[2] } else { "" }

                if ($mType -eq "volume" -and -not [string]::IsNullOrWhiteSpace($mName)) {
                    Write-Host "      Khoi phuc vao Docker named volume: $mName" -ForegroundColor DarkGray
                    & docker run --rm `
                        -v "${mName}:/target" `
                        -v "${dockerBackupDir}:/backup:ro" `
                        alpine:3.20 sh -c "find /target -mindepth 1 -delete && tar -xzf /backup/$($uploadsFile.Name) -C /target"
                    if ($LASTEXITCODE -ne 0) { throw "Khoi phuc volume '$mName' that bai." }
                    $restoredUploads = $true
                }
                elseif ($mType -eq "bind" -and -not [string]::IsNullOrWhiteSpace($mSrc)) {
                    $dockerBindSrc = ($mSrc -replace '\\', '/')
                    Write-Host "      Khoi phuc vao bind mount: $mSrc" -ForegroundColor DarkGray
                    & docker run --rm `
                        -v "${dockerBindSrc}:/target" `
                        -v "${dockerBackupDir}:/backup:ro" `
                        alpine:3.20 sh -c "find /target -mindepth 1 -delete && tar -xzf /backup/$($uploadsFile.Name) -C /target"
                    if ($LASTEXITCODE -ne 0) { throw "Khoi phuc bind mount '$mSrc' that bai." }
                    $restoredUploads = $true
                }
            }
        }

        if (-not $restoredUploads) {
            # Fallback: container khong mount volume -> khoi dong container de giai nen truc tiep vao /app/wwwroot/uploads
            Write-Host "      Khoi phuc truc tiep vao /app/wwwroot/uploads trong container '$BackendContainer'..." -ForegroundColor DarkGray
            & docker start $BackendContainer | Out-Null
            $backendWasRunning = $true
            $containerTar = "/tmp/restore_$($uploadsFile.Name)"
            try {
                & docker cp $uploadsFile.FullName "${BackendContainer}:${containerTar}"
                if ($LASTEXITCODE -ne 0) { throw "docker cp tep uploads vao container that bai." }
                & docker exec $BackendContainer sh -c "mkdir -p /app/wwwroot/uploads && find /app/wwwroot/uploads -mindepth 1 -delete && tar -xzf $containerTar -C /app/wwwroot/uploads"
                if ($LASTEXITCODE -ne 0) { throw "Giai nen uploads trong container that bai." }
            }
            finally {
                & docker exec $BackendContainer rm -f $containerTar 2>$null | Out-Null
            }
        }
        Write-Host "      [OK] Da khoi phuc tep tinh uploads thanh cong!" -ForegroundColor Green
    }
    else {
        Write-Host "[3/4] Bo qua khoi phuc Uploads (-SkipUploads)." -ForegroundColor DarkGray
    }
}
finally {
    if ($backendWasRunning) {
        $isRunningNow = (Invoke-DockerCapture -Arguments @("inspect", "-f", "{{.State.Running}}", $BackendContainer)).Output -eq "true"
        if (-not $isRunningNow) {
            Write-Host "[4/4] Dang khoi dong lai container Backend '$BackendContainer'..." -ForegroundColor Cyan
            & docker start $BackendContainer | Out-Null
        }
        else {
            Write-Host "[4/4] Container Backend '$BackendContainer' dang hoat dong." -ForegroundColor Cyan
        }
    }
}

Write-Host ""
Write-Host "==================================================================" -ForegroundColor Green
Write-Host "  KHOI PHUC HE THONG HOAN TAT THANH CONG!" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Green
Write-Host "  Kiem tra nhanh suc khoe API: docker logs $BackendContainer --tail 25"
Write-Host "==================================================================" -ForegroundColor Green
