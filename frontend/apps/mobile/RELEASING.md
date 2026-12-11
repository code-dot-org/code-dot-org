# Releasing the CodeAI Android app

A release is built by hand on a developer's laptop and uploaded by hand to
the Amazon Developer Console. There is no CI for this app: nothing under
`.github/workflows` or in `.drone.yml` builds, tests or packages it.

[README.md](README.md) introduces the app and [android/README.md](android/README.md)
the native build. This file covers the release: what a machine must
provide, what a release must satisfy, and which steps need access that is
not in this repository.

- [Prerequisites](#prerequisites)
- [Build](#build)
- [Verify the artifact](#verify-the-artifact)
- [Install a release build locally](#install-a-release-build-locally)
- [Upload](#upload)
- [What is not in this repository](#what-is-not-in-this-repository)

## Prerequisites

Android Studio is not required. It supplies an editor and device tooling,
not anything the build needs.

**JDK 21.** Not 17, not 25: `app/build.gradle` sets
`kotlinOptions.jvmTarget = '21'`, and Gradle must run on a matching JDK.

`android/README.md` sets `JAVA_HOME` from `/usr/libexec/java_home`. That
tool finds only JDKs installed as macOS bundles under
`/Library/Java/JavaVirtualMachines`, which on macOS generally means an
installer that prompts for a password. A JDK installed any other way —
a package manager that unpacks into its own prefix, for instance — works
for the build but is invisible to `java_home`, and `JAVA_HOME` must then
point at it explicitly. Confirm the JDK by running `java -version` from
`$JAVA_HOME/bin`, not by assuming the documented line resolved.

**Android SDK**, located by `ANDROID_HOME` or by `sdk.dir` in the
untracked `android/local.properties`. Three packages, no more:

| Package        | Supplies                         |
| -------------- | -------------------------------- |
| Platform 36    | The API the app compiles against |
| Build tools 36 | Packaging, `apksigner`, `aapt2`  |
| Platform tools | `adb`                            |

Platform and build tools must both be 36, matching `compileSdkVersion` in
`variables.gradle`. SDK licences must be accepted once before any package
will install. Any SDK root works; `android/README.md` names Android
Studio's default so that a machine which later installs Studio shares one
SDK.

**Node 20 or newer, and Yarn 4** as pinned by `packageManager` in
`frontend/package.json` and supplied by Corepack. Run yarn from
`frontend/` or below. At the repository root, `yarn` is whichever Yarn is
on `PATH` — Yarn 1, for `apps/` — and it does not read the `frontend/`
workspace. Install dependencies once from `frontend/`.

Ruby, Rails and a dashboard checkout are not involved. The app loads
`studio.code.org` over the network; nothing in the release build comes
from the Rails app.

## Build

1. Raise `versionCode` in `android/app/build.gradle`, and `versionName`
   if this is a new version. The console refuses an APK whose version code
   does not exceed the last one uploaded, and Live App Testing offers an
   update only when it rises. `versionCode` 1 has been uploaded, and the
   file still reads 1.

2. Run `yarn android:sync` in this directory, then `assembleRelease` in
   `android/`. The sync is not optional: it builds Studio's landing page
   and copies it into the Android project, and an APK assembled without it
   opens blank.

3. The artifact is `CodeAI - Amazon Kids+ Edition.apk` under
   `android/app/build/outputs/apk/release/`, about 2 MB after R8, and
   unsigned.

A first build downloads the Gradle distribution and the dependency graph
and takes a few minutes; later builds take well under a minute.

`testDebugUnitTest` and `lintDebug` both pass and neither runs in CI, so
run both before a release.

## Verify the artifact

Amazon's Kids+ submission guidelines constrain the build. Read these from
the built APK and from the merged manifest that the build writes under
`android/app/build/intermediates/`, not from the Gradle source: a
dependency's manifest can override what the source asks for, and only the
merged result is what ships.

| Must be                                       | Set in                |
| --------------------------------------------- | --------------------- |
| `compileSdkVersion` 36                        | `variables.gradle`    |
| `targetSdkVersion` 36                         | `variables.gradle`    |
| `minSdkVersion` 28, unchanged                 | `variables.gradle`    |
| Install location `preferExternal`             | `AndroidManifest.xml` |
| No `AD_ID` permission                         | absence               |
| File name `CodeAI - Amazon Kids+ Edition.apk` | `app/build.gradle`    |

A correct release requests three permissions and no others: `INTERNET`,
`ACCESS_NETWORK_STATE`, and `org.codeai.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`.
The third is declared by `androidx.core`, not by this app. Anything
further has arrived from a new dependency and must be accounted for before
submission, because Kids+ review treats permissions as a privacy surface.

`aapt2 dump badging` reports the package, install location and target SDK;
the merged manifest carries `minSdkVersion` and the full permission list.
Note that the merged manifest is pretty-printed, so `uses-sdk` spans
several lines and matching the element alone yields nothing useful.

**On `arm64-v8a`.** Amazon requires 64-bit ARM, and `app/build.gradle`
sets `abiFilters 'arm64-v8a'`. The APK nevertheless contains no native
libraries, because the app ships no native code and its dependencies
bundle none: it is architecture-neutral and runs on a 64-bit-only tablet.
Inspecting the APK for an `arm64-v8a` directory therefore finds nothing,
and that is correct. Do not read its absence as a failed requirement, and
do not remove the filter — it constrains a native library once something
adds one.

## Install a release build locally

Android will not install an unsigned APK. For local testing, sign the
release APK with the debug keystore, which Gradle creates under `~/.android`
during the first debug build and whose password is the published constant
`android`; `apksigner`, in the build tools, both signs and verifies.
Upload the unsigned APK, never the locally signed one.

An APK installed from the Appstore carries Amazon's signature. Android
refuses to install a differently signed build over it, so moving between
an Appstore build and a local one means uninstalling, which deletes the
app's data on that tablet.

## Upload

Uploading needs an Amazon Developer Console account with access to the
CodeAI app. That is not in this repository and not something a developer
can grant themselves; see below.

With that access: upload the unsigned APK to the app in the console, push
it to Live App Testing, install it from the Appstore on a test tablet,
then submit for Kids+ review. The console settings Kids+
requires are listed in Amazon's "Amazon Kids+ App Development and
Submission Guidelines", which is confidential; ask Product for the current
copy.

The console accepts the unsigned APK and signs it on ingestion. This is
confirmed: an upload has been accepted, and the console then offers to
apply DRM, which it can only do by repackaging and signing. Nothing in
this repository holds or needs a signing key.

### DRM

The console asks whether to let Amazon apply DRM, and warns that the APK
"uses an outdated SDK version that does not include DRM integration".

That warning is about Amazon's Appstore SDK, not the Android API level. It
appears for any app that does not bundle that SDK, and this app does not:
it has no in-app purchasing and calls no DRM API. The `targetSdkVersion`
Kids+ requires is unaffected, and there is nothing in the build to fix.

Answering yes costs no code change; Amazon wraps and signs the APK.
Integrating the Appstore SDK is the alternative, and doing so removes the
question from the console entirely.

What DRM changes at runtime: the Appstore client must be installed and
signed in, and it caches a licence so ordinary offline use still works.
The licence lasts 60 days, with renewal attempted every 24 hours from day 30. A tablet kept offline past 60 days cannot renew, and the app stops
launching until it reconnects.

For a Kids+ release that is an acceptable trade. The catalogue is
subscription-gated, so a tablet offline long enough to expire the licence
has a subscription that cannot validate either, and the app's offline
landing page is there for short gaps — a journey, bad reception — which
the cached licence covers. Durable offline capability is a goal for a
general Play Store build, not for this one.

The setting is chosen per uploaded binary, and every release uploads a
new one, so it can be revisited at any release; binaries already uploaded
keep the setting they were given unless they are replaced. One caveat
that could not be confirmed: some of Amazon's DRM material refers to a
cutoff after which Amazon-applied DRM requires the Appstore SDK instead,
but the submission documentation states no date and none could be found.
Ask Amazon before relying on the wrapper being offered indefinitely.

## What is not in this repository

Everything above can be done by anyone with a laptop and this checkout.
The rest cannot, and is the part of a release that depends on one person.

**Amazon Developer Console access.** Who owns the Code.org publisher
account, who else can sign in to it, and how a second person is added are
recorded nowhere here. This is the one hard dependency in the release
path.

**Signing is not a gap.** `assembleRelease` emits an unsigned APK
deliberately: no Gradle file under `frontend/apps/mobile/` defines a
`signingConfig`, and there is no `keystore.properties`. Amazon signs on
ingestion, as [Upload](#upload) records. There is no release keystore to
create, escrow or lose, and no key custody question for this app.

**Release history.** The repository records nothing about what has been
uploaded, when, or by whom; the console is the only such record. Note that
`versionCode` 1 has been uploaded, so the next release must raise it.

**Device testing.** Verifying a build on a Fire tablet needs a tablet, and
Kids+ behaviour needs a child profile on an account with a Kids+
subscription. Neither is covered here.

**Automation.** P20-2005 covers proving this pipeline end to end. Nothing
here automates any of it; the steps above are the manual pipeline it would
replace.
