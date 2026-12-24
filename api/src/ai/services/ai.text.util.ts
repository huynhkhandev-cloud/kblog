/** Model output is untrusted too: trimmed, de-quoted, and cut to the length the site allows. */
export function clean_text(raw: string, max: number): string {
  const text = raw.trim().replace(/^["“”'`]+|["“”'`]+$/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export interface DraftPost {
  readonly title: string;
  readonly markdown: string;
}

/** Accepts bare JSON or JSON inside a code fence. Returns null when it has no usable title and body. */
export function parse_draft(raw: string): DraftPost | null {
  const body = /\{[\s\S]*\}/.exec(raw)?.[0];
  if (!body) return null;
  try {
    const data = JSON.parse(body) as { title?: unknown; markdown?: unknown };
    const title = typeof data.title === 'string' ? clean_text(data.title, 90).replace(/\s+/g, ' ') : '';
    const markdown = typeof data.markdown === 'string' ? clean_text(data.markdown, 6000) : '';
    return title && markdown ? { title, markdown } : null;
  } catch {
    return null;
  }
}
