import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { DuplicateKeyError } from '../../identity/domain/duplicate.key.error.js';
import { new_uuid_v7 } from '../../platform/id/uuid.v7.util.js';
import type { Term } from '../../taxonomy/domain/term.domain.js';
import { TermsRepository } from '../../taxonomy/repositories/terms.repository.js';
import type { Copy, CopyChange, Post, Snapshot } from '../domain/post.domain.js';
import { ActivityService } from '../../insights/services/activity.service.js';
import { MediaService } from '../../media/services/media.service.js';
import { PostsRepository, type OwnPostFilter, type PublicPostFilter } from '../repositories/posts.repository.js';
import { render_markdown } from '../render/markdown.renderer.js';
import { base_slug, slug_candidate } from '../render/slug.util.js';

const MAX_SLUG_ATTEMPTS = 6;

export interface NewCopy {
  readonly title: string;
  readonly markdown: string;
  readonly category_id?: string;
  readonly tag_ids: readonly string[];
  readonly cover_id?: string;
  readonly cover_alt?: string;
  readonly ai_assisted?: boolean;
}

const invalid = (path: string, issue: string) =>
  new UnprocessableEntityException({ code: 'validation_failed', message: 'The post cannot be saved as sent.', fields: [{ path, issue }] });

@Injectable()
export class PostsService {
  constructor(private readonly posts: PostsRepository, private readonly terms: TermsRepository, private readonly activity: ActivityService, private readonly media: MediaService) {}

  async create(author_id: string, input: NewCopy): Promise<Post> {
    await this.check_terms(input.category_id, input.tag_ids, false);
    await this.check_cover(author_id, input.cover_id, 'working.cover_id');
    const now = new Date();
    const post: Post = {
      _id: new_uuid_v7(), author_id, status: 'draft', version: 1, like_count: 0, comment_count: 0, engagement_revision: 0, created_at: now, updated_at: now,
      working: { title: input.title, markdown: input.markdown, tag_ids: [...input.tag_ids], ...(input.category_id && { category_id: input.category_id }), ...(input.ai_assisted && { ai_assisted: true }),
        ...(input.cover_id && input.cover_alt && { cover_id: input.cover_id, cover_alt: input.cover_alt }) },
    };
    await this.posts.insert(post);
    return post;
  }

  /** The caller must own the post; someone else's id looks the same as a missing one. */
  async get_own(author_id: string, id: string): Promise<Post> {
    const post = await this.posts.find_by_id(id);
    if (!post || post.author_id !== author_id || post.status === 'deleted') throw new NotFoundException({ code: 'not_found', message: 'No such post.' });
    return post;
  }

  list_own(filter: OwnPostFilter) {
    return this.posts.find_own(filter);
  }

  async save(author_id: string, id: string, version: number, change: CopyChange): Promise<Post> {
    await this.check_terms(change.category_id ?? undefined, change.tag_ids ?? [], false);
    if (change.cover_id) await this.check_cover(author_id, change.cover_id, 'working.cover_id');
    if (change.cover_alt !== undefined && change.cover_id === undefined) throw invalid('working.cover_alt', 'Send cover_alt together with cover_id.');
    return this.settle(author_id, id, await this.posts.save_working(id, author_id, version, change));
  }

  /** Renders the working copy and releases it. The first release also assigns the permanent slug. */
  async publish(author_id: string, id: string, version: number): Promise<Post> {
    const current = await this.get_own(author_id, id);
    const working = current.working;
    if (!working || working.markdown.trim() === '') throw invalid('working.markdown', 'Write something before publishing.');
    if (!working.category_id) throw invalid('working.category_id', 'Choose a category before publishing.');
    await this.check_terms(working.category_id, working.tag_ids, true);
    await this.check_cover(author_id, working.cover_id, 'working.cover_id');
    const live = this.snapshot(working, working.category_id);
    const released = current.slug
      ? this.settle(author_id, id, await this.posts.release({ id, author_id, version, live }), current)
      : await this.release_with_slug(current, version, live, working.title);
    if (!current.published_at) await this.activity.record('first_publish', author_id, id);
    return released;
  }

  async archive(author_id: string, id: string, version: number): Promise<Post> {
    return this.settle(author_id, id, await this.posts.set_status(id, author_id, version, ['published'], 'archived'));
  }

  async remove(author_id: string, id: string, version: number): Promise<void> {
    if (!(await this.posts.tombstone(id, author_id, version))) this.settle(author_id, id, null, await this.get_own(author_id, id));
  }

  list_public(filter: PublicPostFilter) {
    return this.posts.find_public(filter);
  }

  async get_public_by_id(id: string): Promise<Post> {
    const post = await this.posts.find_by_id(id);
    if (!post || post.status !== 'published' || !post.live) throw new NotFoundException({ code: 'not_found', message: 'No such article.' });
    return post;
  }

  async get_public(slug: string): Promise<Post> {
    const post = await this.posts.find_by_slug(slug);
    if (!post?.live) throw new NotFoundException({ code: 'not_found', message: 'No such article.' });
    return post;
  }

  private async release_with_slug(current: Post, version: number, live: Snapshot, title: string): Promise<Post> {
    const { _id: id, author_id } = current;
    const base = base_slug(title);
    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      try {
        return this.settle(author_id, id, await this.posts.release({ id, author_id, version, live, slug: slug_candidate(base, id, attempt) }), current);
      } catch (error) {
        if (!(error instanceof DuplicateKeyError)) throw error;
      }
    }
    throw new ConflictException({ code: 'slug_unavailable', message: 'Could not reserve a permanent address. Try again.' });
  }

  private snapshot(working: Copy, category_id: string): Snapshot {
    return {
      title: working.title, category_id, tag_ids: [...working.tag_ids], markdown: working.markdown, ...render_markdown(working.markdown), ...(working.ai_assisted && { ai_assisted: true }),
      ...(working.cover_id && working.cover_alt && { cover_id: working.cover_id, cover_alt: working.cover_alt }),
    };
  }

  /** Turns a failed conditional write into the right error: hidden posts are locked, otherwise the version is stale. */
  private settle(author_id: string, id: string, written: Post | null, known?: Post): Post {
    if (written) return written;
    if (known?.status === 'hidden') throw new ConflictException({ code: 'post_locked', message: 'Staff are reviewing this post.' });
    if (known) throw new ConflictException({ code: 'version_conflict', message: 'The post changed since you loaded it.' });
    throw new NotFoundException({ code: 'not_found', message: 'No such post.' });
  }

  /** A cover must be the author's own, fully processed image. */
  private async check_cover(author_id: string, cover_id: string | undefined, path: string): Promise<void> {
    if (cover_id && !(await this.media.find_ready_owned(author_id, cover_id))) throw invalid(path, 'Use one of your own images that has finished processing.');
  }

  private async check_terms(category_id: string | undefined, tag_ids: readonly string[], require_active: boolean): Promise<void> {
    if (category_id) this.check_term(await this.terms.find_by_id(category_id), 'category', require_active, 'working.category_id');
    const found = await Promise.all(tag_ids.map((tag_id) => this.terms.find_by_id(tag_id)));
    found.forEach((term, index) => this.check_term(term, 'tag', require_active, `working.tag_ids.${index}`));
  }

  private check_term(term: Term | null, kind: Term['kind'], require_active: boolean, path: string): void {
    if (!term || term.kind !== kind) throw invalid(path, `Not a known ${kind}.`);
    if (require_active && term.status !== 'active') throw invalid(path, `This ${kind} is retired.`);
  }
}
