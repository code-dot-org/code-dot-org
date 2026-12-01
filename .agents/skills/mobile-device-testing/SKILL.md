---
name: mobile-device-testing
description: Test the CodeAI Android app (frontend/apps/mobile) on Fire tablets and Android emulators over adb - install builds, inspect and drive the WebView through the DevTools protocol, take screenshots, map page coordinates to taps, test orientation, split screen, offline, release builds and Amazon Kids child profiles. Use before testing any change to the mobile app on a device.
---

# Testing the CodeAI app on devices

The app is `org.codeai`, one activity (`org.codeai/.MainActivity`) with one
WebView. Read `frontend/apps/mobile/README.md` first; its "Testing" section
lists what to check for a change. This skill is how to check it. Run the
commands below from the repository root.

Scripts in `scripts/`:

- `forward.sh [serial] [port]`: forwards the WebView DevTools socket of the
  app process that belongs to the device's current user (the profile on
  screen) to `localhost:<port>` (default 9222) and prints the port. Debug
  builds only. Fails, saying why, when the app is not running or has no
  socket yet.
- `cdp.mjs <port> eval <expression>`, `cdp.mjs <port> eval-file <file>`,
  `cdp.mjs <port> goto <url>`: evaluates in, or navigates, the app's page
  through the DevTools protocol. Node 22, or Node 20 with
  `--experimental-websocket`.

## Before touching a device

- `adb devices -l` lists serials. With more than one, pass `-s <serial>` to
  every `adb` call.
- The owner may be using a real tablet. Check what is in front first:
  `adb -s <serial> shell dumpsys window | grep mCurrentFocus`. If it is not
  `org.codeai`, or the owner is working in Settings, ask before launching or
  stopping anything.
- Ask before `adb uninstall org.codeai` and before installing a build signed
  with another key: both delete the app's data on the device.
- Do not change device settings on a real tablet (Wi-Fi, stay awake,
  developer options, parental controls) without asking. Never unlock the
  lock screen or type a parent PIN. On an emulator you own, settings are
  fair game.
- A sleeping or locked screen hides the page. Check
  `adb shell dumpsys power | grep mWakefulness` and
  `adb shell dumpsys window | grep isKeyguardShowing`; a page that is
  hidden does not lay out, so measurements and `ResizeObserver` stall.
  `adb shell input keyevent KEYCODE_WAKEUP` wakes the screen; leave
  unlocking to the owner.

## Know the device and the build

```bash
adb shell getprop ro.product.model                # e.g. KFRAPWI (Fire HD 8, 2022)
adb shell getprop ro.build.version.sdk            # 30 = Android 11 = Fire OS 8
adb shell getprop ro.build.version.name           # Fire OS version, on Fire tablets
adb shell dumpsys webviewupdate | grep -i "current webview"
adb shell dumpsys package org.codeai | grep -E "versionCode|pkgFlags|installerPackageName"
```

`pkgFlags` with `DEBUGGABLE` is a debug build. `installerPackageName=com.amazon.venezia`
is an Appstore or Live App Testing install, signed by Amazon.

| Target                      | Why it matters                                                                  |
| --------------------------- | ------------------------------------------------------------------------------- |
| Real Fire OS 8 tablet       | Amazon's WebView, Amazon Kids, the Appstore; the reference device               |
| Fire 7 2022 emulator (API 30) | WebView 91: no document-start scripts, so the page script arrives late       |
| Android 16 emulator (API 36)  | Ignores the landscape lock; exercises `LandscapeFrame` and split screen      |

## Install and launch

```bash
(cd frontend/apps/mobile/android && ./gradlew assembleDebug)
adb install -r frontend/apps/mobile/android/app/build/outputs/apk/debug/codeai-1.0.0-debug.apk
adb shell am force-stop org.codeai
adb shell am start -n org.codeai/.MainActivity
```

`INSTALL_FAILED_UPDATE_INCOMPATIBLE` means the installed app has another
signature; see "Before touching a device".

A cold start shows the launch screen, then the landing page, or the last
studio.code.org page the app showed (it resumes it). Wait until the
DevTools socket exists before driving the page:

```bash
for i in $(seq 30); do
  .agents/skills/mobile-device-testing/scripts/forward.sh && break
  sleep 1
done
```

It prints why it is not ready yet each second, and gives up after 30
tries.

Avoid `adb shell pidof org.codeai` for this: with a child profile in use,
the app runs once per profile and `pidof` prints every process.

## Drive and inspect the page (debug builds)

```bash
S=.agents/skills/mobile-device-testing/scripts
cdp() { node --experimental-websocket --no-warnings "$S/cdp.mjs" "$@"; }  # Node 20, as .nvmrc pins
port=$($S/forward.sh)                          # or: $S/forward.sh <serial> 9333
cdp $port eval 'location.href'
cdp $port goto https://studio.code.org/s/oceans/lessons/1/levels/2
cdp $port eval 'JSON.stringify({w: innerWidth, h: innerHeight, dpr: devicePixelRatio})'
```

