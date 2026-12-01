# CodeAI mobile app

The CodeAI app for Amazon Fire tablets, distributed through the Amazon
Appstore as an Amazon Kids+ app. It opens a landing page that lists a fixed
set of curricula and shows each curriculum, unchanged, from studio.code.org
in the same WebView. Children use it signed out, in an Amazon Kids child
profile, at home.

The app is a [Capacitor](https://capacitorjs.com) shell. Its native code is
Kotlin; its landing page is a build of Studio (`frontend/apps/studio`); its
curricula are studio.code.org pages.

Agents: read [AGENTS.md](AGENTS.md) as well.

- [How it works](#how-it-works)
- [Layout](#layout)
- [Setup](#setup)
- [Development](#development)
- [Running on devices](#running-on-devices)
- [Debug builds](#debug-builds)
- [Testing](#testing)
- [Release](#release)
- [Amazon Kids and Kids+](#amazon-kids-and-kids)
- [Server side](#server-side)
- [Troubleshooting](#troubleshooting)
- [Status](#status)
- [History and references](#history-and-references)

## How it works

```
APK (org.codeai)
├── MainActivity, one WebView (Kotlin, android/app/src/main/kotlin)
│   ├── LandscapeFrame   keeps the page landscape on Android 16
│   ├── LoadingCover     launch screen and spinner while a page loads
│   └── AppWebViewClient where the WebView may go (SitePolicy)
├── landing page          Studio's mobile build, served from the APK at
│                         https://codeai-mobile-app.localhost/launcher
└── page script           res/raw/*.js, injected into every studio.code.org page
        │
        ▼
https://studio.code.org/...   curricula, unchanged
```

- **Landing page.** `yarn build:mobile` in Studio builds `/launcher`
  (the curriculum list, and the congratulations shown when a curriculum is
  finished) and `/offline` into `frontend/apps/studio/dist-mobile`.
  `cap sync` copies that into the APK, which serves it from
  `https://codeai-mobile-app.localhost`. The list is
  `frontend/apps/studio/src/config/curricula.ts`.
- **Curricula.** A card opens its studio.code.org URL in the same WebView,
  so sessionStorage, cookies and Back history carry across pages. Children
  are signed out; their progress lives in the site's sessionStorage, which
  a page script copies to localStorage so it survives an app restart.
- **Navigation policy.** `SitePolicy.kt` and `AppWebViewClient.kt` allow
  only `https://studio.code.org`. Links to other hosts are ignored, not
  opened elsewhere. YouTube is blocked, so video levels fall back to
  Code.org's own player. A certificate page opens the landing page's
  congratulations instead. Two paths the site does not serve,
  `/codeai-app/home` and `/codeai-app/reset`, are handled by the app: home
  and "reset this course".
- **Page script.** `PageScript.kt` joins the files in
  `android/app/src/main/res/raw` into one script and adds it to every
  studio.code.org page as a document-start script. On WebViews without
  document-start scripts it is injected when each page first shows. It
  hides site chrome listed in the "Elements to Hide in the Wrapper"
  document, points the logo at the landing page, centers the lesson
  navigation, reports when a page has settled, and carries temporary
  workarounds (`workaround_*.js`) for site behavior the app needs changed.
- **Kids+ restrictions.** No permissions beyond network access; camera,
  microphone, location and file-picker requests are denied; text selection
  offers no Share or web search; app data is excluded from backup; English
  only; landscape only.
- **Offline.** A studio.code.org page that cannot load shows the landing
  page's offline screen, which retries when the tablet is back online.
- **Resume.** The last studio.code.org page is remembered; a fresh start
  reopens it above the landing page, so Back still reaches the landing page.
  Back on the landing page exits the app.

## Layout

```
frontend/apps/mobile/
├── AGENTS.md               rules and recipes for coding agents
├── README.md               this file
├── capacitor.config.ts     app id, landing page host, allowed host, UA product
├── package.json            yarn scripts: dev, android:sync, android:open, lint
└── android/                Android Studio / Gradle project
    ├── README.md           native build details
    ├── variables.gradle    SDK levels and pinned AndroidX versions
    └── app/
        ├── build.gradle    version, R8, release APK name
        └── src/
            ├── main/
            │   ├── AndroidManifest.xml
            │   ├── kotlin/org/codeai/   native code (see table below)
            │   └── res/
            │       ├── raw/             page script files
            │       └── layout/          root layout, loading cover
            └── test/kotlin/org/codeai/  JVM unit tests (Robolectric)
```

| File                  | Role                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------- |
| `MainActivity.kt`     | Hosts the WebView; Back, home, reset, resume, offline, edge-to-edge insets            |
| `AppWebViewClient.kt` | Allows, blocks or redirects each navigation and request; injects on commit if needed  |
| `SitePolicy.kt`       | Pure rules: allowed origin, blocked hosts, certificate paths, reset links, locale, UA |
| `WebViewSetup.kt`     | WebView settings, User-Agent token, text-selection menu                               |
| `AppChromeClient.kt`  | Denies permission prompts and the file picker                                         |
| `PageScript.kt`       | Builds the page script from `res/raw` and installs it                                 |
| `LoadingCover.kt`     | Launch screen and loading spinner over the page                                       |
| `LandscapeFrame.kt`   | Turns the page a quarter turn where Android 16 ignores the landscape lock             |
| `AppWebView.kt`       | Reports accessibility bounds correctly while the WebView is turned                    |
| `WebResponses.kt`     | Canned responses for blocked requests                                                 |

Elsewhere in the repository:

| Path                                                         | Role                                              |
| ------------------------------------------------------------ | ------------------------------------------------- |
| `frontend/apps/studio/vite.mobile.config.ts`                 | Studio's mobile build                             |
| `frontend/apps/studio/src/routes/launcher.tsx`               | Landing page route; `#finished=` congratulations  |
| `frontend/apps/studio/src/routes/offline.tsx`                | Offline screen route                              |
| `frontend/apps/studio/src/components/launcher/`              | Landing page, congratulations, offline components |
| `frontend/apps/studio/src/config/curricula.ts`               | The curricula the landing page lists              |
| `lib/cdo/shared_constants.rb` (`MOBILE_APP_NAME`)            | App name in the User-Agent                        |
| `lib/cdo/user_agent_parser.rb`                               | Recognizes the app's User-Agent                   |
| `dashboard/lib/services/anonymous_level/client_recording.rb` | Records which client a signed-out learner uses    |

## Setup

Install, once:

- Node and Yarn as described in `frontend/README.md`, then `yarn install`
  in `frontend/`.
- JDK 21. On macOS with Homebrew: `brew install openjdk@21`.
- Android Studio, or the Android command-line tools, with SDK platform 36,
  build tools 36, platform tools (`adb`) and the emulator.

Point Gradle at them, for example in your shell profile:

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANDROID_HOME=~/Library/Android/sdk
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
```

`android/local.properties` (untracked) holds `sdk.dir`; Android Studio
writes it, or create it with `sdk.dir=/path/to/Android/sdk`.

First build, from `frontend/apps/mobile`:

```bash
yarn android:sync                        # build the landing page, copy it into android/
cd android && ./gradlew assembleDebug    # app/build/outputs/apk/debug/codeai-1.0.0-debug.apk
adb install -r app/build/outputs/apk/debug/codeai-1.0.0-debug.apk
```

## Development

What to rebuild depends on what changed:

| Changed                                      | Then                                                |
| -------------------------------------------- | --------------------------------------------------- |
| Landing page, offline screen, `curricula.ts` | `yarn android:sync`, then `./gradlew assembleDebug` |
| Kotlin, layouts, manifest, `res/raw/*.js`    | `./gradlew assembleDebug`                           |
| `capacitor.config.ts`                        | `yarn android:sync`, then `./gradlew assembleDebug` |
| Site behavior on studio.code.org             | nothing in the app; test against the deployed site  |

`yarn android:sync` also regenerates `android/app/capacitor.build.gradle`
and `android/capacitor.settings.gradle`; review their diff before committing.

The landing page can be developed in a browser:

```bash
yarn dev    # from frontend/apps/mobile; Vite prints the URL
```

Open `/launcher` there. A card navigates the tab to studio.code.org, since
the browser has no app around it.

`yarn android:open` opens `android/` in Android Studio, which can build,
run and debug the Kotlin code.

## Running on devices

### Fire tablets

Turn on ADB once: Settings → Device Options → About Fire Tablet, tap
**Serial Number** seven times, then Settings → Device Options → Developer
Options → **Enable ADB**. Connect by USB and accept the prompt on the
tablet. `adb devices` should list it.

The app runs on Fire OS 7 (Android 9) and later. Test on a Fire OS 8
tablet, such as a Fire HD 8, and on an Android 16 Amazon tablet when one is
available. Fire OS 8 is Android 11; its WebView is Amazon's own Chromium
build (`com.amazon.webview.chromium`).

### Emulators

| AVD                       | System image                       | Screen            | Why                                                                                                       |
| ------------------------- | ---------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------- |
| `CodeAI_Fire7_2022_API30` | `android-30;google_apis;arm64-v8a` | 1024×600, 160 dpi | Weakest target. Its WebView 91 has no document-start scripts, so it exercises the fallback injection path |
| `CodeAI_Fire_HD8_API36`   | `android-36;google_apis;arm64-v8a` | 800×1280, 213 dpi | Android 16: ignores the landscape lock on large screens; exercises `LandscapeFrame`                       |

Create them in Android Studio's Device Manager, or:

```bash
sdkmanager "system-images;android-30;google_apis;arm64-v8a"
avdmanager create avd -n CodeAI_Fire7_2022_API30 -k "system-images;android-30;google_apis;arm64-v8a"
# then set hw.lcd.width, hw.lcd.height and hw.lcd.density in
# ~/.android/avd/CodeAI_Fire7_2022_API30.avd/config.ini
emulator -avd CodeAI_Fire7_2022_API30
```

The emulators are Google Android, not Fire OS: no Amazon Kids, no Amazon
Appstore, a different WebView. They do not replace a real tablet.

### Inspecting the WebView

Debug builds allow WebView debugging. In desktop Chrome, open
`chrome://inspect`, or forward the socket and use the DevTools protocol
directly with the scripts in `.agents/skills/mobile-device-testing`. From
the repository root:

```bash
.agents/skills/mobile-device-testing/scripts/forward.sh   # prints 9222
curl -s localhost:9222/json
```

`forward.sh` picks the app process of the profile on screen; with a child
profile in use, the app runs once per profile.

Release builds do not allow it; inspect them with screenshots
(`adb exec-out screencap -p > screen.png`) and the accessibility tree
(`adb shell uiautomator dump`).

## Debug builds

Debug builds add controls to the right of the site header on
studio.code.org pages:

- **Reset course**: forgets this course's progress and reopens its first
  level, as the congratulations' Try again does.
- **Show hidden elements**: reloads the page with everything the page
  script hides shown and outlined; a floating button hides them again.
- **Zoom out / zoom in**: page zoom from 50% to 200%, kept in the
  `codeai_zoom` cookie. Release builds always use 100%.

Debug builds also log the page's console to logcat
(`adb logcat -s Capacitor/Console`).

The controls take space in the header, so a debug build's header is laid
out slightly differently from a release build's. Check header layout in a
release build, or hide the controls from DevTools.

## Testing

Automated:

```bash
# from frontend/apps/mobile/android
./gradlew testDebugUnitTest      # SitePolicy rules, on the JVM
./gradlew lintDebug              # Android lint

# from frontend/apps/mobile
yarn lint && yarn typecheck      # capacitor.config.ts

# from frontend/apps/studio
yarn test src/components/launcher src/routes   # landing page, congratulations, offline
```

The page scripts in `res/raw` have no automated tests and are not covered
by ESLint or Prettier (`android/` is ignored); match the existing style by
hand. Test them on devices.

Manual checks for any change, on a Fire OS 8 tablet and the Fire 7
emulator:

1. Cold start shows the launch screen, then the landing page.
2. Each curriculum opens; the site header shows only the logo and the
   lesson navigation; the logo returns to the landing page.
3. Back steps back through pages, then exits from the landing page.
4. Links off studio.code.org do nothing; nothing opens a browser or
   another app; text selection offers no Share.
5. Offline: turn Wi-Fi off, open a curriculum, see the offline screen;
   turn Wi-Fi on, see it retry.
6. Kill the app mid-curriculum; reopening resumes that page.
7. Finish a short curriculum (AI for Oceans); the congratulations appear,
   and Try again restarts it.
8. Rotate the tablet; the page stays landscape. On Android 16, hold the
   tablet upright too.

For a change that might differ between builds, repeat the relevant checks
in a release build (see [Release](#release)). For anything touching
parental controls, test in a child profile (see
[Amazon Kids and Kids+](#amazon-kids-and-kids)).

## Release

1. Bump `versionCode` (and `versionName` if it is a new version) in
   `android/app/build.gradle`. The Amazon Developer Console refuses an
   APK whose version code is not higher than the last one uploaded, and
   Live App Testing testers get updates only when it rises.
2. Build:

   ```bash
   yarn android:sync
   cd android && ./gradlew assembleRelease
   ```

   The output is `app/build/outputs/apk/release/CodeAI - Amazon Kids+ Edition.apk`,
   unsigned; Amazon signs it. R8 shrinks it to about 2 MB.

3. Upload it to the app in the Amazon Developer Console, push it to Live
   App Testing, and install it on a test tablet from the Appstore.
4. Submit for Amazon Kids+ review. The console settings Kids+ requires
   (category, Kids+ app flag, devices, DRM, content rating) are in Amazon's
   "Amazon Kids+ App Development and Submission Guidelines", which is
   confidential; ask Product for the current copy.

To try a release build locally before uploading, sign it with the debug
key; it then installs over a debug build and keeps the app's data:

```bash
$ANDROID_HOME/build-tools/36.0.0/apksigner sign \
  --ks ~/.android/debug.keystore --ks-pass pass:android --key-pass pass:android \
  --out codeai-release-local.apk "app/build/outputs/apk/release/CodeAI - Amazon Kids+ Edition.apk"
adb install -r codeai-release-local.apk
```

An APK installed from the Appstore (Live App Testing or production) is
signed by Amazon. Android refuses to install a differently signed build
over it; switching means uninstalling, which deletes the app's data on
that tablet (remembered page, signed-out progress, projects).

## Amazon Kids and Kids+

- **Amazon Kids** is free: child profiles on Fire tablets and the parental
  controls around them (screen time, bedtime, Learn First, which apps a
  child may open, the Parent Dashboard). A parent shares apps they own with
  a child profile.
- **Amazon Kids+** is a paid subscription that adds Amazon's catalog of
  kids' books, videos, apps and games. After Kids+ review, CodeAI is part
  of that catalog. Live App Testing does not put an app in the catalog.

To test in a child profile:

1. On the tablet's adult profile, Settings → Profiles & Family Library →
   add a child profile.
2. Child's settings → Manage Content opens the Parent Dashboard. It works
   only when the Amazon account's default address is in a country where
   Amazon Kids is offered.
3. In the Parent Dashboard, open Content, tap CodeAI in "Manage Apps and
   Content", and turn on the child profile under "Manage access".
4. Switch to the child profile from Quick Settings or the lock screen.
   Leaving it needs the parent PIN.

A child profile is a separate Android user (`adb shell pm list users`),
with its own copy of the app's data.

Amazon Kids limits time per child profile, not per app: a daily limit by
activity type (apps, videos, books), total screen time, bedtime, and Learn
First. The app's job is to stop and resume cleanly when they apply.

## Server side

The app appends `CodeAIMobileApp/<versionName> (<installer>)` to the
WebView's User-Agent, for example
`CodeAIMobileApp/1.0.0 (com.amazon.venezia)`; the installer is the package
Android records as having installed the app, absent for an APK installed
with `adb`. The name comes from `MOBILE_APP_NAME` in
`lib/cdo/shared_constants.rb` (generated into
`@code-dot-org/shared-constants`). `lib/cdo/user_agent_parser.rb`
recognizes it, and `Services::AnonymousLevel::ClientRecording` stores the
client name and install source for each signed-out learner in
`anonymous_level_clients`, so reports can count app learners separately
from web learners.

The app itself collects nothing. Beyond the User-Agent token, it adds only
a few cookies the site reads (language, course reset, and zoom in debug
builds).

## Troubleshooting

| Symptom                                                         | Cause and fix                                                                                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `adb install` fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`   | The installed app has another signature (Appstore build). Uninstalling deletes its data.                                        |
| Landing page is blank or old after a Studio change              | Run `yarn android:sync` before building.                                                                                        |
| Site header or footer shows on a page                           | The page script did not run. Check logcat for page errors; on WebView 91 it is injected late, so the chrome shows for a moment. |
| No `webview_devtools_remote_*` socket                           | Release build, or the app is not running. Debug builds only.                                                                    |
| A page measurement in DevTools never changes                    | The tablet's screen is off; a hidden page does not lay out. Wake and unlock the tablet.                                         |
| App crashes at launch after updating AndroidX                   | `androidx.webkit` 1.18 crashes on Fire WebViews; keep the versions pinned in `variables.gradle`.                                |
| Parent Dashboard says it is available only in certain countries | Set the Amazon account's default address to a supported country.                                                                |
| Live App Testing shows the app as incompatible with a tablet    | The tablet's model is not selected under Supported devices in the Developer Console.                                            |

## Status

As of December 2026, version 1.0.0 is in Live App Testing.

Open:

- **Focus Mode.** The app is expected to support Focus Mode, an Amazon
  Kids educational-time feature. Amazon has not yet said what it requires
  of the app: an SDK, an API, or only the app's category and settings.
- **Parental-control behavior.** Amazon has not yet said which behaviors
  it checks. Interruptions (screen time, bedtime, pause, profile switching)
  are untested in a child profile.
- **Android 16 Amazon tablets.** The Developer Console does not yet offer
  the Android 16 Amazon tablet models for this app, so Live App Testing
  cannot reach them.
- **Kids+ catalog.** How the app appears in the Kids+ catalog can be
  checked only after publication, with a Kids+ subscription.

## History and references

Pull requests, newest first:

- [#77387](https://github.com/code-dot-org/code-dot-org/pull/77387) Center lesson navigation in the app header; page script only in site pages with an html element
- [#77368](https://github.com/code-dot-org/code-dot-org/pull/77368) Keep the page landscape on Android 16 tablets held upright
- [#77365](https://github.com/code-dot-org/code-dot-org/pull/77365) Restore WebView touch focus after the loading cover
- [#77210](https://github.com/code-dot-org/code-dot-org/pull/77210) Record anonymous level client data for MAU reporting
- [#76256](https://github.com/code-dot-org/code-dot-org/pull/76256) Production-ready Amazon Kids+ application

Internal documents, from Product (not in this repository):

- Amazon Fire Kids Phase 1 PRD: scope, requirements, test devices.
- Amazon Kids+ App Development and Submission Guidelines (Amazon
  confidential): submission settings and safety rules.
- Elements to Hide in the Wrapper: the site elements the page script hides;
  its item numbers appear in `page_site_chrome.js`.
