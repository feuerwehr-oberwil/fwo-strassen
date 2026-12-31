import { useEffect, useRef, useState } from 'react'
import { hasNewer, mergeCards, stashCards, readStash, useStoredState, type Cards, type Progress } from './progress'

// Mirrors the cards to the backup server (server/app.ts) under a profile: name + 4-digit PIN. The
// server only ever sees the SHA-256 of town, name and PIN, never the name or PIN themselves. Each
// sync pulls the backup, merges it in and pushes the result, so devices on one profile converge.
// Works offline: a failed sync retries on the next answer, when the network is back and when the app
// comes to the front again.

const API = import.meta.env.VITE_BACKUP_URL
export const PIN = /^\d{4}$/

/** «Basti», « basti » and «BASTI» are the same person. */
export function normaliseName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

/** The profile's key on the server: hex SHA-256 of town, normalised name and PIN. */
export async function profileKey(town: string, name: string, pin: string): Promise<string> {
  const text = `strassen-trainer:v1\n${town}\n${normaliseName(name)}\n${pin}`
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** `name` as typed, shown on this device only; `key` is what the server knows. */
export type Profile = { name: string; key: string }
/** off: no server configured · none: no profile on this device yet. */
type BackupStatus = 'off' | 'none' | Sync
export type Sync = 'saving' | 'saved' | Failure
/** offline: no answer (in time) · limited: too many requests from this network · server: any other refusal. */
type Failure = 'offline' | 'limited' | 'server'

/** The server answered, but with an error. */
class Refused extends Error {
  readonly status: number
  constructor(status: number) {
    super(`backup ${status}`)
    this.status = status
  }
}
function failureOf(error: unknown): Failure {
  if (!(error instanceof Refused)) return 'offline'
  return error.status === 429 ? 'limited' : 'server'
}

const TIMEOUT_MS = 20_000

/** Pulls the backup and returns its cards; null if the profile has no backup yet. */
async function pull(key: string, signal = AbortSignal.timeout(TIMEOUT_MS)): Promise<Cards | null> {
  const r = await fetch(`${API}/progress/${key}`, { signal })
  if (r.status === 404) return null
  if (!r.ok) throw new Refused(r.status)
  return ((await r.json()) as { cards: Cards }).cards
}

async function push(key: string, cards: Cards, signal = AbortSignal.timeout(TIMEOUT_MS)): Promise<void> {
  const r = await fetch(`${API}/progress/${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cards }),
    signal,
  })
  if (!r.ok) throw new Refused(r.status)
}

/** Signing in or out in one tab does the same in the others. */
const adopt = (_: Profile | null, theirs: Profile | null) => theirs

/**
 * The device's profile and sync state for `town` (profiles are per town). `signIn` loads an existing
 * profile, `create` starts one with this device's progress, `signOut` stops syncing and leaves an
 * empty guest round: the next driver on this device must not inherit the last one's cards. The
 * signed-out profile's cards stay on the device for it alone (`stashCards`), in case some were not
 * synced yet.
 */
export function useBackup(progress: Progress, town: string) {
  const [profile, setProfile] = useStoredState<Profile | null>('fwo-strassen:profile', null, adopt)
  /** How the last sync ended, and for which cards: an answer given since then is not in the backup yet. */
  const [last, setLast] = useState<{ profile: Profile; cards: Cards; result: 'saved' | Failure } | null>(null)
  const [retries, setRetries] = useState(0)
  const { cards, merge, reset } = progress
  const sync: Sync = last && last.profile === profile && last.cards === cards ? last.result : 'saving'
  const status: BackupStatus = !API ? 'off' : !profile ? 'none' : sync
  // Bumped by every sign-in, create and sign-out: an older request that answers late must not
  // link its profile or merge its cards into whoever uses the device now.
  const attempt = useRef(0)

  useEffect(() => {
    if (!API || !profile) return
    let cancelled = false
    // a replaced sync is aborted, not only ignored: its old cards must not reach the server after newer ones
    const request = new AbortController()
    const ended = (result: 'saved' | Failure) => {
      if (!cancelled) setLast({ profile, cards, result })
    }
    let timer = setTimeout(async () => {
      timer = setTimeout(() => request.abort(), TIMEOUT_MS)
      try {
        const remote = (await pull(profile.key, request.signal)) ?? {}
        if (cancelled) return
        if (hasNewer(cards, remote)) return merge(remote) // the merge re-runs this effect, which then pushes
        await push(profile.key, mergeCards(remote, cards), request.signal)
        ended('saved')
      } catch (error) {
        ended(failureOf(error))
      }
    }, 1500)
    return () => {
      cancelled = true
      clearTimeout(timer)
      request.abort()
    }
  }, [profile, cards, merge, retries])

  // Not in the backup yet: try again as soon as that is likely to work.
  useEffect(() => {
    if (!API || !profile || sync === 'saved') return
    const retry = () => {
      if (!document.hidden) setRetries((n) => n + 1)
    }
    window.addEventListener('online', retry)
    document.addEventListener('visibilitychange', retry)
    return () => {
      window.removeEventListener('online', retry)
      document.removeEventListener('visibilitychange', retry)
    }
  }, [profile, sync])

  return {
    profile,
    status,
    /** Looks the profile up: found (merged in and linked), missing (nobody has this name + PIN) or why it failed. */
    async signIn(name: string, pin: string): Promise<'found' | 'missing' | Failure> {
      const id = ++attempt.current
      const key = await profileKey(town, name, pin)
      let remote: Cards | null
      try {
        remote = await pull(key)
      } catch (error) {
        return failureOf(error)
      }
      if (id !== attempt.current) return 'offline'
      if (!remote) return 'missing'
      merge(mergeCards(remote, readStash(key)))
      setProfile({ name: name.trim(), key })
      return 'found'
    },
    /** Creates the profile with this device's progress. */
    async create(name: string, pin: string): Promise<'created' | Failure> {
      const id = ++attempt.current
      const key = await profileKey(town, name, pin)
      try {
        await push(key, cards)
      } catch (error) {
        return failureOf(error)
      }
      if (id !== attempt.current) return 'offline'
      const created = { name: name.trim(), key }
      setLast({ profile: created, cards, result: 'saved' })
      setProfile(created)
      return 'created'
    },
    signOut() {
      attempt.current++
      if (profile) stashCards(profile.key, cards)
      reset()
      setProfile(null)
    },
  }
}

export type Backup = ReturnType<typeof useBackup>
