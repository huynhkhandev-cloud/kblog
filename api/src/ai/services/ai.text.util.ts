/** Model output is untrusted too: trimmed, de-quoted, and cut to the length the site allows. */
export function clean_text(raw: string, max: number): string {
  const text = raw.trim().replace(/^["“”'`]+|["“”'`]+$/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

const MAX_AI_TAGS = 4;

export interface DraftPost {
  readonly title: string;
  readonly markdown: string;
  readonly category: string;
  readonly tags: readonly string[];
}

/** Accepts bare JSON or JSON inside a code fence. Returns null when it has no usable title and body. */
export function parse_draft(raw: string): DraftPost | null {
  const body = /\{[\s\S]*\}/.exec(raw)?.[0];
  if (!body) return null;
  try {
    const data = JSON.parse(body) as { title?: unknown; markdown?: unknown; category?: unknown; tags?: unknown };
    const title = typeof data.title === 'string' ? clean_text(data.title, 90).replace(/\s+/g, ' ') : '';
    const markdown = typeof data.markdown === 'string' ? clean_text(data.markdown, 6000) : '';
    const category = typeof data.category === 'string' ? clean_text(data.category, 40).replace(/\s+/g, ' ') : '';
    const tags = Array.isArray(data.tags)
      ? data.tags.filter((tag): tag is string => typeof tag === 'string').map((tag) => clean_text(tag, 30).replace(/\s+/g, ' ').toLowerCase()).filter(Boolean).slice(0, MAX_AI_TAGS)
      : [];
    return title && markdown ? { title, markdown, category, tags: [...new Set(tags)] } : null;
  } catch {
    return null;
  }
}
