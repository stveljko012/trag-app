import type { Db } from '../db/client.js';
import { digestSends } from '../db/schema.js';
import { addDays, belgradeDay, belgradeTime } from '../time/belgrade.js';

const CHECK_INTERVAL_MS = 60_000;
const RETRY_DELAY_MS = 10 * 60_000;

/** The day whose digest is due at `now`: yesterday, once the send time has passed. */
export function dueDay(now: Date, sendTime: string): string | null {
  return belgradeTime(now) >= sendTime ? addDays(belgradeDay(now), -1) : null;
}

/**
 * Runs `send` unless `day` was already sent; returns whether it ran. The row is committed only if
 * `send` succeeds, and a second instance waits on it, so a day is not sent twice.
 */
export async function sendOnce(db: Db, day: string, send: () => Promise<void>): Promise<boolean> {
  return db.transaction(async (tx) => {
    const claimed = await tx
      .insert(digestSends)
      .values({ day })
      .onConflictDoNothing()
      .returning({ day: digestSends.day });
    if (claimed.length === 0) return false;
    await send();
    return true;
  });
}

export interface DigestSchedulerOptions {
  /** HH:MM, Belgrade time. */
  sendTime: string;
  /** Sends the day's digest if it was not sent yet; returns whether it did. */
  deliver: (day: string) => Promise<boolean>;
  now?: () => Date;
}

/**
 * Checks every minute instead of sleeping until the send time, so DST changes and restarts need no
 * special handling: a digest missed while the app was down goes out when it is back that day.
 */
export class DigestScheduler {
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;
  private doneDay: string | undefined;
  private retryAt = 0;

  constructor(private readonly options: DigestSchedulerOptions) {}

  start(): void {
    this.timer = setInterval(() => void this.tick(), CHECK_INTERVAL_MS);
    void this.tick();
  }

  /** Stops checking and waits for a send in progress. */
  async stop(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  tick(): Promise<void> {
    this.running ??= this.check().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async check(): Promise<void> {
    const now = this.options.now?.() ?? new Date();
    const day = dueDay(now, this.options.sendTime);
    if (!day || day === this.doneDay || now.getTime() < this.retryAt) return;
    try {
      if (await this.options.deliver(day)) console.log(`Sent daily digest for ${day}`);
      this.doneDay = day;
    } catch (err) {
      this.retryAt = now.getTime() + RETRY_DELAY_MS;
      console.error(`Daily digest for ${day} failed, will retry: ${(err as Error).message}`);
    }
  }
}
