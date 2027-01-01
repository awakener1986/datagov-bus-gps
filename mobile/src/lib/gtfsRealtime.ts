import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import type { transit_realtime as TransitRealtime } from 'gtfs-realtime-bindings';

const { transit_realtime } = GtfsRealtimeBindings;

export const POLL_INTERVAL_MS = 30_000;

const FEED_URL =
  'https://api.data.gov.my/gtfs-realtime/vehicle-position/prasarana?category=rapid-bus-mrtfeeder';
const ROUTE_ID = 'T561';

export interface T561Bus {
  vehicleId: string;
  tripId: string | null;
  latitude: number;
  longitude: number;
  bearing: number | null;
  speedMetersPerSecond: number | null;
}

export interface T561Snapshot {
  buses: T561Bus[];
  matchedVehicles: number;
  fetchedAt: Date;
}

function optionalNumber(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export async function fetchT561Snapshot(signal?: AbortSignal): Promise<T561Snapshot> {
  const response = await fetch(FEED_URL, {
    signal,
  });

  if (!response.ok) {
    throw new Error(`Live feed request failed (${response.status}).`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0) {
    throw new Error('The live feed returned an empty response.');
  }

  let feed: TransitRealtime.FeedMessage;
  try {
    feed = transit_realtime.FeedMessage.decode(bytes);
  } catch {
    throw new Error('The live feed response could not be decoded.');
  }

  const buses: T561Bus[] = [];
  let matchedVehicles = 0;

  for (const entity of feed.entity) {
    const vehicle = entity.vehicle;
    if (vehicle?.trip?.routeId !== ROUTE_ID) {
      continue;
    }

    matchedVehicles += 1;
    const position = vehicle.position;
    const latitude = optionalNumber(position?.latitude);
    const longitude = optionalNumber(position?.longitude);
    if (
      latitude === null ||
      longitude === null ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      continue;
    }

    buses.push({
      vehicleId:
        vehicle.vehicle?.id ||
        entity.id ||
        vehicle.trip.tripId ||
        `${ROUTE_ID}-${buses.length + 1}`,
      tripId: vehicle.trip.tripId ?? null,
      latitude,
      longitude,
      bearing: optionalNumber(position?.bearing),
      speedMetersPerSecond: optionalNumber(position?.speed),
    });
  }

  return {
    buses,
    matchedVehicles,
    fetchedAt: new Date(),
  };
}
