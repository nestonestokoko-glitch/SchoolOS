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
