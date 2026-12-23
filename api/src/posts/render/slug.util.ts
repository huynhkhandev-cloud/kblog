const MAX_SLUG = 80;

/** Lowercase ASCII, hyphen separated, trimmed to 80 characters, `post` when nothing is left. */
export function base_slug(title: string): string {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_SLUG).replace(/-+$/g, '');
  return slug || 'post';
}

/** Candidate for attempt 0 is the base; later attempts append a growing prefix of the post id. */
export function slug_candidate(base: string, post_id: string, attempt: number): string {
  if (attempt === 0) return base;
  const suffix = post_id.replace(/-/g, '').slice(-Math.min(attempt * 4, 32));
  return `${base.slice(0, 100 - suffix.length - 1).replace(/-+$/g, '')}-${suffix}`;
}
