<#
.SYNOPSIS
    Khoi chay nhanh One-Click LAN HTTPS Demo cho buoi Bao ve Do an Tot nghiep (DATN).

.DESCRIPTION
    1. Kiem tra Docker Desktop & Docker Compose san sang.
    2. Tu dong phat hien IPv4 Wi-Fi/Hotspot hien tai cua Laptop va tao (hoac cap nhat) chung chi SSL SAN.
    3. Kiem tra trang thai Windows Firewall cho cong 443/80 (canh bao ro neu can mo cong).
    4. Khoi chay he thong qua Docker Compose override (khong sua file goc trong student-event-system/).
    5. Cho API & HTTPS Nginx san sang, sau do in day du URL HTTPS & tai khoan demo de trinh chieu.

.EXAMPLE
    .\start-defense-demo.ps1
    .\start-defense-demo.ps1 -Rebuild
    .\start-defense-demo.ps1 -LanIp 192.168.137.1
    .\start-defense-demo.ps1 -Stop
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$LanIp,

    [Parameter(Mandatory = $false)]
    [switch]$Rebuild,

    [Parameter(Mandatory = $false)]
    [switch]$ForceRegenerateCert,

    [Parameter(Mandatory = $false)]
    [switch]$SkipFirewallCheck,

    [Parameter(Mandatory = $false)]
    [switch]$Stop,

    [Parameter(Mandatory = $false)]
    [switch]$Logs
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$demoDir         = $PSScriptRoot
$repoRoot        = (Resolve-Path (Join-Path $demoDir "..\..")).Path
$baseCompose     = Join-Path $repoRoot "student-event-system\docker-compose.yml"
$overrideCompose = Join-Path $demoDir "docker-compose.lan-https.yml"
$certScript      = Join-Path $demoDir "generate-lan-cert.ps1"
$envLanFile      = Join-Path $demoDir ".env.lan"

if (-not (Test-Path -LiteralPath $baseCompose)) {
    Write-Error "Khong tim thay file Docker Compose goc tai: $baseCompose"
    exit 1
}

if (-not (Test-Path -LiteralPath $overrideCompose)) {
    Write-Error "Khong tim thay file override tai: $overrideCompose"
    exit 1
}

# --- Helper: Goi lenh Docker an toan tren PowerShell 5.1 (tranh NativeCommandError tu stderr cua Compose) ---
function Invoke-DockerSafe {
    param(
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [switch]$Quiet
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        if ($Quiet) {
            & docker @Arguments 2>&1 | Out-Null
        }
        else {
            & docker @Arguments
        }
        return $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
}

# --- Kiem tra Docker & Docker Compose ---
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Error "Khong tim thay lenh 'docker'. Hay cai dat va khoi dong Docker Desktop truoc."
    exit 1
}

if ((Invoke-DockerSafe -Arguments @("info") -Quiet) -ne 0) {
    Write-Error "Docker Desktop chua chay! Hay mo Docker Desktop, cho bieu tuong mau xanh roi chay lai script nay."
    exit 1
}

# --- Chuan hoa LAN_DEMO_DIR dang forward-slash cho Docker Desktop tren Windows ---
$env:LAN_DEMO_DIR = ($demoDir -replace '\\', '/')

# --- Xu ly lenh -Stop ---
if ($Stop) {
    Write-Host "[DEMO] Dang dung he thong LAN HTTPS Demo..." -ForegroundColor Yellow
    $stopExit = Invoke-DockerSafe -Arguments @("compose", "-f", $baseCompose, "-f", $overrideCompose, "down")
    if ($stopExit -ne 0) {
        Write-Error "Khong the dung Docker Compose (exit code $stopExit)."
        exit $stopExit
    }
    Write-Host "[DEMO] Da dung he thong thanh cong. Du lieu PostgreSQL volume van duoc giu nguyen." -ForegroundColor Green
    exit 0
}

Write-Host ""
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  UNIEVENT - KHOI CHAY DEMO HTTPS LAN BAO VE DO AN TOT NGHIEP" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host ""

# --- Buoc 1: Phat hien IP & tao chung chi SSL SAN ---
$certParams = @{}
if (-not [string]::IsNullOrWhiteSpace($LanIp)) { $certParams["LanIp"] = $LanIp }
if ($ForceRegenerateCert) { $certParams["Force"] = $true }

$certOutput = @(& $certScript @certParams)
$certInfo   = $certOutput | Where-Object { $_ -is [PSCustomObject] -and $_.PSObject.Properties['LanIp'] } | Select-Object -Last 1
if ($null -eq $certInfo -or [string]::IsNullOrWhiteSpace($certInfo.LanIp)) {
    Write-Error "Khong lay duoc thong tin IP/chung chi tu generate-lan-cert.ps1."
    exit 1
}
$resolvedIp = $certInfo.LanIp

