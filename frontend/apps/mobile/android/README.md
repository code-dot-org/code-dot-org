# CodeAI Android app

The Android project for the CodeAI app on Amazon Fire tablets (Amazon
Kids+). What the app does, how to test it and how to release it are in
[../README.md](../README.md); this file covers the native build.

## Requirements

- JDK 21 (`JAVA_HOME`)
- Android SDK platform 36 and build tools 36 (`ANDROID_HOME`, or `sdk.dir`
  in the untracked `local.properties`)
- The landing page copied in by `yarn android:sync` (from the parent
  directory); without it the APK opens a blank page

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANDROID_HOME=~/Library/Android/sdk
```

## Versions

| Setting                 | Value  | Where              |
| ----------------------- | ------ | ------------------ |
| `minSdkVersion`         | 28 (Android 9, Fire OS 7) | `variables.gradle` |
| `compileSdkVersion`     | 36     | `variables.gradle` |
| `targetSdkVersion`      | 36     | `variables.gradle` |
| Android Gradle plugin   | 8.13   | `build.gradle`     |
| Kotlin                  | 2.4    | `build.gradle`     |
| Gradle                  | 8.14   | `gradle/wrapper/gradle-wrapper.properties` |
| Capacitor               | 7      | `../package.json`  |
| ABI                     | `arm64-v8a` only | `app/build.gradle` |

`variables.gradle` pins `androidx.core` at 1.18 and `androidx.webkit` at
1.14; its comments say why. Do not raise them without testing on a Fire
tablet: `androidx.webkit` 1.18 crashes the app at launch there.

## Tasks

From this directory:

```bash
./gradlew assembleDebug       # app/build/outputs/apk/debug/codeai-<versionName>-debug.apk
./gradlew assembleRelease     # app/build/outputs/apk/release/CodeAI - Amazon Kids+ Edition.apk, unsigned
./gradlew testDebugUnitTest   # JVM unit tests (Robolectric), app/src/test
./gradlew lintDebug           # Android lint; report in app/build/reports/
```

Install and launch a debug build:

```bash
adb install -r app/build/outputs/apk/debug/codeai-1.0.0-debug.apk
adb shell am start -n org.codeai/.MainActivity
```

With more than one device attached, add `-s <serial>` to `adb` (see
`adb devices`).

## Build types

- **debug**: debuggable; WebView debugging on; Capacitor copies the page
  console to logcat; the page script shows its header controls
  (`BuildConfig.DEBUG`, passed to it as `codeaiDebugBuild`).
- **release**: R8 shrinks and obfuscates (`proguard-rules.pro`); the
  output is named for Amazon's submission and left unsigned, since Amazon
  signs it. To install one locally, sign it with the debug key as described
  in [../README.md](../README.md#release).

## Project files Capacitor owns

`yarn android:sync` (`cap sync android`) writes:

- `app/src/main/assets/public/` and `app/src/main/assets/capacitor.config.json`
  (untracked): the landing page and Capacitor's config;
- `app/capacitor.build.gradle` and `capacitor.settings.gradle` (tracked):
  plugin wiring. Review their diff after a sync.

`app/src/main/res/layout/capacitor_bridge_layout_main.xml` replaces
Capacitor's layout of the same name, to put the WebView inside
`LandscapeFrame`.
