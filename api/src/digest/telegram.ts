/** Telegram rejects longer messages. */
export const MAX_MESSAGE_LENGTH = 4096;

export interface TelegramConfig {
  token: string;
  chatId: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** Sends messages to one chat through the Telegram Bot API. */
export class TelegramClient {
  constructor(private readonly config: TelegramConfig) {}

  /** `html` may use Telegram's HTML subset; escape other text with escapeHtml. */
  async sendMessage(html: string): Promise<void> {
    const { token, chatId, timeoutMs = 15_000, fetch: fetchImpl = fetch } = this.config;
    let res: Response;
    try {
      // The URL contains the bot token, so it must never end up in an error or a log.
      res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: html,
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      // No `cause` either: whoever logs the error would print it.
      // eslint-disable-next-line preserve-caught-error
      throw new Error(`Telegram request failed (${(err as Error).name})`);
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { description?: string } | null;
      throw new Error(`Telegram returned ${res.status}: ${body?.description ?? 'no description'}`);
    }
  }
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