The process id changes on every launch; run `forward.sh` again after a
restart. Use a separate port per device when driving two at once.
Navigating between the landing page and studio.code.org can replace the
page's DevTools target, so `cdp.mjs` opens a new session for each command;
keep commands separate rather than holding one connection.

Useful checks:

- Page script ran: `window.__codeaiPageScript === true` and
  `!!document.getElementById('codeai-app-style')`. Guard set without the
  style means the script stopped partway; look in logcat.
- Element position: `JSON.stringify(document.querySelector(sel).getBoundingClientRect())`.
- Keyboard and viewport: `visualViewport.width`, `visualViewport.height`,
  `visualViewport.offsetTop`.
- Header centering: the offset `document.documentElement.style.getPropertyValue('--codeai-header-offset')`.

Put long expressions in a file and use `eval-file`; shell quoting of
JavaScript inside `bash -c` is error-prone.

Page console and errors:

```bash
adb logcat -c
adb logcat -s Capacitor/Console chromium
```

## Screenshots and taps

```bash
adb exec-out screencap -p > screen.png                      # device pixels
magick screen.png -crop 1280x70+0+0 header.png               # ImageMagick
adb shell input tap <x> <y>                                  # device pixels
adb shell input keyevent KEYCODE_BACK
adb shell input text 'hello'
```

Page coordinates are CSS pixels. Device pixels = CSS pixels ×
`devicePixelRatio`, plus the WebView's offset on screen. The app draws
edge to edge with the status bar hidden, so the WebView usually starts at
the top-left, but check `adb shell dumpsys activity top | grep app_content`
for the frame's bounds. When `LandscapeFrame` has turned the page (Android
16, tablet held upright), x and y swap and one axis reverses; compute the
point from the frame bounds and the turn, or tap through the accessibility
tree instead.

Accessibility tree, which also works for release builds:

```bash
adb shell uiautomator dump /sdcard/ui.xml && adb exec-out cat /sdcard/ui.xml > ui.xml
adb shell rm /sdcard/ui.xml
```

Node bounds are screen pixels, clipped to the display. Fire WebViews put a
web element's label in `content-desc`.

## Release builds

Release builds have no DevTools socket. Use screenshots and the
accessibility tree. To install one locally over a debug build, sign it with
the debug key (`frontend/apps/mobile/README.md`, "Release"). Release
builds differ from debug: 100% zoom, no header controls.

## Orientation, split screen, offline

Emulators only, unless the owner agrees:

```bash
adb shell wm user-rotation lock 1        # 0-3: quarter turns
adb shell wm user-rotation free
adb shell dumpsys window displays | grep -o "mRotation=[0-9]"
adb emu rotate                           # emulator: turn the device

# Android 12 and later (Android 16 emulator): split screen. The task id is
# the number after "#" in the app's Task{...} line.
adb shell dumpsys activity recents | grep "A=.*org.codeai"
adb shell dumpsys activity service SystemUIService WMShell splitscreen moveToSideStage <taskId> 0
adb shell dumpsys activity service SystemUIService WMShell splitscreen exitSplitScreen <taskId>
# Android 11 (Fire 7 emulator): split screen
adb shell am start --windowingMode 3 -n org.codeai/.MainActivity

adb shell svc wifi disable; adb shell svc data disable   # offline
adb shell svc wifi enable;  adb shell svc data enable
```

In split screen the other pane needs an app (open Settings in it), or the
divider stays minimized.

## Amazon Kids child profiles

A child profile is another Android user with its own copy of the app:

```bash
adb shell pm list users
adb shell am get-current-user
adb shell pm list packages --user <id> org.codeai
```

The owner creates the profile, adds CodeAI to it in the Parent Dashboard
and switches to it; each needs the parent password or PIN. Do not install
the app into the child user with `pm install-existing`: the Amazon Kids
home shows only apps a parent added, so that would bypass what is being
tested.

Parental controls are set by the owner, in the Parent Dashboard on the
tablet's adult profile or at parents.amazon.com. Observe the app over adb
while they apply: `mCurrentFocus`, screenshots, and whether CodeAI resumes
on the same page afterward.

## Pitfalls

- zsh does not split `ADB="adb -s X"` into words; use arrays, or run
  scripts with bash.
- A WebView 91 page shows the site's chrome before the late-injected page
  script hides it.
- The Fire 7 and Android 16 emulators are Google Android, not Fire OS: no
  Amazon Kids, Appstore or Amazon WebView.
- Navigating with `goto` while the app is still reopening its remembered
  page starts two loads at once; wait for the first page to settle.
