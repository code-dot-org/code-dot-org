# CodeAI mobile app: agent guide

An Android app (Capacitor, Kotlin) for Amazon Fire tablets in Amazon Kids+.
It shows a bundled landing page, built from `frontend/apps/studio`, and
opens curricula from studio.code.org in one WebView. Children use it signed
out, in an Amazon Kids child profile.

Read before changing anything here:

1. [README.md](README.md): how the app works, setup, testing, release.
2. [android/README.md](android/README.md): native build, versions.
3. `frontend/apps/studio/README.md`, section "Mobile build", before
   changing the landing page.
4. The `mobile-device-testing` skill (`.agents/skills/mobile-device-testing`)
   before testing on a tablet or emulator.

The repository's writing and comment rules (root `AGENTS.md`) apply. Code
here comments only what the code cannot say; follow the existing comments'
voice.

## Ground rules

Amazon reviews the app against Amazon Kids+ rules; the app is for children.
Never:

1. **Collect or send data of the app's own.** No analytics, crash
   reporting, ads or third-party SDKs; no device, account or profile
   identifiers. Beyond the site's own traffic, the app adds only the
   User-Agent token (`SitePolicy.userAgentToken`) and a few cookies of its
   own (language, course reset, debug zoom). Do not add analytics even when
   it would help debugging.
2. **Open a way out of the app.** No browser, other app, Share, web search,
   settings, store, purchase, mail or sign-in. Links off studio.code.org are
   ignored, not handed to Android. Permission prompts and the file picker
   are denied (`AppChromeClient.kt`); the text-selection menu loses its
   leaving actions (`WebViewSetup.kt`).
3. **Request a new permission.** The manifest asks for `INTERNET` and
   `ACCESS_NETWORK_STATE` only.
4. **Load a host other than `https://studio.code.org`** in the WebView,
   except the bundled landing page. YouTube stays blocked.
5. **Change an activity.** The app is a wrapper: fixes apply to all pages
   (navigation, chrome, orientation, loading). A site behavior the app must
   change goes in a `workaround_*.js` file marked TEMPORARY, with the
   reason, so it can move into the site later.
6. **Hard-code a platform, store or install source.** Read them from
   Android (`installSource()` in `WebViewSetup.kt`), never from constants.
7. **Break landscape or English.** The app is landscape only and English
   only (`SitePolicy.APP_LOCALE`, `workaround_english_only.js`).
8. **Link a child to a page meant for adults.** The privacy policy is
   copy-only text on the landing page, not a link.

## Keep in step

| If you change                                          | Also change                                                           |
| ------------------------------------------------------ | --------------------------------------------------------------------- |
| `SITE_ORIGIN` in `SitePolicy.kt`                       | `server.allowNavigation` in `capacitor.config.ts`                     |
| A curriculum URL's host in `curricula.ts`              | `server.allowNavigation`, and `SitePolicy` rules                      |
| `FINISHED_FRAGMENT` or `RESET_PATH` in `SitePolicy.kt` | `frontend/apps/studio/src/routes/launcher.tsx`                        |
| `OFFLINE_PATH` in `MainActivity.kt`                    | `frontend/apps/studio/src/routes/offline.tsx`                         |
| The app's User-Agent name                              | See below                                                             |
| A file in `res/raw`                                    | `PAGE_SCRIPT_FILES` in `PageScript.kt` (order matters)                |
| A hidden element (`page_site_chrome.js`)               | Its item number from "Elements to Hide in the Wrapper", if it has one |
| `versionCode` for an Amazon upload                     | Must be higher than the last uploaded                                 |

The app's User-Agent name is `MOBILE_APP_NAME` in
`lib/cdo/shared_constants.rb`. To change it, edit it there, regenerate
`@code-dot-org/shared-constants` with
`cd apps && bundle exec ./script/generateSharedConstants.rb` (CI fails if
the generated file is stale), and update `lib/cdo/user_agent_parser.rb` and
`dashboard/test/lib/services/anonymous_level/client_recording_test.rb`.

## Commands

```bash
# frontend/apps/mobile
yarn android:sync            # build Studio's mobile build, copy it into android/
yarn dev                     # landing page in a browser
yarn lint && yarn typecheck  # capacitor.config.ts only

# frontend/apps/mobile/android (JAVA_HOME = JDK 21)
./gradlew assembleDebug testDebugUnitTest lintDebug
./gradlew assembleRelease

# frontend/apps/studio
yarn test src/components/launcher src/routes

# repository root, before reporting success
./tools/hooks/pre-commit     # lints changed JS/TS/Ruby; not Kotlin or res/raw
```

`res/raw/*.js` are not linted or formatted by any tool (`android/` is
ignored). Keep them in the existing style by hand: 2-space indent, single
quotes, `var` and function declarations at top level.

## Where things go

- **A curriculum:** `frontend/apps/studio/src/config/curricula.ts`. The
  image goes in `src/config/brand/assets/catalog/` as WebP, quality 80. The
  list ships in the APK, so a change needs a new build and Amazon review.
- **Hide a site element:** add its selector to `HIDDEN` (removed from
  layout) or `INVISIBLE` (keeps its space) in `page_site_chrome.js`.
  The `html:not(#codeai-app)` prefix adds one ID of specificity, so these
  rules beat the site's own `!important` rules on the same element. Hide
  with CSS; never remove nodes React owns.
