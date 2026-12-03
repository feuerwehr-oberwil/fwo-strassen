import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'

// Progress backup for the Strassen-Trainer. The app keeps progress in the browser and mirrors it
// here under a profile key – the SHA-256 of town, name and PIN, computed in the browser – so it
// survives Safari's storage eviction and moves to a new phone. No accounts, no names, no PINs:
// a hash and an opaque JSON blob of cards.

const KEY = /^[0-9a-f]{64}$/
const MAX_BYTES = 200_000 // a full set of cards is ~30 KB
export const RATE = 120 // requests per minute and client IP
const WINDOW_MS = 60_000

export type Options = {
  /** SQLite file; the default keeps everything in memory (tests). */
  dbPath?: string
  /** Origins allowed to call the API from a browser (CORS); empty = same origin only. */
  allowedOrigins?: string[]
  /** Git SHA of the running build, shown by `/health` so a deploy can be verified. */
  commit?: string
}

/**
 * The backup API: `GET /health`, `GET /progress/:key`, `PUT /progress/:key` with `{cards: {...}}`.
 * Run standalone by server/main.ts; rate limit and key check run as middleware before both routes.
 */
export function createApp({ dbPath = ':memory:', allowedOrigins = [], commit = 'dev' }: Options = {}) {
  const db = new DatabaseSync(dbPath)
  // `code` holds the profile key (the name predates name + PIN)
  db.exec('create table if not exists progress (code text primary key, data text not null, updated_at real not null)')
  const select = db.prepare('select data from progress where code = ?')
  const upsert = db.prepare(
    'insert into progress (code, data, updated_at) values (?, ?, ?) ' +
      'on conflict(code) do update set data = excluded.data, updated_at = excluded.updated_at',
  )

  const limited = rateLimiter()

  const app = new Hono()
  app.use('*', cors({ origin: allowedOrigins, allowMethods: ['GET', 'PUT'], allowHeaders: ['Content-Type'] }))
  app.get('/health', (c) => c.json({ status: 'ok', commit }))

  app.use('/progress/:key', async (c, next) => {
    // Railway's edge sets X-Real-IP to the caller's address and replaces any client copy. Not
    // X-Forwarded-For: Railway documents no hop count for it, and behind other proxies its leftmost
    // entry is whatever the caller sent.
    // Without the header (local dev) all requests share one bucket.
    const ip = c.req.header('x-real-ip')?.trim() || 'local'
    if (limited(ip)) return c.json({ error: 'too many requests' }, 429)
    if (!KEY.test(c.req.param('key'))) return c.json({ error: 'invalid key' }, 400)
    await next()
  })

  app.get('/progress/:key', (c) => {
    const row = select.get(c.req.param('key'))
    if (!row) return c.json({ error: 'unknown key' }, 404)
    return c.body(String(row.data), 200, { 'Content-Type': 'application/json' })
  })

  const sizeLimit = bodyLimit({ maxSize: MAX_BYTES, onError: (c) => c.json({ error: 'too large' }, 413) })
  app.put('/progress/:key', sizeLimit, async (c) => {
    let data: unknown
    try {
      data = JSON.parse(await c.req.text())
    } catch {
      return c.json({ error: 'not JSON' }, 400)
    }
    if (!isRecord(data) || !isRecord(data.cards)) return c.json({ error: 'expected {cards: {...}}' }, 400)
    upsert.run(c.req.param('key'), JSON.stringify(data), Date.now() / 1000)
    return c.body(null, 204)
  })

  return app
}

/**
 * Sliding-window rate limit per client IP, so guessing PINs is slow: the returned function records
 * a hit and says whether `ip` is over `RATE` in the last minute. Once a minute it drops IPs with no
 * recent hits, so the map doesn't grow with every address ever seen (`size` is for tests).
 */
export function rateLimiter(now = Date.now) {
  const hits = new Map<string, number[]>()
  let swept = now()
  return Object.assign(
    (ip: string) => {
      const t = now()
      if (t - swept >= WINDOW_MS) {
        for (const [k, times] of hits) if (t - times.at(-1)! >= WINDOW_MS) hits.delete(k)
        swept = t
      }
      const recent = (hits.get(ip) ?? []).filter((at) => t - at < WINDOW_MS)
      hits.set(ip, [...recent, t])
      return recent.length >= RATE
    },
    { size: () => hits.size },
  )
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
