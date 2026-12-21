<#
.SYNOPSIS
    Tu dong phat hien IPv4 Wi-Fi/LAN cua Laptop va tao chung chi SSL noi bo (SAN) cho demo HTTPS tren dien thoai that.

.DESCRIPTION
    Ho tro 3 phuong thuc tu dong theo thu tu uu tien:
      1. mkcert (uu tien cao nhat - tao chung chi tu Local CA tin cay, ho tro full wss:// tren iOS/Android)
      2. OpenSSL (tu dong tim ca trong PATH va Git for Windows)
      3. PowerShell New-SelfSignedCertificate + xuat PKCS#1 PEM thuan .NET (khong can cai cong cu ngoai)

    Chung chi sinh ra gom SAN: DNS:localhost, IP:127.0.0.1, IP:<LanIp> voi thoi han 365 ngay (tuong thich Safari iOS & Chrome Android).

.EXAMPLE
    .\generate-lan-cert.ps1
    .\generate-lan-cert.ps1 -LanIp 192.168.137.1 -Force
    .\generate-lan-cert.ps1 -Method openssl -Force
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $false)]
    [string]$LanIp,

    [Parameter(Mandatory = $false)]
    [string]$OutputDir = (Join-Path $PSScriptRoot "certs"),

    [Parameter(Mandatory = $false)]
    [ValidateSet("auto", "mkcert", "openssl", "powershell")]
    [string]$Method = "auto",

    [Parameter(Mandatory = $false)]
    [switch]$Force
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# --- Helper: Ghi file UTF-8 khong BOM voi LF (bat buoc cho Nginx/OpenSSL tren Linux container) ---
function Write-Utf8NoBomLf {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [Parameter(Mandatory = $true)][string]$Content
    )
    $normalized = $Content -replace "`r`n", "`n"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($FilePath, $normalized, $utf8NoBom)
}

# --- Helper: Kiem tra dinh dang IPv4 hop le ---
function Test-ValidIPv4 {
    param([string]$Ip)
    if ([string]::IsNullOrWhiteSpace($Ip)) { return $false }
    $parsed = $null
    if (-not [System.Net.IPAddress]::TryParse($Ip.Trim(), [ref]$parsed)) {
        return $false
    }
    return ($parsed.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork)
}

# --- Helper: Tu dong phat hien IPv4 Wi-Fi/LAN dang hoat dong cua Laptop ---
function Get-ActiveLanIPv4 {
    $virtualPattern = '(?i)(vEthernet|WSL|Hyper-V|Docker|VirtualBox|VMware|Loopback|Tailscale|ZeroTier|Radmin|Hamachi|TAP-Windows|OpenVPN|WireGuard|NordLynx|Bluetooth)'
    $wifiPattern    = '(?i)(Wi-Fi|WiFi|Wireless|WLAN|802\.11|Local Area Connection\*)'

    $candidates = @()

    try {
        $configs = Get-NetIPConfiguration -ErrorAction Stop | Where-Object {
            $_.NetAdapter.Status -eq 'Up' -and $null -ne $_.IPv4Address
        }

        foreach ($cfg in $configs) {
            $alias = $cfg.InterfaceAlias
            $desc  = $cfg.InterfaceDescription

            if ($alias -match $virtualPattern -or $desc -match $virtualPattern) {
                continue
            }

            foreach ($addr in $cfg.IPv4Address) {
                $ip = $addr.IPAddress
                if ($ip -like '127.*' -or $ip -like '169.254.*') {
                    continue
                }

                $hasGateway = ($null -ne $cfg.IPv4DefaultGateway -and @($cfg.IPv4DefaultGateway).Count -gt 0)
                $isWifi     = ($alias -match $wifiPattern -or $desc -match $wifiPattern)
                $isPrivate  = ($ip -match '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)')

                # Tinh diem uu tien: Wi-Fi co gateway > Ethernet co gateway > Wi-Fi Hotspot > Private IP khac
                $score = 0
                if ($isWifi)     { $score += 100 }
                if ($hasGateway) { $score += 50 }
                if ($isPrivate)  { $score += 20 }
                if ($ip -like '192.168.*') { $score += 10 }

                $candidates += [PSCustomObject]@{
                    IPAddress   = $ip
                    AdapterName = $alias
                    Description = $desc
                    HasGateway  = $hasGateway
                    IsWifi      = $isWifi
                    Score       = $score
                }
            }
        }
    }
    catch {
        # Fallback cho moi truong khong ho tro NetTCPIP cmdlet
        $hostIps = [System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) |
            Where-Object {
                $_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
                $_.IPAddressToString -notlike '127.*' -and
                $_.IPAddressToString -notlike '169.254.*'
            }
        foreach ($h in $hostIps) {
            $candidates += [PSCustomObject]@{
                IPAddress   = $h.IPAddressToString
                AdapterName = 'Fallback'
                Description = 'DNS Host Address'
                HasGateway  = $false
                IsWifi      = $false
                Score       = 10
            }
        }
    }

    return $candidates | Sort-Object -Property Score -Descending
}

