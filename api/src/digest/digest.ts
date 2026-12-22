import type { Db } from '../db/client.js';
import { assignmentsBetween, driverAt } from '../drivers/drivers.js';
import { type EventDto, iso, toEvent, toTrip, type TripDto } from '../fleet/reports.js';
import { belgradeDayRange } from '../time/belgrade.js';
import type { TraccarClient } from '../traccar/traccar.js';

/** An alarm or overspeed event. */
export interface DigestWarning {
  /** Alarm subtype, or "overspeed" for overspeed events. */
  kind: string;
  time: string;
}

export interface VehicleDigest {
  name: string;
  /** Drivers assigned when the trips started, in order of first trip. */
  drivers: string[];
  trips: number;
  distanceKm: number;
  drivingS: number;
  maxSpeedKmh: number;
  firstStart: string | null;
  lastEnd: string | null;
  /** Locations entered, in order, without repeats. */
  locations: string[];
  warnings: DigestWarning[];
}

export interface FleetDigest {
  day: string;
  vehicles: VehicleDigest[];
}

const EVENT_TYPES = ['geofenceEnter', 'alarm', 'deviceOverspeed'];

/** What every vehicle did on a Belgrade calendar day. */
export async function loadDigest(
  traccar: TraccarClient,
  db: Db,
  day: string,
): Promise<FleetDigest> {
  const { from, to } = belgradeDayRange(day);
  const [allDevices, geofences] = await Promise.all([traccar.getDevices(), traccar.getGeofences()]);
  const devices = allDevices
    .filter((d) => !d.disabled)
    .sort((a, b) => a.name.localeCompare(b.name, 'sr'));
  const ids = devices.map((d) => d.id);
  const [trips, events, periods] = await Promise.all([
    traccar.getTrips(ids, from, to),
    traccar.getEvents(ids, from, to, EVENT_TYPES),
    assignmentsBetween(db, ids, from, to),
  ]);

  const names = new Map(devices.map((d) => [d.id, d.name]));
  const geofencesById = new Map(geofences.map((g) => [g.id, g]));
  const tripDtos = trips.map((t) =>
    toTrip(t, driverAt(periods, t.deviceId, new Date(t.startTime))),
  );
  const eventDtos = events.map((e) => toEvent(e, names, geofencesById));
  return {
    day,
    vehicles: devices.map((d) =>
      summarizeVehicle(
        d.name,
        tripDtos.filter((t) => t.vehicleId === d.id),
        eventDtos.filter((e) => e.vehicleId === d.id),
      ),
    ),
  };
}

export function summarizeVehicle(
  name: string,
  unsortedTrips: TripDto[],
  unsortedEvents: EventDto[],
): VehicleDigest {
  const trips = [...unsortedTrips].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const events = [...unsortedEvents].sort((a, b) => a.time.localeCompare(b.time));
  return {
    name,
    drivers: unique(trips.map((t) => t.driver?.name)),
    trips: trips.length,
    distanceKm: trips.reduce((sum, t) => sum + t.distanceKm, 0),
    drivingS: trips.reduce((sum, t) => sum + t.durationS, 0),
    maxSpeedKmh: Math.max(0, ...trips.map((t) => t.maxSpeedKmh)),
    firstStart: trips[0]?.startTime ?? null,
    lastEnd: trips.at(-1)?.endTime ?? null,
    locations: unique(events.map((e) => (e.type === 'geofenceEnter' ? e.geofenceName : null))),
    warnings: events
      .filter((e) => e.type === 'alarm' || e.type === 'deviceOverspeed')
      .map((e) => ({
        kind: e.type === 'deviceOverspeed' ? 'overspeed' : (e.alarm ?? 'alarm'),
        time: iso(e.time),
      })),
  };
}

function unique(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => !!v))];
}
