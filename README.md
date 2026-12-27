# DOOMSDAY DELIVERY

Voice-driven delivery of one very fragile nuclear bomb: desert highway → foothills → mountain → UFO.
Three.js + TypeScript + React + Vite, wrapped with Capacitor 8 for Android. Node + Socket.IO server.

## Status

| Verified | Not verified |
|---|---|
| Typecheck and web build | APK compile (no Android SDK where this was written) |
| Headless runs: solo, versus x4, co-op x2 and x4 finish the course | Anything on a physical phone: frame rate, mic levels, tilt direction |
| Server: rooms, limits, host-only start, ~20 Hz snapshots, results | "STOP" with the offline speech model (its download host was blocked) |
| Desktop Chrome: fake mic drives the truck, on-screen STOP holds it, two clients share a room | Play over real mobile networks |

## Folder structure

```
doomsday-delivery/
├── capacitor.config.ts
├── package.json, vite.config.ts, tsconfig.json
├── shared/                  # used by client AND server
│   ├── types.ts             # inputs, truck state, network messages
│   ├── track.ts             # road geometry, zones, hazard layout
│   └── TruckPhysics.ts      # driving, bomb integrity, chain tether
├── server/index.ts          # authoritative room server
├── client/
│   ├── index.html
│   ├── public/models/       # offline speech model goes here
│   └── src/
│       ├── App.tsx, main.tsx, styles.css
│       ├── hud/MobileHUD.tsx
│       └── game/            # VoiceController, BrakeLatch, TrackBuilder, Game, truckMesh, effects, net, save
├── tests/                   # sim.test.ts, server.test.ts, bot.ts
├── scripts/fetch-voice-model.sh
├── android/                 # native project (manifest: android/app/src/main/AndroidManifest.xml)
└── .github/workflows/android.yml
```

## Microphone permissions (already in the manifest)

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-permission android:name="android.permission.INTERNET" />
```

## Run in a desktop browser

```bash
npm ci
npm run voice-model   # once, ~40 MB; needs curl, unzip, tar
npm run dev           # http://localhost:5173
npm run server        # second terminal, port 3001
npm test
```
Keys: ← → steer, Space = STOP, ↑ = drive without a mic. In the lobby use `http://localhost:3001`.
The mic only works on `localhost` or https, so to test on a phone use the APK.

## Build the APK

### Option A: GitHub Actions (nothing to install)
Push this folder to a GitHub repository, open **Actions → Build APK**, then download the `app-debug` artifact and unzip it.

### Option B: on your computer
Install Node 22+ and a current Android Studio (it provides JDK 21 and the SDK). In SDK Manager install **Android 16 (API 36)**.

```bash
npm ci
npm run voice-model          # Windows: run in Git Bash (needs unzip)
npm run android:sync         # web build, then copy into android/
export ANDROID_HOME="$HOME/Android/Sdk"   # macOS: $HOME/Library/Android/sdk
cd android
./gradlew assembleDebug      # Windows: gradlew.bat assembleDebug
```
Output: `android/app/build/outputs/apk/debug/app-debug.apk`

Or run `npx cap open android` and press Run in Android Studio.

### Install on a phone
1. Settings → About phone → tap **Build number** seven times.
2. Developer options → enable **USB debugging**, connect the cable, accept the prompt.
3. `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`

Without a cable: copy the APK to the phone, open it, and allow "Install unknown apps".

### Signed release APK
```bash
cd android
keytool -genkeypair -v -keystore release.jks -alias doomsday -keyalg RSA -keysize 2048 -validity 10000
cat > keystore.properties <<'P'
storeFile=release.jks
storePassword=YOUR_PASSWORD
keyAlias=doomsday
keyPassword=YOUR_PASSWORD
P
./gradlew assembleRelease    # app/build/outputs/apk/release/app-release.apk
```
Keep the keystore safe and out of git.

## Multiplayer

- **Same Wi-Fi:** run `npm run server` on a computer, find its IP (`ipconfig` / `ifconfig`), and enter `http://<ip>:3001` in the lobby. Allow the port through the firewall.
- **Over the internet:** deploy to any Node host with WebSocket support (start command `npm run server`, port from `PORT`). Use its `https://` URL. You'll need all the dev dependencies installed there, since `tsx` runs the TypeScript.
- One player creates a room, shares the 4-letter code, 2–4 players join, the host picks the mode and starts.

The server simulates everything; phones send steer, throttle, brake and mic level at 20 Hz. Your own truck is predicted locally; others are interpolated 100 ms behind.

## Tuning

| What | Where |
|---|---|
| Top speed, chain length, damage, steering | `shared/TruckPhysics.ts` |
| Track length, curves, slopes, hazards | `shared/track.ts` |
| Voice-to-speed curve | `VoiceController.update()` |
| Medal thresholds | `client/src/game/save.ts` |

## Known limits
- "STOP" uses the offline Vosk model inside the APK. Android's WebView has no Web Speech API, and a second native recogniser would compete for the mic. Without the model the on-screen button still works, and the HUD says `button only`.
- "STOP" releases when you go quiet and then hum or talk again.
- Echo cancellation is on, but loud game audio or music in the room can still push the truck. Recalibrate or lower sensitivity.
- No reconnect mid-race, and the server keeps rooms in memory (single instance).
- App icon and splash are Capacitor defaults.