# --- Buoc 2: Kiem tra Windows Firewall cho cong 443 & 80 ---
if (-not $SkipFirewallCheck) {
    try {
        $inboundRules = Get-NetFirewallRule -Direction Inbound -Enabled True -Action Allow -ErrorAction Stop
        $has443Rule = $false

        foreach ($rule in $inboundRules) {
            if ($rule.DisplayName -like "*UniEvent*" -or $rule.DisplayName -like "*HTTPS*" -or $rule.DisplayName -like "*Docker*") {
                $portFilter = $rule | Get-NetFirewallPortFilter -ErrorAction SilentlyContinue
                if ($portFilter -and ($portFilter.LocalPort -contains "443" -or $portFilter.LocalPort -contains "Any")) {
                    $has443Rule = $true
                    break
                }
            }
        }

        if (-not $has443Rule) {
            Write-Host ""
            Write-Host "[FIREWALL] Luu y: Chua thay rule Windows Firewall rieng cho cong TCP 443." -ForegroundColor Yellow
            Write-Host "           Neu dien thoai khong mo duoc trang https://$resolvedIp, hay mo PowerShell bang quyen" -ForegroundColor Yellow
            Write-Host "           Administrator va chay lenh sau (chi can lam 1 lan duy nhat):" -ForegroundColor Yellow
            Write-Host '           New-NetFirewallRule -DisplayName "UniEvent LAN HTTPS Demo (443/80)" -Direction Inbound -Protocol TCP -LocalPort 443,80 -Action Allow -Profile Private,Domain' -ForegroundColor White
            Write-Host ""
        }
        else {
            Write-Host "[FIREWALL] Da phat hien rule cho phep ket noi den cong 443." -ForegroundColor Green
        }
    }
    catch {
        Write-Host "[FIREWALL] Bo qua kiem tra Firewall tu dong ($($_.Exception.Message))." -ForegroundColor DarkGray
    }
}

# --- Buoc 3: Thiet lap bien moi truong LAN HTTPS cho Docker Compose ---
$lanBaseUrl     = "https://$resolvedIp"
$lanCorsOrigins = "https://$resolvedIp,http://$resolvedIp,https://localhost,http://localhost,http://localhost:5173"

$env:LAN_IP                   = $resolvedIp
$env:LAN_PUBLIC_BASE_URL      = $lanBaseUrl
$env:LAN_CORS_ALLOWED_ORIGINS = $lanCorsOrigins

# Luu .env.lan de tien tham khao / chay tay docker compose --env-file .env.lan
$envFileContent = @"
# Auto-generated by start-defense-demo.ps1 on $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
LAN_DEMO_DIR=$($env:LAN_DEMO_DIR)
LAN_IP=$resolvedIp
LAN_PUBLIC_BASE_URL=$lanBaseUrl
LAN_CORS_ALLOWED_ORIGINS=$lanCorsOrigins
NGINX_HTTPS_PORT=443
"@
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($envLanFile, ($envFileContent -replace "`r`n", "`n"), $utf8NoBom)

# --- Buoc 4: Khoi chay Docker Compose voi override LAN HTTPS ---
$composeArgs = @("compose", "-f", $baseCompose, "-f", $overrideCompose, "up", "-d")
if ($Rebuild) {
    $composeArgs += "--build"
}

Write-Host "[DOCKER] Dang khoi chay he thong (Base + LAN HTTPS Override)..." -ForegroundColor Cyan
Write-Host "         Lenh: docker $($composeArgs -join ' ')" -ForegroundColor DarkGray

$upExit = Invoke-DockerSafe -Arguments $composeArgs
if ($upExit -ne 0) {
    Write-Error "Khoi chay Docker Compose that bai (exit code $upExit). Kiem tra cong 80/443/5000/5432 co bi chiem boi phan mem khac (IIS/VMware/Skype/XAMPP) hay khong."
    exit $upExit
}

# Luon recreate rieng nginx de nap chung chi SSL moi nhat ma khong restart postgres/backend khong can thiet
$nginxExit = Invoke-DockerSafe -Arguments @("compose", "-f", $baseCompose, "-f", $overrideCompose, "up", "-d", "--force-recreate", "--no-deps", "nginx")
if ($nginxExit -ne 0) {
    Write-Error "Khong the nap lai Nginx voi chung chi SSL moi (exit code $nginxExit)."
    exit $nginxExit
}

# --- Buoc 5: Kiem tra suc khoe HTTPS Reverse Proxy + Backend API ---
Write-Host "[HEALTH] Dang cho HTTPS Reverse Proxy & Backend API san sang..." -ForegroundColor Cyan

