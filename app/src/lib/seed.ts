/**
 * Data the server already fetched for the first paint. The server fills it before rendering and embeds it in
 * the page; the browser loads it before hydrating. Each entry is used once, then the app fetches as usual.
 */
const store = new Map<string, unknown>()

export const seed_peek = <T>(key: string | undefined): T | undefined => (key === undefined ? undefined : (store.get(key) as T | undefined))
export const seed_drop = (key: string | undefined): void => { if (key !== undefined) store.delete(key) }
export const seed_load = (entries: Record<string, unknown>): void => { for (const [key, value] of Object.entries(entries)) store.set(key, value) }
export const seed_reset = (): void => store.clear()

/** What the browser last received for a key, so going back to a page paints at once while it refetches. Written from effects only, never on the server. */
const cache = new Map<string, unknown>()
export const cache_peek = <T>(key: string | undefined): T | undefined => (key === undefined ? undefined : (cache.get(key) as T | undefined))
export const cache_put = (key: string | undefined, value: unknown): void => { if (key !== undefined) cache.set(key, value) }
