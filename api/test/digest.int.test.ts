import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDatabase, type Database } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';
import { digestSends } from '../src/db/schema.js';
import { sendOnce } from '../src/digest/scheduler.js';

// Runs only against a disposable database (see auth.int.test.ts).
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('digest sends (integration)', () => {
  let database: Database;

  beforeAll(async () => {
    database = createDatabase(url!);
    await migrate(database);
    await database.db.delete(digestSends);
  });
  afterAll(() => database.pool.end());

  it('sends a day once, also with concurrent instances', async () => {
    const send = vi.fn(async () => {});
    const results = await Promise.all([
      sendOnce(database.db, '2026-12-20', send),
      sendOnce(database.db, '2026-12-20', send),
    ]);
    expect(results.sort()).toEqual([false, true]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('leaves a failed day unsent', async () => {
    const fail = async () => {
      throw new Error('down');
    };
    await expect(sendOnce(database.db, '2026-12-21', fail)).rejects.toThrow('down');
    expect(await sendOnce(database.db, '2026-12-21', async () => {})).toBe(true);
  });
});