- **Block a host or a path:** `SitePolicy.kt` (`BLOCKED_HOSTS`,
  `CERTIFICATE_PATHS`), with a unit test in `SitePolicyTest.kt`.
- **Decide a navigation:** `AppWebViewClient.shouldOverrideUrlLoading`;
  keep the rule itself in `SitePolicy` so it can be unit-tested.
- **App-level behavior** (Back, home, resume, reset, offline):
  `MainActivity.kt`.
- **A site bug the app works around:** a new `workaround_<name>.js`,
  starting with the TEMPORARY WORKAROUND header the others use, added to
  `PAGE_SCRIPT_FILES`.
- **Debug-only tools:** `page_debug_controls.js`, guarded by `DEBUG_BUILD`.

## Page script

`PageScript.kt` joins the `res/raw` files, in `PAGE_SCRIPT_FILES` order,
into one function after a prelude that defines `codeaiDebugBuild` and
`codeaiResetToken`. Consequences:

- The files share one scope; top-level names must not collide.
  `page_common.js` holds what several use (`DEBUG_BUILD`, `onPageChange`,
  `pageCourse`, `cookieValue`).
- `onPageChange(handler)` handlers run at start and on every DOM mutation.
  Keep them to lookups and no-ops: no layout reads
  (`getBoundingClientRect`, `offsetWidth`), no `document.cookie` reads per
  call. Measure in a `ResizeObserver` or event handler instead.
  `page_watch.js` runs last and starts the observer.
- A handler that throws stops the handlers after it, for that change.
  Guard anything that can fail.
- The script normally runs at document start, when `<html>` exists but
  `<head>` and `<body>` may not. On WebViews without document-start scripts
  (WebView 91 on the Fire 7 emulator) `AppWebViewClient` injects it with
  `evaluateJavascript` when each page first shows; that call can land in
  the next page. The prelude skips a page with no `<html>` or another
  origin without setting its run-once guard. Keep that check.
- It must run on old WebViews. The oldest tested is Chromium 91 (Fire 7
  emulator); Fire OS 7 tablets may run older. Do not use syntax or APIs
  newer than that without a fallback. `workaround_webview_compat.js` holds
  polyfills the site needs.
- The site's React may re-render or replace elements at any time; reapply
  in `onPageChange`, and never assume a node stays.

## Native code

- Kotlin, official style, 4-space indent; match the surrounding file.
- Pure rules belong in `SitePolicy` (an `object` with no Android state) and
  get a test in `SitePolicyTest.kt` (Robolectric, for `android.net.Uri`).
- One WebView for the whole app; pages open in it, never in a new window.
- Android 16 ignores `screenOrientation` on large screens, which includes
  every Fire tablet. `LandscapeFrame` turns the page a quarter turn when the
  window is portrait, and `AppWebView` corrects the accessibility geometry
  Chromium computes for the turned view. Test orientation changes on the
  Android 16 emulator, including split screen.
- `LoadingCover` blocks touches and hides the page from screen readers
  while it shows; it must restore focusability when it hides, or text
  fields stop opening the keyboard.

## Testing before reporting done

1. `./gradlew assembleDebug testDebugUnitTest lintDebug`, and the Studio
   tests if the landing page changed.
2. On a real Fire tablet and on the Fire 7 2022 emulator (the weakest
   target, and the one without document-start scripts): the checks in
   README.md, "Testing", that the change could affect.
3. Orientation or layout changes: also the Android 16 emulator.
4. Header or page-chrome changes: also a release build, since debug builds
   add controls to the header.
5. Parental-control or lifecycle changes: also an Amazon Kids child profile.

Report what was tested where, and what was not.

## Devices

- Ask before uninstalling the app or installing a build signed with a
  different key; both delete the app's data on that device. Back up first
  if the owner wants it kept.
- Do not change device settings (Wi-Fi, stay-awake, developer options,
  parental controls) without asking. Never unlock a lock screen or enter a
  parent PIN.
- The owner may be using the tablet. Check the foreground app
  (`adb shell dumpsys window | grep mCurrentFocus`) before starting or
  stopping anything.
- A sleeping or locked tablet hides the page: `ResizeObserver` and
  animation frames stop, and measurements never update.

## Gotchas

- Debug and release differ: release forces 100% zoom, has no header
  controls and no WebView debugging.
- Live App Testing and Appstore builds are signed by Amazon; a debug build
  cannot be installed over them without uninstalling.
- The Fire 7 emulator's WebView 91 shows the site's chrome for a moment
  before the late-injected page script hides it. That is expected there.
- `androidx.webkit` 1.18 crashes at launch on Fire WebViews; keep
  `variables.gradle`'s pins.
- `yarn android:sync` rewrites tracked Capacitor Gradle files; check the
  diff.
- The Amazon Parent Dashboard works only when the Amazon account's default
  address is in a country where Amazon Kids is offered.
- Amazon Kids limits screen time per child profile and activity type, not
  per app.

## Keep docs current

- README.md: setup, commands, behavior, test checklist, status.
- android/README.md: versions, Gradle tasks, build types.
- This file: rules an agent broke or nearly broke.
- `frontend/apps/studio/README.md`, "Mobile build": the Studio side.
