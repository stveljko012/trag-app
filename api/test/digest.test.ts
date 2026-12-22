import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config.js';
import { summarizeVehicle, type VehicleDigest } from '../src/digest/digest.js';
import { formatDigest, formatTrips } from '../src/digest/format.js';
import { DigestScheduler, dueDay } from '../src/digest/scheduler.js';
import { MAX_MESSAGE_LENGTH, TelegramClient } from '../src/digest/telegram.js';
import { toEvent, toTrip } from '../src/fleet/reports.js';
import type { Event, Geofence } from '../src/traccar/traccar.js';

const DAY = '2026-12-21';

const trip = (start: string, end: string, km: number, driver?: string) =>
  toTrip(
    {
      deviceId: 1,
      startTime: `${DAY}T${start}:00Z`,
      endTime: `${DAY}T${end}:00Z`,
      duration: Date.parse(`${DAY}T${end}:00Z`) - Date.parse(`${DAY}T${start}:00Z`),
      distance: km * 1000,
      maxSpeed: 50,
    },
    driver ? { id: 1, name: driver, phone: null } : null,
  );

const geofences = new Map<number, Geofence>([[9, { id: 9, name: 'Petrović & sin', area: '' }]]);
const event = (type: string, time: string, extra: Partial<Event> = {}) =>
  toEvent(
    { id: 1, deviceId: 1, type, eventTime: `${DAY}T${time}:00Z`, ...extra },
    new Map(),
    geofences,
  );

const idle = (name: string): VehicleDigest => summarizeVehicle(name, [], []);

describe('digest content', () => {
  it('summarizes trips, locations and warnings per vehicle', () => {
    const vehicle = summarizeVehicle(
      'BG 1234-AB',
      [trip('12:00', '12:30', 20, 'Petar'), trip('06:12', '07:12', 40.4, 'Petar')],
      [
        event('geofenceEnter', '12:30', { geofenceId: 9 }),
        event('geofenceEnter', '07:12', { geofenceId: 9 }),
        event('alarm', '02:12', { attributes: { alarm: 'tow' } }),
        event('deviceOverspeed', '06:30'),
        event('deviceOverspeed', '06:40'),
      ],
    );
    const messages = formatDigest({ day: DAY, vehicles: [vehicle, idle('NS 567-CD')] }, 'Vrt');
    expect(messages).toEqual([
      [
        '<b>Vrt</b>',
        'Ponedeljak, 21. decembar 2026.',
        '',
        'Vozila u pokretu: 1 od 2',
        '60 km · 2 vožnje · 1 h 30 min vožnje',
        '',
        '<b>BG 1234-AB</b> (Petar)',
        '60 km · 2 vožnje · 1 h 30 min vožnje',
        '07:12 - 13:30 · maks. 93 km/h',
        'Lokacije: Petrović &amp; sin',
        '⚠️ Moguće šlepanje (03:12), Prekoračenje brzine x2',
        '',
        'Bez vožnje: NS 567-CD',
      ].join('\n'),
    ]);
  });

  it('says so when nothing moved, but still shows alarms', () => {
    const towed = summarizeVehicle(
      'A',
      [],
      [event('alarm', '02:12', { attributes: { alarm: 'tow' } })],
    );
    const [message] = formatDigest({ day: DAY, vehicles: [towed, idle('B')] }, 'Vrt');
    expect(message).toContain('Nijedno vozilo se nije kretalo.');
    expect(message).toContain('<b>A</b>\n⚠️ Moguće šlepanje (03:12)');
  });

  it('splits a long digest between vehicles', () => {
    const vehicles = Array.from({ length: 100 }, (_, i) =>
      summarizeVehicle(`Vozilo ${i}`, [trip('08:00', '09:00', 10)], []),
    );
    const messages = formatDigest({ day: DAY, vehicles }, 'Vrt');
    expect(messages.length).toBeGreaterThan(1);
    for (const m of messages) expect(m.length).toBeLessThanOrEqual(MAX_MESSAGE_LENGTH);
    expect(messages.join('\n').match(/<b>Vozilo \d+<\/b>/g)).toHaveLength(100);
  });

  it('uses Serbian plurals', () => {
    expect([1, 2, 5, 11, 12, 21, 22, 111].map(formatTrips)).toEqual([
      '1 vožnja',
      '2 vožnje',
      '5 vožnji',
      '11 vožnji',
      '12 vožnji',
      '21 vožnja',
      '22 vožnje',
      '111 vožnji',
    ]);
  });
});

describe('digest schedule', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('is due from the send time, Belgrade time, for the previous day', () => {
    expect(dueDay(new Date('2026-12-22T05:59:00Z'), '07:00')).toBeNull();
    expect(dueDay(new Date('2026-12-22T06:00:00Z'), '07:00')).toBe('2026-12-21');
    expect(dueDay(new Date('2026-07-15T05:00:00Z'), '07:00')).toBe('2026-07-14');
  });

  it('delivers once a day and retries a failure after a pause', async () => {
    let now = new Date('2026-12-22T06:00:00Z');
    const deliver = vi.fn(async (_day: string) => true);
    deliver.mockRejectedValueOnce(new Error('down'));
    const scheduler = new DigestScheduler({ sendTime: '07:00', deliver, now: () => now });

    await scheduler.tick();
    now = new Date('2026-12-22T06:01:00Z');
    await scheduler.tick();
    expect(deliver).toHaveBeenCalledTimes(1);

    now = new Date('2026-12-22T06:10:00Z');
    await scheduler.tick();
    now = new Date('2026-12-22T12:00:00Z');
    await scheduler.tick();
    expect(deliver).toHaveBeenCalledTimes(2);

    now = new Date('2026-12-23T06:00:00Z');
    await scheduler.tick();
    expect(deliver.mock.calls.map(([day]) => day)).toEqual([
      '2026-12-21',
      '2026-12-21',
      '2026-12-22',
    ]);
  });
});

describe('TelegramClient', () => {
  it('posts HTML to the chat', async () => {
    const fetchMock = vi.fn(async (..._args: Parameters<typeof fetch>) => Response.json({}));
    await new TelegramClient({ token: 'T', chatId: '-5', fetch: fetchMock }).sendMessage('hi');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.telegram.org/botT/sendMessage');
    expect(JSON.parse(init!.body as string)).toMatchObject({
      chat_id: '-5',
      text: 'hi',
      parse_mode: 'HTML',
    });
  });

  it('reports failures without the token', async () => {
    const client = (impl: typeof fetch) =>
      new TelegramClient({ token: 'SECRET', chatId: '1', fetch: impl });
    await expect(
      client(async () =>
        Response.json({ description: 'chat not found' }, { status: 400 }),
      ).sendMessage('x'),
    ).rejects.toThrow('Telegram returned 400: chat not found');
    const error = await client(async (url) => {
      throw new TypeError(`cannot reach ${String(url)}`);
    })
      .sendMessage('x')
      .catch((e: unknown) => e as Error);
    expect(String(error)).not.toContain('SECRET');
  });
});

describe('digest config', () => {
  const env = { DATABASE_URL: 'x', SESSION_SECRET: 's'.repeat(32) };

  it('defaults to 07:00, also when left empty, and rejects bad times', () => {
    expect(loadConfig(env).TELEGRAM_DIGEST_TIME).toBe('07:00');
    expect(loadConfig({ ...env, TELEGRAM_DIGEST_TIME: '' }).TELEGRAM_DIGEST_TIME).toBe('07:00');
    expect(() => loadConfig({ ...env, TELEGRAM_DIGEST_TIME: '7:00' })).toThrow('must be HH:MM');
  });
});
