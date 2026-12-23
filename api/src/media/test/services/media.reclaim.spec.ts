import { describe, expect, it, vi } from 'vitest';
import { FAILED_RETENTION_MS, UNUSED_READY_RETENTION_MS, type Media } from '../../domain/media.domain.js';
import { MediaProcessorService } from '../../services/media.processor.service.js';

const NOW = new Date('2026-12-23T00:00:00Z');

function media(id: string, status: Media['status'], variants: string[] = []): Media {
  return {
    _id: id, owner_id: 'u1', content_type: 'image/png', bytes: 1, staging_key: `incoming/${id}`, status, attempts: 1, expires_at: NOW,
    created_at: NOW, updated_at: NOW, variants: variants.map((key, i) => ({ size: i === 0 ? 'small' : 'large', key, width: 1, height: 1 })),
  };
}

function build(options: { failed?: Media[]; ready?: Media[]; used?: string[] }) {
  const repo = {
    list_failed_unreclaimed: vi.fn(async () => options.failed ?? []),
    list_ready_unreclaimed: vi.fn(async (_before: Date, after: string) => (after ? [] : (options.ready ?? []))),
    mark_failed_reclaimed: vi.fn(async () => undefined),
    retire_ready: vi.fn(async () => true),
    referenced_by_posts: vi.fn(async () => new Set(options.used ?? [])),
  };
  const staging = { delete: vi.fn(async () => undefined) };
  const derivatives = { delete: vi.fn(async () => undefined) };
  const service = new MediaProcessorService(repo as never, staging as never, derivatives as never);
  return { service, repo, staging, derivatives };
}

describe('MediaProcessorService.reclaim', () => {
  it('deletes the staged source of a failed upload and marks it reclaimed', async () => {
    const { service, repo, staging } = build({ failed: [media('a', 'failed')] });
    const result = await service.reclaim(NOW);
    expect(result).toEqual({ staged: 1, images: 0 });
    expect(staging.delete).toHaveBeenCalledWith('incoming/a');
    expect(repo.mark_failed_reclaimed).toHaveBeenCalledWith('a', NOW);
    expect(repo.list_failed_unreclaimed).toHaveBeenCalledWith(new Date(NOW.getTime() - FAILED_RETENTION_MS), expect.any(Number));
  });

  it('retires unused ready images and deletes both variants, but keeps ones a post uses', async () => {
    const { service, repo, derivatives } = build({ ready: [media('keep', 'ready', ['k-s', 'k-l']), media('drop', 'ready', ['d-s', 'd-l'])], used: ['keep'] });
    const result = await service.reclaim(NOW);
    expect(result).toEqual({ staged: 0, images: 1 });
    expect(repo.retire_ready).toHaveBeenCalledTimes(1);
    expect(repo.retire_ready).toHaveBeenCalledWith('drop', NOW);
    expect(derivatives.delete).toHaveBeenCalledWith(['d-s', 'd-l']);
    expect(repo.list_ready_unreclaimed.mock.calls[0]?.[0]).toEqual(new Date(NOW.getTime() - UNUSED_READY_RETENTION_MS));
  });

  it('leaves the files alone when the image changed state before it could be retired', async () => {
    const { service, repo, derivatives } = build({ ready: [media('x', 'ready', ['x-s', 'x-l'])] });
    repo.retire_ready.mockResolvedValueOnce(false);
    expect(await service.reclaim(NOW)).toEqual({ staged: 0, images: 0 });
    expect(derivatives.delete).not.toHaveBeenCalled();
  });
});
