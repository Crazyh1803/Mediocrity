# Mediocrity for Android

This is an Android app that runs the same web game (`../index.html`, `../js/`, `../styles.css`, the
audio stems and the two generated textures) full-screen in a WebView. The game code isn't copied
into this folder. Each build syncs it from the project root into `app/build/generated/webgame/www`,
so the phone build always matches the browser build.

## Build
Requirements: Android Studio (Ladybug or newer) with Android SDK 35 and JDK 17.

1. In Android Studio choose **Open** and select this `android/` folder. Let Gradle sync. AGP 8.7 needs
   Gradle 8.9+. If Studio asks which Gradle to use, accept its suggestion, or run
   `gradle wrapper --gradle-version 8.11.1` here once to create `gradlew`.
2. Plug in a phone with USB debugging on, then press **Run**. You can also build with
   `./gradlew assembleDebug` and install `app/build/outputs/apk/debug/app-debug.apk`.
3. To publish, use **Build > Generate Signed App Bundle** with your own keystore. Keep keystores out
   of git; `.gitignore` already excludes them.

## Live wallpaper (optional)
Build the wallpaper variant with `./gradlew assembleDebug -PliveWallpaper=true` (default is `false`,
so a normal build is unchanged). It makes a separate app, `com.mediocrity.game.wallpaper`
("Mediocrity Wallpaper"), and its APK is `app/build/outputs/apk/liveWallpaper/debug/app-liveWallpaper-debug.apk`.

To set it: install that APK and tap its icon, which opens the system live wallpaper chooser with
Mediocrity preselected. Press **Set wallpaper**. You can also pick it from the phone's
Wallpaper settings.

The zen flag: the wallpaper loads the game as `index.html?wallpaper=1`, which sets
`Config.ZEN.NO_DROPS`. The game runs in Zen mode, but touches and clicks no longer drop weights, so
the crowd and the beam just carry on. In a browser, open `index.html?wallpaper=1` to see the same
thing; without the flag, Zen drops objects as usual.

## How it behaves on a phone
- It's served from `https://appassets.androidplatform.net/assets/www/` through `WebViewAssetLoader`,
  so `localStorage` (Settings and track choices) and `<audio>` work the same way they do in a
  browser. No network permission is needed.
- It runs full-screen, keeps the screen on, and is locked to landscape (`sensorLandscape` in the
  manifest: opens horizontal, and flips between the two landscape directions with the sensor).
  The activity isn't recreated on rotation, so a run survives flipping the phone.
- **Back** works like the game's Back on menus and in play (in play it returns to the menu). On the
  title screen, Back leaves the app.
- Going home, locking the phone or taking a call pauses the music and timers. They resume when you
  come back. This is handled by `res/raw/lifecycle_shim.js`, which runs before the game's scripts.
  It wraps `Audio`/`AudioContext` only to track the players so it can pause them.
- Credits links open in the phone's browser.
- Long-press text selection and overscroll glow are turned off so touch-and-drag aiming feels like
  the browser version.

`tests/android.test.js` checks that every file the game loads is included in the build's copy list,
and it tests the shim's pause, resume and Back handling.
