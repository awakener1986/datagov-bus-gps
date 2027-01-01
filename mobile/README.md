# T561 Bus Tracker

A small Android-first Expo app that displays live Rapid KL T561 vehicle
positions and bus stops on Google Maps. It reads live positions from the
Prasarana MRT-feeder GTFS Realtime feed and route stops from the GTFS Static
feed on [data.gov.my](https://api.data.gov.my/gtfs-realtime/vehicle-position/prasarana?category=rapid-bus-mrtfeeder).

## Run with Expo Go

Use Node.js 22 or newer, then from this folder:

```sh
npm install
npx expo start --go
```

Open the QR code with Expo Go on an Android phone. Expo Go includes the native
map module and does not need a Google Maps key.

## Google Maps key

Every build outside Expo Go needs a Google Maps key. Without one, the app
crashes when the map loads (`API key not found`).

1. In Google Cloud, enable **Maps SDK for Android** and create an API key.
2. Restrict the key to the Android package `my.datagov.t561bustracker` and the
   SHA-1 of the signing certificate. `npx eas-cli credentials -p android` shows
   the SHA-1 that EAS builds use.
3. Save the key in each EAS environment you build with, entering the value when
   prompted:

   ```sh
   npx eas-cli env:create preview --name GOOGLE_MAPS_API_KEY --visibility sensitive
   npx eas-cli env:create development --name GOOGLE_MAPS_API_KEY --visibility sensitive
   ```

For local builds, copy `.env.example` to `.env` and set the key there instead.
Never commit `.env` or put a real key in `.env.example`.

## Build for Android

| Profile | Use it for | Needs the dev server |
| --- | --- | --- |
| `preview` | Everyday use and sharing | No |
| `development` | Making and testing code changes | Yes |

Both profiles produce an APK with the same package name, so installing one
replaces the other. Raise `version` in `package.json` before each build to tell
them apart.

Standalone build:

```sh
npx eas-cli build --platform android --profile preview
```

Development build, then the server it loads its code from:

```sh
npx eas-cli build --platform android --profile development
npx expo start --dev-client
```

To build locally with Android Studio and an emulator or device configured, run
`npx expo run:android`.

## Feed behavior

The app decodes the binary GTFS Realtime response, filters vehicles whose live
`route_id` is `T561`, and places every valid GPS position on the map. It fetches
once on launch and then every 30 seconds while the app is foregrounded; polling
pauses in the background. The status panel shows the last successful check and
surfaces network or feed errors without hiding the last known bus positions.

On launch, the app downloads the Prasarana MRT-feeder static GTFS ZIP once,
extracts the T561 route's stops, and shows each stop as a tappable map pin with
its name and stop ID. Stops are not polled with the live vehicle positions.

When a successful feed check contains no T561 vehicles, the map shows a
clearly labeled fallback marker at `3.0414985359397497, 101.7049162076782`.
It is not presented as a live GPS position. Feed errors and T561 entries with
missing GPS coordinates do not trigger this fallback.

Vehicle positions are subject to feed availability and may be absent outside
service hours. Feed source: Prasarana via data.gov.my.

## Dark mode

The app opens in dark mode by default. Use the **Dark mode** switch below
**Checkpoint alert** to change it; the choice is saved on the device. Colors and
map styles are in `src/lib/theme.ts`.

## Checkpoint alert

Enable **Checkpoint alert** below the stop count and allow Android notifications
when prompted. While the app remains open, it checks the 30-second live feed for
a T561 bus passing within 120 metres of 32 Avenue Bukit Serdang while moving
toward Perumahan BS 9. It sends a local Android notification once per trip.
The alert only works while the app is open on screen: polling pauses when the
app is in the background or closed, so it does not provide background tracking.

## Troubleshooting

- **The app crashes with `API key not found`:** the build had no Google Maps key.
  Add it to the matching EAS environment and build again.
- **The map is blank:** check that Maps SDK for Android is enabled and that the
  key's package name and SHA-1 match the build.
- **A preview build closes as soon as it opens, but development builds work:**
  check that the `expo-build-properties` plugin and `workManagerKeepRules` are
  still in `app.config.ts`. Without them, R8 strips constructors that WorkManager
  (used by `react-native-maps`) needs at launch.
- **The old app icon still shows after an update:** the launcher may have cached
  it. Uninstall the app, restart the phone and install the new APK.
