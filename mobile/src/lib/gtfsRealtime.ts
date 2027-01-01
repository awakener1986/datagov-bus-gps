import GtfsRealtimeBindings from 'gtfs-realtime-bindings';
import type { transit_realtime as TransitRealtime } from 'gtfs-realtime-bindings';
import { strFromU8, unzipSync } from 'fflate';

const { transit_realtime } = GtfsRealtimeBindings;

export const POLL_INTERVAL_MS = 30_000;

const FEED_URL =
  'https://api.data.gov.my/gtfs-realtime/vehicle-position/prasarana?category=rapid-bus-mrtfeeder';
const STATIC_FEED_URL =
  'https://api.data.gov.my/gtfs-static/prasarana?category=rapid-bus-mrtfeeder';
const ROUTE_ID = 'T561';

export interface T561Stop {
  stopId: string;
  name: string;
  latitude: number;
  longitude: number;
}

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

function* parseCsvRows(content: string): Generator<string[]> {
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];

    if (quoted) {
      if (character === '"' && content[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      row.push(field);
      yield row;
      row = [];
      field = '';
      if (character === '\r' && content[index + 1] === '\n') {
        index += 1;
      }
    } else {
      field += character;
    }
  }

  if (quoted) {
    throw new Error('The GTFS CSV contains an unterminated quoted field.');
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    yield row;
  }
}

function* parseCsvRecords(content: string): Generator<Record<string, string>> {
  const rows = parseCsvRows(content);
  const firstRow = rows.next();
  if (firstRow.done) {
    throw new Error('The GTFS CSV is empty.');
  }

  const headers = firstRow.value.map((header, index) =>
    index === 0 ? header.replace(/^\uFEFF/, '') : header,
  );

  for (const values of rows) {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = values[index] ?? '';
    });
    yield record;
  }
}

function requiredFile(files: Record<string, Uint8Array>, name: string): string {
  const file = files[`${name}.txt`];
  if (!file) {
    throw new Error(`The static GTFS feed is missing ${name}.txt.`);
  }
  return strFromU8(file);
}

export async function fetchT561Stops(signal?: AbortSignal): Promise<T561Stop[]> {
  const response = await fetch(STATIC_FEED_URL, { signal });
  if (!response.ok) {
    throw new Error(`Static GTFS request failed (${response.status}).`);
  }

  const archive = new Uint8Array(await response.arrayBuffer());
  if (archive.length === 0) {
    throw new Error('The static GTFS feed returned an empty response.');
  }

  const files = unzipSync(archive);
  const routeIds = new Set<string>();
  for (const route of parseCsvRecords(requiredFile(files, 'routes'))) {
    const routeNames = [route.route_short_name, route.route_long_name];
    if (routeNames.some((name) => name?.trim().toUpperCase() === ROUTE_ID)) {
      routeIds.add(route.route_id);
    }
  }
  if (routeIds.size === 0) {
    throw new Error(`Route ${ROUTE_ID} was not found in the static GTFS feed.`);
  }

  const tripIds = new Set<string>();
  for (const trip of parseCsvRecords(requiredFile(files, 'trips'))) {
    if (routeIds.has(trip.route_id)) {
      tripIds.add(trip.trip_id);
    }
  }

  const stopIds = new Set<string>();
  for (const stopTime of parseCsvRecords(requiredFile(files, 'stop_times'))) {
    if (tripIds.has(stopTime.trip_id)) {
      stopIds.add(stopTime.stop_id);
    }
  }

  const stops: T561Stop[] = [];
  for (const stop of parseCsvRecords(requiredFile(files, 'stops'))) {
    if (!stopIds.has(stop.stop_id)) {
      continue;
    }

    const latitude = Number(stop.stop_lat);
    const longitude = Number(stop.stop_lon);
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      continue;
    }

    stops.push({
      stopId: stop.stop_id,
      name: stop.stop_name || stop.stop_id,
      latitude,
      longitude,
    });
  }

  if (stops.length === 0) {
    throw new Error(`No valid stops for route ${ROUTE_ID} were found in the static GTFS feed.`);
  }

  return stops;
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
