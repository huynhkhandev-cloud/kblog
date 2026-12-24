import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersService } from '../../identity/users/services/users.service.js';
import { TermsRepository } from '../../taxonomy/repositories/terms.repository.js';
import { MediaService } from '../../media/services/media.service.js';
import type { Term } from '../../taxonomy/domain/term.domain.js';
import type { Copy, Post } from '../domain/post.domain.js';
import { render_markdown } from '../render/markdown.renderer.js';

export interface TermRef { readonly id: string; readonly kind: string; readonly slug: string; readonly name: string; readonly status: string; readonly version: number }
export interface AuthorRef { readonly id: string; readonly handle: string; readonly display_name: string; readonly is_ai?: true }

export const author_ref = (user: { _id: string; handle: string; display_name: string; is_ai?: boolean }): AuthorRef =>
  ({ id: user._id, handle: user.handle, display_name: user.display_name, ...(user.is_ai && { is_ai: true as const }) });

export interface OwnPostView {
  readonly id: string;
  readonly status: string;
  readonly slug?: string;
  readonly working: Copy;
  readonly version: number;
  readonly updated_at: string;
  readonly published_at?: string;
  readonly live_updated_at?: string;
}

export interface OwnSummaryView {
  readonly id: string;
  readonly status: string;
  readonly title: string;
  readonly slug?: string;
  readonly version: number;
  readonly updated_at: string;
  readonly excerpt: string;
  /** A short-lived link to the draft's own cover, published or not. */
  readonly cover_url?: string;
  readonly published_at?: string;
  readonly like_count: number;
  readonly comment_count: number;
}

export interface CoverView {
  readonly id: string;
  readonly alt: string;
  readonly small_url: string;
  readonly large_url: string;
  readonly small: { readonly width: number; readonly height: number };
  readonly large: { readonly width: number; readonly height: number };
}

export interface PostCardView {
  readonly cover?: CoverView;
  /** The AI assistant's name, when it helped write the post. */
  readonly co_author?: { readonly display_name: string; readonly is_ai: true };
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly author: AuthorRef;
  readonly category: TermRef;
  readonly tags: readonly TermRef[];
  readonly excerpt: string;
  readonly published_at: string;
  readonly live_updated_at: string;
  readonly like_count: number;
  readonly comment_count: number;
}

export interface ArticleView extends PostCardView { readonly html: string }

const to_term = (term: Term): TermRef => ({ id: term._id, kind: term.kind, slug: term.slug, name: term.name, status: term.status, version: term.version });

@Injectable()
export class PostViewMapper {
  constructor(private readonly users: UsersService, private readonly terms: TermsRepository, private readonly media: MediaService) {}

  /** A byline exists only for an active writer. */
  async author_by_handle(handle: string): Promise<AuthorRef> {
    const user = await this.users.find_by_handle(handle);
    if (!user || user.status !== 'active' || !['author', 'editor', 'admin'].includes(user.role)) throw new NotFoundException({ code: 'not_found', message: 'No such writer.' });
    return author_ref(user);
  }

  own_post(post: Post): OwnPostView {
    return {
      id: post._id, status: post.status, ...(post.slug && { slug: post.slug }), working: post.working!, version: post.version, updated_at: post.updated_at.toISOString(),
      ...(post.published_at && { published_at: post.published_at.toISOString() }), ...(post.live_updated_at && { live_updated_at: post.live_updated_at.toISOString() }),
    };
  }

  async own_summary(post: Post): Promise<OwnSummaryView> {
    const cover_id = post.working?.cover_id ?? post.live?.cover_id;
    const media = cover_id ? await this.media.find_ready(cover_id) : null;
    const cover_url = media ? await this.media.preview_url(media) : undefined;
    return {
      id: post._id, status: post.status, title: post.working?.title ?? post.live?.title ?? '', ...(post.slug && { slug: post.slug }), version: post.version,
      updated_at: post.updated_at.toISOString(), excerpt: post.working ? render_markdown(post.working.markdown).excerpt : (post.live?.excerpt ?? ''),
      like_count: post.like_count, comment_count: post.comment_count,
      ...(cover_url && { cover_url }), ...(post.published_at && { published_at: post.published_at.toISOString() }),
    };
  }

  async article(post: Post): Promise<ArticleView> {
    const [card] = await this.cards([post]);
    return { ...card!, html: post.live!.html };
  }

  private async cover_view(post: Post): Promise<CoverView | undefined> {
    const live = post.live!;
    const media = live.cover_id ? await this.media.find_ready(live.cover_id) : null;
    const small = media?.variants?.find((v) => v.size === 'small');
    const large = media?.variants?.find((v) => v.size === 'large');
    if (!media || !small || !large || !live.cover_alt) return undefined;
    const base = `${(process.env.APP_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '')}/api/v1/public/posts/${post._id}/covers/${media._id}`;
    return {
      id: media._id, alt: live.cover_alt, small_url: `${base}/small`, large_url: `${base}/large`,
      small: { width: small.width, height: small.height }, large: { width: large.width, height: large.height },
    };
  }

  /** Resolves authors and terms once per page instead of once per card. */
  async cards(posts: readonly Post[]): Promise<PostCardView[]> {
    const authors = new Map<string, AuthorRef>();
    const terms = new Map<string, TermRef>();
    await Promise.all([
      ...[...new Set(posts.map((p) => p.author_id))].map(async (id) => {
        const user = await this.users.find_by_id(id);
        if (user) authors.set(id, author_ref(user));
      }),
      ...[...new Set(posts.flatMap((p) => [p.live!.category_id, ...p.live!.tag_ids]))].map(async (id) => {
        const term = await this.terms.find_by_id(id);
        if (term) terms.set(id, to_term(term));
      }),
    ]);
    const covers = new Map<string, CoverView>();
    await Promise.all(posts.filter((p) => p.live?.cover_id).map(async (post) => {
      const cover = await this.cover_view(post);
      if (cover) covers.set(post._id, cover);
    }));
    return posts.map((post) => {
      const live = post.live!;
      return {
        id: post._id, slug: post.slug!, title: live.title, author: authors.get(post.author_id) ?? { id: post.author_id, handle: 'unknown', display_name: 'Unknown' },
        category: terms.get(live.category_id)!, tags: live.tag_ids.map((id) => terms.get(id)).filter((t): t is TermRef => t !== undefined),
        excerpt: live.excerpt, published_at: post.published_at!.toISOString(), live_updated_at: post.live_updated_at!.toISOString(),
        like_count: post.like_count, comment_count: post.comment_count, ...(covers.has(post._id) && { cover: covers.get(post._id)! }),
        ...(live.ai_assisted && { co_author: { display_name: (process.env.AI_BOT_NAME ?? 'kbog AI').trim(), is_ai: true as const } }),
      };
    });
  }
}
