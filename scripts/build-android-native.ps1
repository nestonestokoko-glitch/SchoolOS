$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
& node (Join-Path $PSScriptRoot 'prepare-node-mobile.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Node Mobile preparation failed.' }
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$ndk = Join-Path $sdk 'ndk\28.2.13676358\toolchains\llvm\prebuilt\windows-x86_64'
if (-not (Test-Path (Join-Path $ndk 'bin\clang.exe'))) { throw 'Install Android NDK 28.2.13676358.' }
$node = Join-Path $env:LOCALAPPDATA 'SchoolOS\build-cache\node-mobile-18\bin'
$jni = Join-Path $root 'android\app\src\main\jniLibs'
$source = Join-Path $root 'android\app\src\main\cpp\schoolnode.c'
$targets = @(
    @('arm64-v8a', 'aarch64-linux-android26-clang.cmd', 'aarch64-linux-android'),
    @('armeabi-v7a', 'armv7a-linux-androideabi26-clang.cmd', 'arm-linux-androideabi'),
    @('x86_64', 'x86_64-linux-android26-clang.cmd', 'x86_64-linux-android')
)
foreach ($target in $targets) {
    $abi, $compiler, $triple = $target
    $out = Join-Path $jni $abi
    New-Item -ItemType Directory -Force $out | Out-Null
    $lib = Join-Path $node $abi
    Copy-Item (Join-Path $lib 'libnode.so') $out -Force
    Copy-Item (Join-Path $ndk "sysroot\usr\lib\$triple\libc++_shared.so") $out -Force
    & (Join-Path $ndk "bin\$compiler") -shared -fPIC -O2 $source "-L$lib" '-lnode' '-llog' '-Wl,-z,max-page-size=16384' '-Wl,--no-undefined' '-o' (Join-Path $out 'libschoolnode.so')
    if ($LASTEXITCODE -ne 0) { throw "Native build failed for $abi" }
}
