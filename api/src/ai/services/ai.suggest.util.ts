import type { SuggestCandidate } from './ai.persona.js';
import { clean_text } from './ai.text.util.js';

export interface Suggestions {
  readonly intro: string;
  readonly queries: readonly string[];
  readonly picks: readonly { readonly slug: string; readonly title: string; readonly reason: string }[];
}

const MAX_PICKS = 3;
const MAX_QUERIES = 5;

/**
 * Model output is untrusted: a pick must point at a post that was offered (by number, so no address is taken
 * from the model), and a search term is kept only when it really occurs in one of those posts.
 */
export function parse_suggestions(raw: string, candidates: readonly SuggestCandidate[]): Suggestions {
  const data = JSON.parse(/\{[\s\S]*\}/.exec(raw)?.[0] ?? '') as { intro?: unknown; queries?: unknown; picks?: unknown };
  const haystack = candidates.map((post) => `${post.title} ${post.excerpt}`.toLowerCase());
  const queries = (Array.isArray(data.queries) ? data.queries : [])
    .filter((term): term is string => typeof term === 'string')
    .map((term) => clean_text(term, 30))
    .filter((term) => term && haystack.some((text) => text.includes(term.toLowerCase())));
  const picks = new Map<string, Suggestions['picks'][number]>();
  for (const pick of Array.isArray(data.picks) ? (data.picks as { n?: unknown; reason?: unknown }[]) : []) {
    const post = typeof pick?.n === 'number' ? candidates[pick.n - 1] : undefined;
    if (post && typeof pick.reason === 'string') picks.set(post.slug, { slug: post.slug, title: post.title, reason: clean_text(pick.reason, 160) });
  }
  return {
    intro: typeof data.intro === 'string' ? clean_text(data.intro, 200) : '',
    queries: [...new Set(queries)].slice(0, MAX_QUERIES),
    picks: [...picks.values()].slice(0, MAX_PICKS),
  };
}