# Bo qua kiem tra tu ky SSL chi trong buoc healthcheck noi bo cua script
$healthOk = $false
$maxAttempts = 30
$previousCallback = [System.Net.ServicePointManager]::ServerCertificateValidationCallback
try {
    [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12
    [System.Net.ServicePointManager]::ServerCertificateValidationCallback = { $true }

    for ($i = 1; $i -le $maxAttempts; $i++) {
        try {
            $req = [System.Net.HttpWebRequest]::Create("https://127.0.0.1/health")
            $req.Timeout = 3000
            $req.Method = "GET"
            $resp = $req.GetResponse()
            $statusCode = [int]$resp.StatusCode
            $resp.Close()
            if ($statusCode -eq 200) {
                $healthOk = $true
                break
            }
        }
        catch {
            Start-Sleep -Seconds 2
        }
    }
}
finally {
    [System.Net.ServicePointManager]::ServerCertificateValidationCallback = $previousCallback
}

if ($healthOk) {
    Write-Host "[HEALTH] HTTPS (443) + Backend API + PostgreSQL da SAN SANG (HTTP 200 Healthy)!" -ForegroundColor Green
}
else {
    Write-Host "[HEALTH] Canh bao: Chua nhan duoc phan hoi 200 tu https://127.0.0.1/health sau 60s." -ForegroundColor Yellow
    Write-Host "         Kiem tra log nhanh: docker logs student-event-nginx --tail 30 ; docker logs student-event-api --tail 30" -ForegroundColor Yellow
}

# --- Buoc 6: In bang thong tin trinh chieu cho Hoi dong Bao ve ---
$rootCaFile = Join-Path $demoDir "certs\mkcert-rootCA.crt"
$hasMkcertCa = Test-Path -LiteralPath $rootCaFile

Write-Host ""
Write-Host "==================================================================" -ForegroundColor Green
Write-Host "  HE THONG DEMO BAO VE DATN DA SAN SANG TREN HTTPS!" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  >>> DUONG DAN MO TREN DIEN THOAI THAT (CUNG WI-FI / HOTSPOT) <<<" -ForegroundColor Yellow
Write-Host ""
Write-Host "      TRANG CHU      :  https://$resolvedIp" -ForegroundColor White
Write-Host "      DIEM DANH QR   :  https://$resolvedIp/student/checkin" -ForegroundColor White
Write-Host "      CHIEU QR DONG  :  https://$resolvedIp/admin/my-events" -ForegroundColor White
Write-Host ""
Write-Host "  --- Duong dan quan tri & kiem thu ---" -ForegroundColor Cyan
Write-Host "      Laptop Host    :  https://localhost"
Write-Host "      Swagger API    :  https://$resolvedIp/swagger"
Write-Host "      Hangfire Jobs  :  https://$resolvedIp/hangfire"
Write-Host "      Health Check   :  https://$resolvedIp/health"
Write-Host ""
Write-Host "  --- Tai khoan Demo mac dinh (Seed Data) ---" -ForegroundColor Cyan
Write-Host "      Admin (CTSV)   :  admin@university.edu.vn         /  Admin@123"
Write-Host "      Organizer CLB  :  organizer.it@university.edu.vn  /  Organizer@123"
Write-Host "      Sinh vien 1    :  sv01@university.edu.vn          /  Student@123"
Write-Host "      Sinh vien 2    :  sv02@university.edu.vn          /  Student@123"
Write-Host ""
if ($hasMkcertCa) {
    Write-Host "  [TIP] Da tao san Root CA tai: $rootCaFile" -ForegroundColor Green
    Write-Host "        Gui file nay qua dien thoai va tin cay CA de khong hien canh bao HTTPS!" -ForegroundColor DarkGray
}
else {
    Write-Host "  [TIP] Tren dien thoai lan dau mo https://${resolvedIp}:" -ForegroundColor Yellow
    Write-Host "        - Chrome Android : Nhan 'Nang cao (Advanced)' -> 'Tiep tuc truy cap (Proceed)'" -ForegroundColor DarkGray
    Write-Host "        - Safari iOS     : Nhan 'Hien thi chi tiet' -> 'Truy cap trang web nay'" -ForegroundColor DarkGray
}
Write-Host ""
Write-Host "  [Luu y] Khi doi mang Wi-Fi/Hotspot khac, chi can chay lai .\start-defense-demo.ps1" -ForegroundColor DarkGray
Write-Host "          De tat he thong sau buoi bao ve: .\start-defense-demo.ps1 -Stop" -ForegroundColor DarkGray
Write-Host "==================================================================" -ForegroundColor Green
Write-Host ""

if ($Logs) {
    Write-Host "[LOGS] Dang theo doi log nginx & backend (nhan Ctrl+C de thoat)..." -ForegroundColor Cyan
    [void](Invoke-DockerSafe -Arguments @("compose", "-f", $baseCompose, "-f", $overrideCompose, "logs", "-f", "nginx", "backend"))
}
