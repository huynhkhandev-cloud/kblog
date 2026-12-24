/** Settings for the site's AI writer. Everything is off unless AI_ENABLED=true. */
export interface AiConfig {
  readonly enabled: boolean;
  readonly base_url: string;
  readonly api_key: string;
  readonly model: string;
  readonly bot_email: string;
  readonly bot_name: string;
  readonly feeds: readonly string[];
  readonly languages: readonly string[];
  readonly posts_per_day: number;
  readonly post_gap_minutes: number;
  readonly comments_per_day: number;
  readonly replies_per_day: number;
  readonly tick_seconds: number;
  /** Where violation alerts are mailed; the scan is off without it. */
  readonly alert_to?: string;
  readonly scan_seconds: number;
  readonly console_url: string;
}

const DEFAULT_FEEDS = [
  'https://hnrss.org/frontpage',
  'https://feeds.bbci.co.uk/news/technology/rss.xml',
  'https://www.reddit.com/r/technology/top/.rss?t=day',
];

type Env = Readonly<Record<string, string | undefined>>;

function whole_number(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be a whole number from ${min} to ${max}`);
  return value;
}

/** Error messages name variables only, never their values. */
export function load_ai_config(env: Env = process.env): AiConfig {
  const enabled = env.AI_ENABLED === 'true';
  const base_url = (env.AI_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const api_key = (env.AI_API_KEY ?? '').trim();
  const model = (env.AI_MODEL ?? '').trim();
  if (enabled) {
    if (!/^https?:\/\//.test(base_url)) throw new Error('AI_BASE_URL must be an http or https URL');
    if (!api_key) throw new Error('AI_API_KEY is required');
    if (!model) throw new Error('AI_MODEL is required');
  }
  const feeds = (env.AI_FEEDS ?? '').split(',').map((feed) => feed.trim()).filter(Boolean);
  const languages = (env.AI_LANGUAGES ?? '').split(',').map((language) => language.trim()).filter(Boolean);
  const alert_to = (env.AI_ALERT_TO ?? '').trim();
  if (alert_to && !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(alert_to)) throw new Error('AI_ALERT_TO must be one mail address');
  return {
    ...(alert_to && { alert_to }),
    scan_seconds: whole_number(env, 'AI_SCAN_SECONDS', 300, 30, 3600),
    console_url: (env.AI_ALERT_CONSOLE_URL ?? '').trim().replace(/\/+$/, '') || 'http://localhost:5174',
    enabled, base_url, api_key, model,
    bot_email: (env.AI_BOT_EMAIL ?? 'kbog-ai@bot.invalid').trim().toLowerCase(),
    bot_name: (env.AI_BOT_NAME ?? 'kbog AI').trim().slice(0, 80),
    feeds: feeds.length > 0 ? feeds : DEFAULT_FEEDS,
    languages: languages.length > 0 ? languages : ['Vietnamese'],
    posts_per_day: whole_number(env, 'AI_POSTS_PER_DAY', 3, 0, 24),
    post_gap_minutes: whole_number(env, 'AI_POST_GAP_MINUTES', 180, 1, 1440),
    comments_per_day: whole_number(env, 'AI_COMMENTS_PER_DAY', 12, 0, 200),
    replies_per_day: whole_number(env, 'AI_REPLIES_PER_DAY', 30, 0, 500),
    tick_seconds: whole_number(env, 'AI_TICK_SECONDS', 300, 30, 3600),
  };
}
