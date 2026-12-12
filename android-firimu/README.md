# FIRIMU Native Android

Native Kotlin + Android SDK project workspace.

This branch adds only the `android-firimu/` subtree. It does not modify the existing `tv/`, `firimu/` web application, root website, or any other route.

The Android app integrates with the existing API contract:
- `GET /firimu/api/movies?type=all|movie|series&page=1&limit=48&q=...`
- `GET /firimu/api/movie?path=/YYYY/MM/slug`

The current API returns VJ names in the catalogue response and episode/part records in each title's `parts` array. It does not currently expose separate series, episode, VJ-profile, signed-playback or media-proxy endpoints.

Playback in the native app must use media sources the project is authorized to distribute. The current API's media URLs are provider URLs; do not claim they are signed opaque URLs or conceal their origin. A separate backend project is required for licensed-source playback authorization, short-lived signed URLs, range proxying and failover.

Open `android-firimu/` in Android Studio. Build configuration uses JDK 17, Gradle 8.13, AGP 8.11.x, compile/target SDK 36 and minSdk 23.
