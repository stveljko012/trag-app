import { belgradeTime } from '../time/belgrade.js';
import type { DigestWarning, FleetDigest, VehicleDigest } from './digest.js';
import { escapeHtml, MAX_MESSAGE_LENGTH } from './telegram.js';

const LOCALE = 'sr-Latn-RS';
const MAX_LOCATIONS = 10;

// Same wording as web/src/lib/events.ts.
const WARNING_LABEL: Record<string, string> = {
  alarm: 'Alarm',
  tow: 'Moguće šlepanje',
  powerCut: 'Prekid napajanja',
  powerOff: 'Uređaj isključen',
  lowBattery: 'Slaba baterija',
  lowPower: 'Slab napon',
  sos: 'SOS',
  overspeed: 'Prekoračenje brzine',
  jamming: 'Ometanje signala',
  accident: 'Nezgoda',
  hardBraking: 'Naglo kočenje',
  hardAcceleration: 'Naglo ubrzanje',
  hardCornering: 'Oštro skretanje',
  vibration: 'Vibracija',
  movement: 'Pomeranje',
  tampering: 'Neovlašćeno otvaranje',
  idle: 'Rad u mestu',
};

const longDay = new Intl.DateTimeFormat(LOCALE, {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** The digest as one or more Telegram HTML messages, split between vehicles when too long. */
export function formatDigest(digest: FleetDigest, title: string): string[] {
  const { vehicles } = digest;
  const driven = vehicles.filter((v) => v.trips > 0);
  const day = longDay.format(new Date(`${digest.day}T00:00:00Z`));
  const header = [
    `<b>${escapeHtml(title)}</b>`,
    day.charAt(0).toUpperCase() + day.slice(1),
    '',
    driven.length > 0
      ? `Vozila u pokretu: ${driven.length} od ${vehicles.length}\n${totals(driven)}`
      : 'Nijedno vozilo se nije kretalo.',
  ].join('\n');

  const blocks = [
    header,
    ...vehicles.filter((v) => v.trips > 0 || v.warnings.length > 0).map(vehicleBlock),
  ];
  const idle = vehicles.filter((v) => v.trips === 0).map((v) => escapeHtml(v.name));
  if (driven.length > 0 && idle.length > 0) blocks.push(`Bez vožnje: ${idle.join(', ')}`);
  return pack(blocks);
}

function totals(vehicles: Pick<VehicleDigest, 'distanceKm' | 'trips' | 'drivingS'>[]): string {
  const sum = (pick: (v: (typeof vehicles)[number]) => number) =>
    vehicles.reduce((total, v) => total + pick(v), 0);
  return [
    formatKm(sum((v) => v.distanceKm)),
    formatTrips(sum((v) => v.trips)),
    `${formatDuration(sum((v) => v.drivingS))} vožnje`,
  ].join(' · ');
}

function vehicleBlock(v: VehicleDigest): string {
  const drivers = v.drivers.length > 0 ? ` (${escapeHtml(v.drivers.join(', '))})` : '';
  const lines = [`<b>${escapeHtml(v.name)}</b>${drivers}`];
  if (v.firstStart && v.lastEnd) {
    const hours = `${belgradeTime(new Date(v.firstStart))} - ${belgradeTime(new Date(v.lastEnd))}`;
    lines.push(totals([v]), `${hours} · maks. ${Math.round(v.maxSpeedKmh)} km/h`);
  }
  if (v.locations.length > 0) {
    const more = v.locations.length - MAX_LOCATIONS;
    const shown = v.locations.slice(0, MAX_LOCATIONS).map(escapeHtml).join(', ');
    lines.push(`Lokacije: ${shown}${more > 0 ? ` i još ${more}` : ''}`);
  }
  if (v.warnings.length > 0) lines.push(`⚠️ ${formatWarnings(v.warnings)}`);
  return lines.join('\n');
}

/** "Moguće šlepanje (03:12), Prekoračenje brzine x4" */
function formatWarnings(warnings: DigestWarning[]): string {
  const byKind = new Map<string, DigestWarning[]>();
  for (const w of warnings) byKind.set(w.kind, [...(byKind.get(w.kind) ?? []), w]);
  return [...byKind]
    .map(([kind, list]) => {
      const label = escapeHtml(WARNING_LABEL[kind] ?? kind);
      return list.length === 1
        ? `${label} (${belgradeTime(new Date(list[0]!.time))})`
        : `${label} x${list.length}`;
    })
    .join(', ');
}

/** 1 vožnja, 2 vožnje, 5 vožnji, 11 vožnji, 21 vožnja. */
export function formatTrips(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 14;
  const last = n % 10;
  if (!teen && last === 1) return `${n} vožnja`;
  if (!teen && last >= 2 && last <= 4) return `${n} vožnje`;
  return `${n} vožnji`;
}

function formatKm(km: number): string {
  return `${km.toLocaleString(LOCALE, { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}

function pack(blocks: string[]): string[] {
  const messages: string[] = [];
  for (const block of blocks) {
    const joined = messages.length > 0 ? `${messages.at(-1)}\n\n${block}` : block;
    if (messages.length > 0 && joined.length <= MAX_MESSAGE_LENGTH) {
      messages[messages.length - 1] = joined;
    } else {
      messages.push(block);
    }
  }
  return messages;
}