# --- Helper: Tim duong dan OpenSSL (ke ca Git for Windows) ---
function Find-OpenSslExecutable {
    $cmd = Get-Command openssl -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $commonPaths = @(
        (Join-Path $env:ProgramFiles "Git\usr\bin\openssl.exe"),
        (Join-Path $env:ProgramFiles "Git\mingw64\bin\openssl.exe"),
        (Join-Path ${env:ProgramFiles(x86)} "Git\usr\bin\openssl.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Git\usr\bin\openssl.exe"),
        (Join-Path $env:ProgramFiles "OpenSSL-Win64\bin\openssl.exe")
    )

    foreach ($p in $commonPaths) {
        if ($p -and (Test-Path -LiteralPath $p)) {
            return $p
        }
    }
    return $null
}

# --- Helper: Ma hoa ASN.1 DER cho PKCS#1 RSA Private Key (ho tro ca Windows PowerShell 5.1) ---
function ConvertTo-DerLength {
    param([int]$Length)
    if ($Length -lt 0x80) {
        return ,([byte[]]@([byte]$Length))
    }
    elseif ($Length -le 0xFF) {
        return ,([byte[]]@(0x81, [byte]$Length))
    }
    elseif ($Length -le 0xFFFF) {
        return ,([byte[]]@(0x82, [byte](($Length -shr 8) -band 0xFF), [byte]($Length -band 0xFF)))
    }
    else {
        return ,([byte[]]@(
            0x83,
            [byte](($Length -shr 16) -band 0xFF),
            [byte](($Length -shr 8) -band 0xFF),
            [byte]($Length -band 0xFF)
        ))
    }
}

function ConvertTo-DerInteger {
    param([byte[]]$UnsignedBigEndianBytes)

    # Bo cac byte 0x00 o dau nhung giu it nhat 1 byte
    $start = 0
    while ($start -lt ($UnsignedBigEndianBytes.Length - 1) -and $UnsignedBigEndianBytes[$start] -eq 0) {
        $start++
    }
    $trimmedLen = $UnsignedBigEndianBytes.Length - $start
    $trimmed = New-Object byte[] $trimmedLen
    [Array]::Copy($UnsignedBigEndianBytes, $start, $trimmed, 0, $trimmedLen)

    # Neu bit cao nhat = 1 (>= 0x80), them byte 0x00 de bieu dien so nguyen duong theo chuan DER
    if ($trimmed[0] -ge 0x80) {
        $padded = New-Object byte[] ($trimmed.Length + 1)
        $padded[0] = 0x00
        [Array]::Copy($trimmed, 0, $padded, 1, $trimmed.Length)
        $valueBytes = $padded
    }
    else {
        $valueBytes = $trimmed
    }

    [byte[]]$lenBytes = ConvertTo-DerLength -Length $valueBytes.Length
    $result = New-Object byte[] (1 + $lenBytes.Length + $valueBytes.Length)
    $result[0] = 0x02 # ASN.1 INTEGER tag
    [Array]::Copy($lenBytes, 0, $result, 1, $lenBytes.Length)
    [Array]::Copy($valueBytes, 0, $result, 1 + $lenBytes.Length, $valueBytes.Length)
    return ,$result
}

function ConvertTo-PemBlock {
    param(
        [Parameter(Mandatory = $true)][string]$Label,
        [Parameter(Mandatory = $true)][byte[]]$DerBytes
    )
    $b64 = [System.Convert]::ToBase64String($DerBytes)
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add("-----BEGIN $Label-----")
    for ($i = 0; $i -lt $b64.Length; $i += 64) {
        $chunkLen = [Math]::Min(64, $b64.Length - $i)
        $lines.Add($b64.Substring($i, $chunkLen))
    }
    $lines.Add("-----END $Label-----")
    return ($lines -join "`n") + "`n"
}

