param([switch]$Bundle, [switch]$SkipRuntime)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$android = Join-Path $project 'android'
if (-not $env:JAVA_HOME) {
    $jdk = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Programs\Temurin17') -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
}
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\keytool.exe'))) { throw 'Set JAVA_HOME to a JDK 17 installation.' }
if (-not (Test-Path (Join-Path $env:ANDROID_HOME 'platforms\android-36\android.jar'))) { throw 'Install Android SDK Platform 36 and set ANDROID_HOME.' }

# Keep signing material outside the repository in a user-restricted directory.
$signing = Join-Path $env:LOCALAPPDATA 'SchoolOS\android-signing'
$key = Join-Path $signing 'schoolos-release.jks'
$passwordFile = Join-Path $signing 'password.txt'
New-Item -ItemType Directory -Path $signing -Force | Out-Null
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls.exe $signing /inheritance:r /grant:r "*${sid}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict signing directory permissions.' }
if ((Test-Path $key) -ne (Test-Path $passwordFile)) { throw 'Signing key and password file must both exist. Restore the missing file before building.' }
if (-not (Test-Path $key)) {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $secret = [Convert]::ToBase64String($bytes)
    [IO.File]::WriteAllText($passwordFile, $secret)
} else {
    $secret = [IO.File]::ReadAllText($passwordFile).Trim()
}
try {
    $env:SCHOOLOS_KEYSTORE_PATH = $key
    $env:SCHOOLOS_KEYSTORE_PASSWORD = $secret
    $env:SCHOOLOS_KEY_PASSWORD = $secret
    if (-not (Test-Path $key)) {
        & (Join-Path $env:JAVA_HOME 'bin\keytool.exe') -genkeypair -keystore $key -storetype JKS -alias schoolos-release -keyalg RSA -keysize 4096 -validity 10000 -storepass:env SCHOOLOS_KEYSTORE_PASSWORD -keypass:env SCHOOLOS_KEY_PASSWORD -dname 'CN=SchoolOS, O=SchoolOS, C=IN'
        if ($LASTEXITCODE -ne 0) { throw 'Release key generation failed.' }
    }
    foreach ($abi in @('armeabi-v7a', 'arm64-v8a', 'x86_64')) {
        if (-not (Test-Path (Join-Path $android "app\src\main\jniLibs\$abi\libschoolos_node.so"))) { throw "Android Node runtime is missing for $abi." }
    }
    if (-not $SkipRuntime) {
        Push-Location $project
        try {
            $oldDist = $env:NEXT_DIST_DIR
            $oldStandalone = $env:SCHOOLOS_STANDALONE
            $env:NEXT_DIST_DIR = '.next-offline'
            $env:SCHOOLOS_STANDALONE = 'true'
            & npm.cmd run build
            if ($LASTEXITCODE -ne 0) { throw 'Offline website build failed.' }
            & node scripts/package-android-runtime.mjs
            if ($LASTEXITCODE -ne 0) { throw 'Offline website packaging failed.' }
        } finally {
            $env:NEXT_DIST_DIR = $oldDist
            $env:SCHOOLOS_STANDALONE = $oldStandalone
            Pop-Location
        }
    }
    $task = if ($Bundle) { ':app:bundleRelease' } else { ':app:assembleRelease' }
    & (Join-Path $android 'gradlew.bat') -p $android $task
    if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' }
    $dist = Join-Path $android 'dist'
    New-Item -ItemType Directory -Path $dist -Force | Out-Null
    if ($Bundle) {
        Copy-Item (Join-Path $android 'app\build\outputs\bundle\release\app-release.aab') (Join-Path $dist 'SchoolOS-release.aab') -Force
    } else {
        $apk = Join-Path $dist 'SchoolOS-release.apk'
        Copy-Item (Join-Path $android 'app\build\outputs\apk\release\app-release.apk') $apk -Force
        $signer = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0\apksigner.bat'
        & $signer verify --verbose $apk
        if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    }
    Write-Output "Android output: $dist"
} finally {
    Remove-Item Env:SCHOOLOS_KEYSTORE_PATH,Env:SCHOOLOS_KEYSTORE_PASSWORD,Env:SCHOOLOS_KEY_PASSWORD -ErrorAction SilentlyContinue
    $secret = $null
}
