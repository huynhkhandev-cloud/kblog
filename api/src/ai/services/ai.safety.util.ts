import { clean_text } from './ai.text.util.js';

export const CATEGORIES = ['spam', 'scam', 'abuse', 'personal_data', 'unsafe', 'illegal'] as const;

export interface Verdict {
  readonly n: number;
  readonly level: 'high' | 'watch';
  readonly category: (typeof CATEGORIES)[number];
  readonly reason: string;
  /** Only asked about comments: whether the post being answered breaks the rules too. */
  readonly post_violates: boolean;
}

/** Model output is untrusted: a finding must point by number at a post that was offered, with a known level and category. */
export function parse_review(raw: string, offered: number): { summary: string; verdicts: Verdict[] } {
  const data = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] ?? '') as { summary?: unknown; findings?: unknown };
  const verdicts = new Map<number, Verdict>();
  for (const item of Array.isArray(data.findings) ? (data.findings as Record<string, unknown>[]) : []) {
    const n = item?.['n'];
    const category = CATEGORIES.find((known) => known === item?.['category']);
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > offered || !category) continue;
    verdicts.set(n, { n, category, level: item['level'] === 'high' ? 'high' : 'watch', reason: typeof item['reason'] === 'string' ? clean_text(item['reason'], 160) : '', post_violates: item['post_violates'] === true });
  }
  return { summary: typeof data.summary === 'string' ? clean_text(data.summary, 260) : '', verdicts: [...verdicts.values()] };
}

export interface Judgement {
  readonly n: number;
  readonly verdict: 'valid' | 'invalid' | 'unsure';
  readonly confidence: 'high' | 'low';
  readonly reason: string;
}

/** Anything unexpected falls to the cautious side: unsure, and not confident. */
export function parse_judgements(raw: string, offered: number): Judgement[] {
  const data = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] ?? '') as { verdicts?: unknown };
  const found = new Map<number, Judgement>();
  for (const item of Array.isArray(data.verdicts) ? (data.verdicts as Record<string, unknown>[]) : []) {
    const n = item?.['n'];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > offered) continue;
    found.set(n, {
      n, verdict: item['verdict'] === 'valid' || item['verdict'] === 'invalid' ? item['verdict'] : 'unsure',
      confidence: item['confidence'] === 'high' ? 'high' : 'low', reason: typeof item['reason'] === 'string' ? clean_text(item['reason'], 180) : '',
    });
  }
  return [...found.values()];
}

export interface AccountJudgement {
  readonly n: number;
  readonly level: 'safe' | 'watch' | 'risk';
  readonly suggest: 'none' | 'watch' | 'suspend';
  readonly reason: string;
}

/** Anything unexpected falls to "watch": never silently safe, never a suspension. */
export function parse_account_judgements(raw: string, offered: number): AccountJudgement[] {
  const data = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] ?? '') as { verdicts?: unknown };
  const found = new Map<number, AccountJudgement>();
  for (const item of Array.isArray(data.verdicts) ? (data.verdicts as Record<string, unknown>[]) : []) {
    const n = item?.['n'];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > offered) continue;
    const level = item['level'] === 'safe' || item['level'] === 'risk' ? item['level'] : 'watch';
    found.set(n, {
      n, level, suggest: item['suggest'] === 'suspend' && level === 'risk' ? 'suspend' : level === 'safe' ? 'none' : 'watch',
      reason: typeof item['reason'] === 'string' ? clean_text(item['reason'], 180) : '',
    });
  }
  return [...found.values()];
}
