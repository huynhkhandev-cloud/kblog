import { close_database, open_database } from './operations.connection.js';

const BATCH = 200;

interface PostCounts { readonly _id: string; readonly like_count?: number; readonly comment_count?: number }

/**
 * Repairs the like and comment counters on posts from the source rows, in id order. A post whose engagement
 * changed while it was being counted is left for the next run instead of being overwritten.
 */
const db = await open_database();
const posts = db.collection<PostCounts & { engagement_revision?: number }>('posts');
let after = '';
let scanned = 0;
let repaired = 0;
for (;;) {
  const batch = await posts.find({ _id: { $gt: after } }).sort({ _id: 1 }).limit(BATCH).project<PostCounts & { engagement_revision?: number }>({ like_count: 1, comment_count: 1, engagement_revision: 1 }).toArray();
  if (batch.length === 0) break;
  const ids = batch.map((post) => post._id);
  const likes = new Map((await db.collection('interactions').aggregate<{ _id: string; n: number }>([{ $match: { post_id: { $in: ids }, kind: 'like' } }, { $group: { _id: '$post_id', n: { $sum: 1 } } }]).toArray()).map((row) => [row._id, row.n]));
  const comments = new Map((await db.collection('comments').aggregate<{ _id: string; n: number }>([{ $match: { post_id: { $in: ids }, status: 'visible' } }, { $group: { _id: '$post_id', n: { $sum: 1 } } }]).toArray()).map((row) => [row._id, row.n]));
  for (const post of batch) {
    const like_count = likes.get(post._id) ?? 0;
    const comment_count = comments.get(post._id) ?? 0;
    if (post.like_count === like_count && post.comment_count === comment_count) continue;
    const fixed = await posts.updateOne({ _id: post._id, engagement_revision: post.engagement_revision ?? 0 }, { $set: { like_count, comment_count } });
    if (fixed.modifiedCount > 0) repaired += 1;
  }
  scanned += batch.length;
  after = ids[ids.length - 1]!;
}
process.stdout.write(`scanned ${scanned} posts, repaired ${repaired}\n`);
await close_database();
