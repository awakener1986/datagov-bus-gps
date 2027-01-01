# datagov-bus-gps

This project gets live bus data from Malaysia's open data portal,
[data.gov.my](https://data.gov.my), and uses it to track the Rapid KL **T561**
MRT feeder bus.

It has two parts that read the same public feeds:

| Part | What it does |
| --- | --- |
| [Python script](gtfs-bus-route.py) | Checks the feeds from the command line and prints the raw T561 data |
| [Mobile app](mobile/README.md) | Shows live T561 buses and stops on a map on Android |

## Data source

Both parts use the Prasarana `rapid-bus-mrtfeeder` feeds, which follow the
[GTFS](https://gtfs.org) public transport standard. No data.gov.my API key is
needed.

| Feed | Contains | URL |
| --- | --- | --- |
| GTFS Static | Routes, trips and stops | `https://api.data.gov.my/gtfs-static/prasarana?category=rapid-bus-mrtfeeder` |
| GTFS Realtime | Live vehicle positions | `https://api.data.gov.my/gtfs-realtime/vehicle-position/prasarana?category=rapid-bus-mrtfeeder` |

Live positions depend on the feed, so there may be no T561 buses outside service
hours.

## Python script

[`gtfs-bus-route.py`](gtfs-bus-route.py) is a quick way to see what the feeds
are reporting. It:

1. Downloads the static feed and finds the T561 route.
2. Downloads the live feed and counts all the feeder buses in it.
3. Prints the details of each T561 bus, such as its position, speed and
   heading, or a message if there are none.

```sh
pip install gtfs-realtime-bindings pandas requests
python gtfs-bus-route.py
```

## Mobile app

The [`mobile`](mobile/) folder contains **T561 Bus Tracker**, an Android-first
app built with Expo and React Native. It reads the feeds directly, without a
separate server, and:

- shows live T561 buses and stops on Google Maps, refreshing every 30 seconds
- can notify you when a bus passes a set checkpoint while the app is open
- has dark and light modes

For setup, builds and troubleshooting, see the
**[mobile app README](mobile/README.md)**.
