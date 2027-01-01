# T561 Bus Tracker

A small Android-first Expo app that displays live Rapid KL T561 vehicle
positions and bus stops on Google Maps. It reads live positions from the
Prasarana MRT-feeder GTFS Realtime feed and route stops from the GTFS Static
feed on [data.gov.my](https://api.data.gov.my/gtfs-realtime/vehicle-position/prasarana?category=rapid-bus-mrtfeeder).

## Run with Expo Go

Use Node.js 22 or newer, then from this folder:

```sh
npm install
npx expo start
```

Open the QR code with Expo Go on an Android phone. Expo Go includes the native
map module and does not need a Google Maps key.

## Build a standalone Android app

Create a Google Cloud API key, enable **Maps SDK for Android**, and restrict
the key to the app's Android package (`my.datagov.t561bustracker`) and signing
certificate SHA-1. Copy `.env.example` to `.env` and set
`GOOGLE_MAPS_API_KEY` to that key before making a development or release build.
The key is injected into the native map configuration at build time; do not
commit `.env`.

With Android Studio and an emulator or device configured, run:

```sh
npx expo run:android
```

To create an installable Android development build with EAS, add
`GOOGLE_MAPS_API_KEY` to the EAS project's development environment, then run:

```sh
npx eas-cli build --platform android --profile development
npx expo start --dev-client
```

## Feed behavior

The app decodes the binary GTFS Realtime response, filters vehicles whose live
`route_id` is `T561`, and places every valid GPS position on the map. It fetches
once on launch and then every 30 seconds while the app is foregrounded; polling
pauses in the background. The status panel shows the last successful check and
surfaces network or feed errors without hiding the last known bus positions.

On launch, the app downloads the Prasarana MRT-feeder static GTFS ZIP once,
extracts the T561 route's stops, and shows each stop as a tappable map pin with
its name and stop ID. Stops are not polled with the live vehicle positions.

## Checkpoint alert

Enable **Checkpoint alert** below the stop count and allow Android notifications
when prompted. While the app remains open, it checks the 30-second live feed for
a T561 bus passing within 120 metres of 32 Avenue Bukit Serdang while moving
toward Perumahan BS 9. It sends a local Android notification once per trip.
This is a foreground-only Expo Go feature: polling pauses when the app is in
the background or closed, so it does not provide background tracking.

When a successful feed check contains no T561 vehicles, the map shows a
clearly labeled fallback marker at `3.0414985359397497, 101.7049162076782`.
It is not presented as a live GPS position. Feed errors and T561 entries with
missing GPS coordinates do not trigger this fallback.

Vehicle positions are subject to feed availability and may be absent outside
service hours. Feed source: Prasarana via data.gov.my.
