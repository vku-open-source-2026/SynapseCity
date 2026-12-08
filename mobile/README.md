# SynapseCity Android app

Native Android client and home-screen widget for **SynapseCity** (`https://synapsecity.sbs`).
The app is built with Expo SDK 58 / React Native 0.88 and talks directly to the
production City API at `https://synapsecity.sbs/v1`. The UI is **light-first**
(`#F4FBFB`/white/teal), following the production web console palette; the
home-screen widget uses the same light visual language.

## What it does

- **Public assets** in searchable list, nearby and map views, with asset details
  from the NGSI-LD CityAsset projection. The nearby view uses device GPS to sort
  assets within 5 km.
- **Interactive map** using the production City map config (VIETMAP tiles through
  `/v1/map/tiles/...`), with a native radar fallback if tiles fail.
- **QR / NFC scanning**: reads the production QR URL
  (`https://synapsecity.sbs/asset/<code>`) or an NDEF URI from an NFC tag and
  opens the public asset record.
- **Public incidents**: list, search, filter, detail and anonymous citizen
  reporting (`POST /v1/public/incidents`).
- **Operator login**: optional account session for `/v1/alerts` and
  `/v1/notifications`; tokens live in Android SecureStore.
- **Local notifications** for new relevant public incidents.
- **Home-screen widget** (4×3, resizable): nearest asset, status, second asset,
  mini radar, scan and refresh actions, explicit stale-data label.

The app never calls SynapseSOS APIs, never renders hazards/emergency data and
never imports SOS code. The SOS link is public navigation only.

## Build

Prerequisites:

- Node.js 20+ (tested with 24.18)
- JDK 17
- Android SDK platform 37, build-tools 37.0.0, platform-tools
- Android emulator or a physical device

```bash
npm ci
npm run typecheck
npm test
node scripts/verify-production.mjs
npx expo start --dev-client        # development (Metro)
npx expo run:android               # debug install
```

Release APK (signed with the local git-ignored upload keystore when present,
otherwise the debug key):

```bash
npm run build:android
```

Current release artefact (public, served from Tier-1 SynapseOCS through
Tier-2; CI builds unsigned and the production release job signs it):

```text
https://synapsedx.sbs/v1/capabilities/public/files/synapsecity-android-0.1.1-arm64-x86_64/content
SHA-256 dce9b691ef578d81370b86d7ef767b3eb12aa96e7c149cd7001698a6c0515aa5
```

On Windows, generated CMake object paths can exceed `MAX_PATH` when the checkout
path is long. `scripts/build-android.ps1` copies the project to a short build
directory (`C:\synapsecity-build`), links `node_modules`, builds and copies the
APK to `mobile/dist/`. Use it if a direct Gradle build fails with
"Filename longer than 260 characters".

On WSL or Linux, use Node 22, JDK 17 and a Linux SDK at `ANDROID_HOME` with
`platforms;android-37.0`, `build-tools;37.0.0`, `ndk;27.1.12297006`,
`cmake;3.22.1` and `platform-tools`. From `mobile/`:

```bash
node ../scripts/license-gate.mjs --npm-only --npm-lock mobile/package-lock.json \
  --notices-output ../licenses/THIRD-PARTY-NOTICES.generated.txt
(cd android && ./gradlew :app:assembleRelease --max-workers=1 -PreactNativeArchitectures=arm64-v8a,x86_64)
```

The release APK embeds the JS bundle. The Mobile build workflow publishes an
unsigned APK when dispatched against a branch. Runtime dependencies added for
offline and edge-to-edge support are expo-network, expo-crypto and
react-native-safe-area-context, all MIT. Their license texts ship in the APK.

### Signing

`android/keystore.properties` and `android/app/release.keystore` are git-ignored.
A clean checkout still builds a verifiable APK with the debug key. For a
production upload key, generate one and fill both files as documented in
`android/app/build.gradle`.

## Widget

Android widgets cannot be rendered by React Native alone. The widget is native
Kotlin (`android/app/src/main/java/.../widget/`) using `AppWidgetProvider`,
`RemoteViews`, `WorkManager` and a Canvas-rendered mini-map. The JS app writes a
JSON snapshot through the `WidgetBridge` native module.

- Tap card / map → asset detail
- **Quét** → QR/NFC scanner
- **Làm mới** → WorkManager fetches production immediately
- Automatic refresh every 30 minutes and when the app syncs
- Data older than 30 minutes or offline is labelled **Dữ liệu cũ**,
  never presented as current.

Location is the last good foreground fix saved by the app. If permission was
never granted, the widget uses the Đà Nẵng centre and says so.

## Production contract

`node scripts/verify-production.mjs` checks:

- product identity and Tier-2 dependency (`synapsedx.sbs`);
- public assets and asset detail shape;
- public incidents and `404` for unknown references;
- map config/tile template;
- City gateway returns `404 not_found` for SOS namespaces.

## Public reporting (anonymous)

`POST /v1/public/incidents` accepts an optional `CF-Turnstile-Response` header
(`cityApi.createPublicIncident(input, { turnstileToken })`). The response
carries a one-time `edit_token` (+ `edit_token_expires_at`); photo appends use
`cityApi.uploadPublicPhoto(bytes, filename, contentType, { reportId, editToken,
turnstileToken })` then
`cityApi.appendPublicIncidentPhotos(incidentId, fileIds, editToken, turnstileToken)`,
mirroring the web console (`publicApi.createAnonymousIncident` /
`publicApi.uploadPhotos`). Photos must be City public file ids for the same
report and cap at 10 total.

### Saved public data and report drafts

The app keeps a bounded public catalog and the 40 most recently saved asset
details for up to seven days. Cached views show their last successful update.
The app revalidates the public projections when connectivity returns.

Report edits are saved on the device (up to 20 reports) and stay marked
**Chưa gửi** until the user confirms and the app receives a server response.
An interrupted request keeps its exact body and idempotency key. City provides
a 24-hour replay window in server process memory. The app requires explicit
confirmation before retrying, and stops retrying an unconfirmed request when
that window has elapsed. The confirmation screen uses the server's incident
reference and status. A deployment that requires Turnstile offers the public
web form while the native draft remains saved on the device.

## Verification

```bash
npm run typecheck     # TypeScript 6 strict
npm test              # Vitest core tests
npm run verify        # production contract
npm run build:android # release APK
```

Evidence and limitations are recorded in [`../docs/MOBILE_AUDIT.md`](../docs/MOBILE_AUDIT.md).

## Privacy / safety

- HTTPS only; Android cleartext traffic is disabled.
- No analytics SDK, no third-party tracking, no ad SDK.
- No GPS, token or reporter PII in logs.
- Public incident reports are anonymous; contact fields are not sent by this app.
- This is an infrastructure operations app, not an emergency service. For
  emergencies call 112/113/114/115.

## Licence

Apache-2.0. Copyright 2026 VKU.VIC. See `LICENSE` and `NOTICE` in the repository
root.
