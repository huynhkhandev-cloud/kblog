// Read-only latency probe for the public API: node scripts/bench.mjs [base_url] [requests] [concurrency]
// Defaults to a local API. Reports p50/p95/p99 per route and the 429/5xx counts. It never sends credentials or writes.
const base = (process.argv[2] ?? 'http://127.0.0.1:3000/api/v1').replace(/\/$/, '')
const total = Number(process.argv[3] ?? 200)
const concurrency = Number(process.argv[4] ?? 10)
const routes = ['/public/site', '/public/posts?limit=20', '/public/terms?kind=category&status=active&limit=12']

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]

async function probe(path) {
  const times = []
  const statuses = new Map()
  let next = 0
  async function worker() {
    while (next < total) {
      next += 1
      const started = performance.now()
      try {
        const response = await fetch(`${base}${path}`, { headers: { accept: 'application/json' } })
        await response.arrayBuffer()
        statuses.set(response.status, (statuses.get(response.status) ?? 0) + 1)
      } catch {
        statuses.set('network', (statuses.get('network') ?? 0) + 1)
      }
      times.push(performance.now() - started)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  times.sort((a, b) => a - b)
  const counts = [...statuses].map(([code, n]) => `${code}x${n}`).join(' ')
  console.log(`${path.padEnd(58)} p50 ${percentile(times, 50).toFixed(0)}ms  p95 ${percentile(times, 95).toFixed(0)}ms  p99 ${percentile(times, 99).toFixed(0)}ms  [${counts}]`)
}

for (const path of routes) await probe(path)
