# pip install gtfs-realtime-bindings pandas requests
import io, math, zipfile, requests, pandas as pd
from google.transit import gtfs_realtime_pb2

BASE = "https://api.data.gov.my"
CAT = {"category": "rapid-bus-mrtfeeder"}

r = requests.get(f"{BASE}/gtfs-static/prasarana", params=CAT, timeout=30)
r.raise_for_status()
routes = pd.read_csv(zipfile.ZipFile(io.BytesIO(r.content)).open("routes.txt"), dtype=str)
route_names = [c for c in ("route_short_name", "route_long_name") if c in routes.columns]
hit = routes[
    routes[route_names]
    .fillna("")
    .apply(lambda c: c.str.strip().str.casefold().eq("t561"))
    .any(axis=1)
]
print(hit)
ids = {
    name.strip()
    for column in route_names
    for name in hit[column].dropna()
    if name.strip()
}

def value(message, field):
    return getattr(message, field) if message.HasField(field) else None

r = requests.get(f"{BASE}/gtfs-realtime/vehicle-position/prasarana", params=CAT, timeout=30)
r.raise_for_status()
feed = gtfs_realtime_pb2.FeedMessage()
feed.ParseFromString(r.content)
print("All feeder buses live:", len(feed.entity))
matches = 0
for e in feed.entity:
    if not e.HasField("vehicle"):
        continue
    v = e.vehicle
    if not v.HasField("trip") or v.trip.route_id not in ids:
        continue

    matches += 1
    position = v.position if v.HasField("position") else None
    latitude = value(position, "latitude") if position else None
    longitude = value(position, "longitude") if position else None
    coordinates_valid = (
        latitude is not None
        and longitude is not None
        and math.isfinite(latitude)
        and math.isfinite(longitude)
    )
    print({
        "vehicle_id": value(v.vehicle, "id") if v.HasField("vehicle") else None,
        "trip_id": value(v.trip, "trip_id"),
        "live_route_id": v.trip.route_id,
        "latitude": latitude if coordinates_valid else None,
        "longitude": longitude if coordinates_valid else None,
        "bearing": value(position, "bearing") if position else None,
        "speed": value(position, "speed") if position else None,
        "stop_id": value(v, "stop_id"),
        "current_stop_sequence": value(v, "current_stop_sequence"),
        "current_status": value(v, "current_status"),
        "timestamp": value(v, "timestamp"),
    })

if not matches:
    print("No live vehicles currently report a route matching:", sorted(ids))