function ConvertFrom-RsaParametersToPkcs1Pem {
    param([System.Security.Cryptography.RSAParameters]$RsaParams)

    $parts = New-Object System.Collections.Generic.List[byte[]]
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes ([byte[]]@(0x00)))) # version = 0
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.Modulus))
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.Exponent))
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.D))
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.P))
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.Q))
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.DP))
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.DQ))
    $parts.Add((ConvertTo-DerInteger -UnsignedBigEndianBytes $RsaParams.InverseQ))

    $ms = New-Object System.IO.MemoryStream
    try {
        foreach ($part in $parts) {
            $ms.Write($part, 0, $part.Length)
        }
        $bodyBytes = $ms.ToArray()
    }
    finally {
        $ms.Dispose()
    }

    [byte[]]$lenBytes = ConvertTo-DerLength -Length $bodyBytes.Length
    $seqBytes = New-Object byte[] (1 + $lenBytes.Length + $bodyBytes.Length)
    $seqBytes[0] = 0x30 # ASN.1 SEQUENCE tag
    [Array]::Copy($lenBytes, 0, $seqBytes, 1, $lenBytes.Length)
    [Array]::Copy($bodyBytes, 0, $seqBytes, 1 + $lenBytes.Length, $bodyBytes.Length)

    return ConvertTo-PemBlock -Label "RSA PRIVATE KEY" -DerBytes $seqBytes
}

# --- Cac phuong thuc tao chung chi ---
function New-CertWithMkcert {
    param(
        [string]$Ip,
        [string]$CertFile,
        [string]$KeyFile,
        [string]$CertDir
    )
    $mkcertCmd = Get-Command mkcert -ErrorAction SilentlyContinue
    if (-not $mkcertCmd) {
        throw "Khong tim thay 'mkcert' trong PATH."
    }

    Write-Host "[SSL] Dang su dung mkcert de tao chung chi SSL tin cay noi bo..." -ForegroundColor Cyan

    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        # Khoi tao Local CA (khong fail neu user bo qua UAC cai tren Windows)
        & $mkcertCmd.Source -install 2>&1 | ForEach-Object { Write-Host "      $_" -ForegroundColor DarkGray }

        & $mkcertCmd.Source -cert-file $CertFile -key-file $KeyFile "localhost" "127.0.0.1" "::1" $Ip 2>&1 |
            ForEach-Object { Write-Host "      $_" -ForegroundColor DarkGray }
        $mkcertExit = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    if ($mkcertExit -ne 0) {
        throw "mkcert tao chung chi that bai (exit code $mkcertExit)."
    }

    # Sao chep rootCA.pem sang certs\mkcert-rootCA.crt de de dang gui sang iOS/Android
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $caRoot = (& $mkcertCmd.Source -CAROOT 2>$null | Out-String).Trim()
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    $rootCaPem = Join-Path $caRoot "rootCA.pem"
    if (Test-Path -LiteralPath $rootCaPem) {
        $destRootCa = Join-Path $CertDir "mkcert-rootCA.crt"
        Copy-Item -LiteralPath $rootCaPem -Destination $destRootCa -Force
        Write-Host "[SSL] Da sao chep Root CA de cai len dien thoai: $destRootCa" -ForegroundColor Green
    }

    return "mkcert"
}

