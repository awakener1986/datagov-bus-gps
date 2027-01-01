import type { T561Bus, T561Stop } from './gtfsRealtime';

const CHECKPOINT_NAME = '32 AVENUE BUKIT SERDANG';
const NEXT_STOP_NAME = 'PERUMAHAN BS 9';
const CHECKPOINT_RADIUS_METERS = 120;
const MIN_MOVEMENT_METERS = 10;
const MIN_DIRECTION_ALIGNMENT = 0.5;
const MAX_SAMPLE_GAP_MS = 60_000;

export interface ObservedBusPosition {
  bus: T561Bus;
  observedAt: number;
}

interface LocalPoint {
  x: number;
  y: number;
}

function toLocalPoint(latitude: number, longitude: number, origin: T561Stop): LocalPoint {
  const latitudeScale = 111_320;
  const longitudeScale = latitudeScale * Math.cos((origin.latitude * Math.PI) / 180);
  return {
    x: (longitude - origin.longitude) * longitudeScale,
    y: (latitude - origin.latitude) * latitudeScale,
  };
}

function distanceToSegment(point: LocalPoint, start: LocalPoint, end: LocalPoint): number {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (lengthSquared === 0) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }

  const projection = Math.max(
    0,
    Math.min(1, ((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) / lengthSquared),
  );
  return Math.hypot(point.x - (start.x + projection * deltaX), point.y - (start.y + projection * deltaY));
}

export function findCheckpointPassages(
  buses: T561Bus[],
  previousPositions: ReadonlyMap<string, ObservedBusPosition>,
  stops: T561Stop[],
  observedAt: number,
): T561Bus[] {
  const checkpoint = stops.find((stop) => stop.name.trim().toUpperCase() === CHECKPOINT_NAME);
  const nextStop = stops.find((stop) => stop.name.trim().toUpperCase() === NEXT_STOP_NAME);
  if (!checkpoint || !nextStop) {
    return [];
  }

  const destination = toLocalPoint(nextStop.latitude, nextStop.longitude, checkpoint);
  const destinationLength = Math.hypot(destination.x, destination.y);
  if (destinationLength === 0) {
    return [];
  }

  const destinationDirection = {
    x: destination.x / destinationLength,
    y: destination.y / destinationLength,
  };

  return buses.filter((bus) => {
    const previous = previousPositions.get(bus.vehicleId);
    if (
      !previous ||
      previous.bus.tripId !== bus.tripId ||
      observedAt - previous.observedAt <= 0 ||
      observedAt - previous.observedAt > MAX_SAMPLE_GAP_MS
    ) {
      return false;
    }

    const start = toLocalPoint(previous.bus.latitude, previous.bus.longitude, checkpoint);
    const end = toLocalPoint(bus.latitude, bus.longitude, checkpoint);
    const movement = { x: end.x - start.x, y: end.y - start.y };
    const movementLength = Math.hypot(movement.x, movement.y);
    if (movementLength < MIN_MOVEMENT_METERS) {
      return false;
    }

    const directionAlignment =
      (movement.x * destinationDirection.x + movement.y * destinationDirection.y) / movementLength;
    if (directionAlignment < MIN_DIRECTION_ALIGNMENT || distanceToSegment({ x: 0, y: 0 }, start, end) > CHECKPOINT_RADIUS_METERS) {
      return false;
    }

    const currentPositionAlongRoute = end.x * destinationDirection.x + end.y * destinationDirection.y;
    return currentPositionAlongRoute >= -25;
  });
}
