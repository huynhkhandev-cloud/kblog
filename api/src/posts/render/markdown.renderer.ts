import MarkdownIt from 'markdown-it';
import sanitize_html from 'sanitize-html';
import { RENDERER_VERSION } from '../domain/post.domain.js';

const MAX_PLAIN_TEXT = 100_000;
const EXCERPT_LENGTH = 240;

const parser = new MarkdownIt({ html: false, linkify: true, breaks: false });

const SANITIZE: sanitize_html.IOptions = {
  allowedTags: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'blockquote', 'ul', 'ol', 'li', 'pre', 'code', 'em', 'strong', 'del', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
  allowedAttributes: { a: ['href', 'title', 'rel'], img: ['src', 'alt', 'title'], code: ['class'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['https'] },
  allowedClasses: { code: [/^language-[a-z0-9_+-]+$/] },
  transformTags: { a: sanitize_html.simpleTransform('a', { rel: 'nofollow noopener noreferrer ugc' }) },
  disallowedTagsMode: 'discard',
};

export interface Rendered {
  readonly html: string;
  readonly plain_text: string;
  readonly excerpt: string;
  readonly renderer_version: number;
}

/** Markdown in, sanitized HTML plus text derivatives out. Raw HTML in the source is escaped, not trusted. */
export function render_markdown(markdown: string): Rendered {
  const html = sanitize_html(parser.render(markdown), SANITIZE);
  const text = sanitize_html(html, { allowedTags: [], allowedAttributes: {} });
  const plain_text = decode_entities(text).replace(/\s+/g, ' ').trim().slice(0, MAX_PLAIN_TEXT);
  return { html, plain_text, excerpt: plain_text.slice(0, EXCERPT_LENGTH), renderer_version: RENDERER_VERSION };
}

function decode_entities(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|#39);/g, (_m, name: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name] ?? '');
}