function New-CertWithOpenSsl {
    param(
        [string]$Ip,
        [string]$CertFile,
        [string]$KeyFile,
        [string]$CertDir
    )
    $opensslExe = Find-OpenSslExecutable
    if (-not $opensslExe) {
        throw "Khong tim thay OpenSSL trong PATH hoac Git for Windows."
    }

    Write-Host "[SSL] Dang su dung OpenSSL ($opensslExe) de tao chung chi tu ky SAN..." -ForegroundColor Cyan

    $cnfPath = Join-Path $CertDir "openssl-lan.cnf"
    $opensslConfig = @"
[req]
default_bits       = 2048
prompt             = no
default_md         = sha256
x509_extensions    = v3_req
distinguished_name = dn

[dn]
C  = VN
ST = HoChiMinh
L  = University
O  = UniEvent Defense Demo
OU = StudentEventSystem
CN = $Ip

[v3_req]
basicConstraints     = critical, CA:FALSE
keyUsage             = critical, digitalSignature, keyEncipherment
extendedKeyUsage     = serverAuth
subjectAltName       = @alt_names

[alt_names]
DNS.1 = localhost
IP.1  = 127.0.0.1
IP.2  = $Ip
"@
    Write-Utf8NoBomLf -FilePath $cnfPath -Content $opensslConfig

    try {
        # Thoi han 365 ngay de tuong thich quy dinh bao mat cua Safari iOS (<= 398 ngay)
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            & $opensslExe req -x509 -nodes -days 365 -newkey rsa:2048 `
                -keyout $KeyFile `
                -out $CertFile `
                -config $cnfPath `
                -extensions v3_req 2>&1 | ForEach-Object { Write-Host "      $_" -ForegroundColor DarkGray }
            $opensslExit = $LASTEXITCODE
        }
        finally {
            $ErrorActionPreference = $prevEap
        }

        if ($opensslExit -ne 0) {
            throw "OpenSSL tao chung chi that bai (exit code $opensslExit)."
        }
    }
    finally {
        if (Test-Path -LiteralPath $cnfPath) {
            Remove-Item -LiteralPath $cnfPath -Force -ErrorAction SilentlyContinue
        }
    }

    return "openssl"
}

function New-CertWithPowerShell {
    param(
        [string]$Ip,
        [string]$CertFile,
        [string]$KeyFile
    )
    Write-Host "[SSL] Dang su dung PowerShell New-SelfSignedCertificate (khong can cong cu ngoai)..." -ForegroundColor Cyan

    $notBefore = (Get-Date).AddMinutes(-5)
    $notAfter  = (Get-Date).AddDays(365)

    $cert = New-SelfSignedCertificate `
        -Subject "CN=$Ip, O=UniEvent Defense Demo, C=VN" `
        -FriendlyName "UniEvent LAN HTTPS Demo ($Ip)" `
        -Provider "Microsoft Enhanced RSA and AES Cryptographic Provider" `
        -KeyAlgorithm RSA `
        -KeyLength 2048 `
        -HashAlgorithm SHA256 `
        -KeyExportPolicy Exportable `
        -KeySpec KeyExchange `
        -KeyUsage DigitalSignature, KeyEncipherment `
        -TextExtension @(
            "2.5.29.17={text}DNS=localhost&IPAddress=127.0.0.1&IPAddress=$Ip",
            "2.5.29.37={text}1.3.6.1.5.5.7.3.1"
        ) `
        -NotBefore $notBefore `
        -NotAfter $notAfter `
        -CertStoreLocation "Cert:\CurrentUser\My"

    try {
        # Xuat certificate PEM (.crt)
        $certPem = ConvertTo-PemBlock -Label "CERTIFICATE" -DerBytes $cert.RawData
        Write-Utf8NoBomLf -FilePath $CertFile -Content $certPem

        # Xuat private key PEM (.key) - ho tro ca PowerShell 5.1 (.NET 4.8) lan PowerShell 7+
        $rsaKey = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
        if ($null -eq $rsaKey) {
            throw "Khong the trich xuat khoa bi mat RSA tu chung chi vua tao."
        }

        try {
            if ($PSVersionTable.PSVersion.Major -ge 7 -and ($rsaKey | Get-Member -Name "ExportPkcs8PrivateKeyPem" -ErrorAction SilentlyContinue)) {
                $keyPem = $rsaKey.ExportPkcs8PrivateKeyPem() + "`n"
            }
            else {
                $rsaParams = $rsaKey.ExportParameters($true)
                $keyPem = ConvertFrom-RsaParametersToPkcs1Pem -RsaParams $rsaParams
            }
            Write-Utf8NoBomLf -FilePath $KeyFile -Content $keyPem
        }
        finally {
            $rsaKey.Dispose()
        }
    }
    finally {
        # Don dep chung chi tam khoi CurrentUser\My de tranh rac kho chung chi Windows
        $storePath = "Cert:\CurrentUser\My\$($cert.Thumbprint)"
        if (Test-Path -LiteralPath $storePath) {
            Remove-Item -LiteralPath $storePath -Force -ErrorAction SilentlyContinue
        }
    }

    return "powershell"
}

# ==============================================================================
# MAIN EXECUTION
# ==============================================================================

