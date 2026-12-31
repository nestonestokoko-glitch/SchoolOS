# SchoolOS for Android

The Android app runs the SchoolOS web app and its SQLite database on the device. It opens directly into the SchoolOS workspace, so it does not ask for a hosted school address or require a MySQL server. The database and uploaded files stay in this app's private storage. Android devices do not automatically sync data with one another or with a hosted MySQL installation.

The app uses the existing package name `com.schoolos.mobile`. Release builds keep the same signing key and increment the version code, so they install as updates over earlier SchoolOS APKs without clearing app data. When online, the app checks the latest GitHub release and offers to update the installed SchoolOS app from inside the app.

## Build

Install JDK 17, Android SDK Platform 36 and Build Tools 36.0.0. Set `JAVA_HOME` and `ANDROID_HOME` if they are outside the locations detected by the script. From the repository root run:

```powershell
rtk proxy powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-android.ps1
```

The signed APK is written to `android/dist/SchoolOS-release.apk`. Add `-Bundle` to create `android/dist/SchoolOS-release.aab` for Play Console.

The first build creates a release key under `%LOCALAPPDATA%\SchoolOS\android-signing`. Windows file permissions restrict the directory to the current user and SYSTEM. Keep the key and its password securely backed up. A lost signing key prevents updates to directly distributed APKs signed with that key. To move builds to another machine, securely transfer the key and password and configure the `SCHOOLOS_KEYSTORE_PATH`, `SCHOOLOS_KEYSTORE_PASSWORD` and `SCHOOLOS_KEY_PASSWORD` environment variables for Gradle. Never commit signing secrets.

## Install and distribution

The APK is locally signed and can be installed directly. For in-app updates outside Google Play, Android requires the user to allow installs from SchoolOS once and confirm each update in the Android installer. Android does not permit a sideloaded app to silently install its own updates. Sideloaded apps may still receive a Play Protect scan or warning. Play Protect verification and automatic Play Store updates require publishing through Google Play; an APK signature alone cannot grant that status. The signed AAB is ready for the Play Console submission process, subject to Google review and developer account requirements.

The local database is stored in Android app-private storage and is not automatically backed up or synced. Back up important school data before removing the app or clearing its storage. Browser development and hosted deployments continue to use MySQL; Android's local SQLite data is separate from those databases.

## In-app OTA updates (1.14.1+)

Starting with Android `1.14.1` (`versionCode 17`), the app supports lightweight, cryptographically signed **runtime OTA updates** via `RuntimeUpdater.java`:

- Web/UI/API updates are packaged into `schoolos-runtime.zip` (~33 MB instead of the ~130 MB full APK) with a monotonic `runtime-version.txt`, and signed using the **same** Android release keystore via `scripts/SignRuntime.java` to produce `runtime-manifest.json`.
- Both files are published to the rolling GitHub prerelease tag `runtime-latest` (so GitHub's `/releases/latest` stays dedicated to full APK releases for `AppUpdater.java`).
- On launch/resume, if no newer full APK is available, the app verifies the manifest signature against its own installed APK signing certificate, downloads the zip, re-verifies size + SHA-256 + signature, unpacks it cleanly into `files/ota-runtime-<version>`, and restarts the local server in-place without touching `data/schoolos.sqlite` or opening Android's installer.
- If an OTA runtime ever fails to boot, `MainActivity` marks it failed, deletes it, and automatically falls back to the APK's bundled runtime.

> **One-time upgrade note:** Devices currently on `1.14.0` do not yet contain `RuntimeUpdater.java`. They must install `1.14.1` once as a signed APK update (using the original Windows signing key) to enable OTA updates for all future releases.

## Automated releases with GitHub Actions

`.github/workflows/android-release.yml` builds and signs both full APK releases (preserving native Node libraries from the previous release and asserting the signing certificate SHA-256 matches) and runtime OTA updates.

Upload your existing Windows release key once from PowerShell on the machine holding `%LOCALAPPDATA%\SchoolOS\android-signing\`:

```powershell
$signing = Join-Path $env:LOCALAPPDATA 'SchoolOS\android-signing'
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $signing 'schoolos-release.jks'))) | gh secret set SCHOOLOS_KEYSTORE_BASE64
Get-Content (Join-Path $signing 'password.txt') -Raw | ForEach-Object { $_.Trim() } | gh secret set SCHOOLOS_KEYSTORE_PASSWORD
```

Once those two secrets are set (plus optional `SCHOOLOS_KEY_PASSWORD` / `SCHOOLOS_KEY_ALIAS` if different from the store password / `schoolos-release`):

1. Run **Actions → Android Release & OTA → Run workflow** with `mode = apk` (`version_name = 1.14.1`, `version_code = 17`) once so `1.14.0` devices upgrade in-place via `AppUpdater`.
2. After that, every push to `main` touching web/runtime files (or `mode = ota`) automatically publishes a signed OTA update to `runtime-latest`.

