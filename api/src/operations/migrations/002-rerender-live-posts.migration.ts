import { RENDERER_VERSION } from '../../posts/domain/post.domain.js';
import { render_markdown } from '../../posts/render/markdown.renderer.js';
import type { Migration } from './migration.domain.js';

const BATCH = 100;

interface LivePost { _id: string; live?: { markdown: string; renderer_version: number } }

/**
 * Regenerates released HTML from `live.markdown` for posts rendered by an older renderer (version 2 keeps the
 * link `rel` attribute). The write only applies while the post still carries the old renderer version, so a
 * concurrent republish is never overwritten and the batches can resume from the checkpoint.
 */
export const rerender_live_posts_migration: Migration = {
  name: '002-rerender-live-posts',
  version: '1',
  async up({ db, checkpoint, save_checkpoint }) {
    const posts = db.collection<LivePost>('posts');
    let after = checkpoint ?? '';
    for (;;) {
      const batch = await posts.find({ _id: { $gt: after }, 'live.renderer_version': { $lt: RENDERER_VERSION } }).sort({ _id: 1 }).limit(BATCH).toArray();
      if (batch.length === 0) return;
      for (const post of batch) {
        if (!post.live) continue;
        const rendered = render_markdown(post.live.markdown);
        await posts.updateOne(
          { _id: post._id, 'live.renderer_version': post.live.renderer_version },
          { $set: { 'live.html': rendered.html, 'live.plain_text': rendered.plain_text, 'live.excerpt': rendered.excerpt, 'live.renderer_version': rendered.renderer_version } },
        );
      }
      after = batch[batch.length - 1]!._id;
      await save_checkpoint(after);
    }
  },
};