if ([string]::IsNullOrWhiteSpace($LanIp)) {
    $detected = @(Get-ActiveLanIPv4)
    if ($detected.Count -eq 0) {
        Write-Error "Khong tim thay dia chi IPv4 Wi-Fi/LAN dang hoat dong. Hay ket noi Wi-Fi/Hotspot hoac truyen tham so -LanIp <IP>."
        exit 1
    }

    $selected = $detected[0]
    $LanIp = $selected.IPAddress

    Write-Host "[NET] Phat hien dia chi IPv4 Wi-Fi/LAN: $LanIp ($($selected.AdapterName))" -ForegroundColor Green
    if ($detected.Count -gt 1) {
        Write-Host "[NET] Cac giao dien mang khac duoc phat hien (dung -LanIp neu muon doi):" -ForegroundColor DarkGray
        $detected | Select-Object -Skip 1 | ForEach-Object {
            Write-Host "      - $($_.IPAddress) ($($_.AdapterName))" -ForegroundColor DarkGray
        }
    }
}
else {
    $LanIp = $LanIp.Trim()
    if (-not (Test-ValidIPv4 -Ip $LanIp)) {
        Write-Error "Dia chi IPv4 khong hop le: '$LanIp'. Vi du hop le: 192.168.1.15"
        exit 1
    }
    Write-Host "[NET] Su dung dia chi IPv4 chi dinh: $LanIp" -ForegroundColor Green
}

if (-not (Test-Path -LiteralPath $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$certPath = Join-Path $OutputDir "lan-cert.crt"
$keyPath  = Join-Path $OutputDir "lan-cert.key"
$ipRecord = Join-Path $OutputDir "lan-ip.txt"

# Kiem tra xem chung chi hien co da khop voi IP hien tai chua
if (-not $Force -and (Test-Path -LiteralPath $certPath) -and (Test-Path -LiteralPath $keyPath) -and (Test-Path -LiteralPath $ipRecord)) {
    $recordedIp = (Get-Content -LiteralPath $ipRecord -Raw).Trim()
    if ($recordedIp -eq $LanIp) {
        Write-Host "[SSL] Chung chi SSL cho IP $LanIp da ton tai va san sang: $certPath" -ForegroundColor Green
        Write-Host "      (Dung tham so -Force neu muon tao lai chung chi moi.)" -ForegroundColor DarkGray
        return [PSCustomObject]@{
            LanIp      = $LanIp
            CertPath   = $certPath
            KeyPath    = $keyPath
            MethodUsed = "cached"
        }
    }
    else {
        Write-Host "[SSL] Phat hien IP mang LAN da thay doi ($recordedIp -> $LanIp). Dang tao lai chung chi moi..." -ForegroundColor Yellow
    }
}

$usedMethod = $null
switch ($Method) {
    "mkcert" {
        $usedMethod = New-CertWithMkcert -Ip $LanIp -CertFile $certPath -KeyFile $keyPath -CertDir $OutputDir
    }
    "openssl" {
        $usedMethod = New-CertWithOpenSsl -Ip $LanIp -CertFile $certPath -KeyFile $keyPath -CertDir $OutputDir
    }
    "powershell" {
        $usedMethod = New-CertWithPowerShell -Ip $LanIp -CertFile $certPath -KeyFile $keyPath
    }
    "auto" {
        if (Get-Command mkcert -ErrorAction SilentlyContinue) {
            $usedMethod = New-CertWithMkcert -Ip $LanIp -CertFile $certPath -KeyFile $keyPath -CertDir $OutputDir
        }
        elseif (Find-OpenSslExecutable) {
            $usedMethod = New-CertWithOpenSsl -Ip $LanIp -CertFile $certPath -KeyFile $keyPath -CertDir $OutputDir
        }
        else {
            $usedMethod = New-CertWithPowerShell -Ip $LanIp -CertFile $certPath -KeyFile $keyPath
        }
    }
}

# Luu IP da nhung trong SAN de tu dong phat hien khi doi Wi-Fi/Hotspot
Write-Utf8NoBomLf -FilePath $ipRecord -Content "$LanIp`n"

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host " TAO CHUNG CHI SSL LAN THANH CONG!" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host " Phuong thuc : $usedMethod"
Write-Host " SAN bao gom : DNS:localhost, IP:127.0.0.1, IP:$LanIp"
Write-Host " Certificate : $certPath"
Write-Host " Private Key : $keyPath"
Write-Host "============================================================" -ForegroundColor Green

return [PSCustomObject]@{
    LanIp      = $LanIp
    CertPath   = $certPath
    KeyPath    = $keyPath
    MethodUsed = $usedMethod
}
