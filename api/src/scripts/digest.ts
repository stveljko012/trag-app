// Prints the daily digest; with --send also posts it to Telegram (not recorded as sent, so the
// scheduled one still goes out). Usage: npm run -w @trag/api digest -- [YYYY-MM-DD] [--send]
import { loadConfig } from '../config.js';
import { createDatabase } from '../db/client.js';
import { loadDigest } from '../digest/digest.js';
import { formatDigest } from '../digest/format.js';
import { TelegramClient } from '../digest/telegram.js';
import { addDays, belgradeDay, isValidDay } from '../time/belgrade.js';
import { TraccarClient } from '../traccar/traccar.js';

const args = process.argv.slice(2);
const send = args.includes('--send');
const day = args.find((a) => a !== '--send') ?? addDays(belgradeDay(), -1);
if (!isValidDay(day)) {
  console.error(`Invalid day: ${day} (expected YYYY-MM-DD)`);
  process.exit(1);
}

const config = loadConfig();
if (send && !(config.TELEGRAM_TOKEN && config.TELEGRAM_CHAT_ID)) {
  console.error('TELEGRAM_TOKEN and TELEGRAM_CHAT_ID must be set to send');
  process.exit(1);
}
const traccar = new TraccarClient({
  url: config.TRACCAR_URL,
  token: config.TRACCAR_TOKEN,
  user: config.TRACCAR_USER,
  pass: config.TRACCAR_PASS,
});

const database = createDatabase(config.DATABASE_URL);
try {
  const digest = await loadDigest(traccar, database.db, day);
  const messages = formatDigest(digest, config.CLIENT_NAME ?? config.APP_NAME);
  console.log(messages.join('\n\n--- next message ---\n\n'));
  if (send) {
    const telegram = new TelegramClient({
      token: config.TELEGRAM_TOKEN!,
      chatId: config.TELEGRAM_CHAT_ID!,
    });
    for (const message of messages) await telegram.sendMessage(message);
    console.log('\nSent.');
  }
} finally {
  await database.pool.end();
}
