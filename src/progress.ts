import { useCallback, useEffect, useState } from 'react'

// Leitner-style spaced repetition. Every question has a key (e.g. "find:<id>") and a card.
// A right answer moves the card up one box (longer wait), a wrong one back to box 0.
// A right answer before the card is due changes nothing, so practising early never stretches the waits.
// `at` = when it was last answered; used to merge progress from the backup.
export type Card = { box: number; due: number; at?: number }
export type Cards = Record<string, Card>

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** Wait before a card in box i is asked again. */
export const INTERVALS = [MINUTE, 10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 21 * DAY] as const
/** From this box on a card counts as «sicher». */
const LEARNED_BOX = 3
/** A street you get right the very first time is known already: skip the 10-minute repeat. */
const KNOWN_BOX = 2

export function review(card: Card | undefined, correct: boolean, now: number): Card {
  if (card && correct && card.due > now) return { ...card, at: now }
  const box = !correct ? 0 : card ? Math.min(card.box + 1, INTERVALS.length - 1) : KNOWN_BOX
  return { box, due: now + INTERVALS[box]!, at: now }
}

/** Per key, keeps whichever card was answered last. */
export function mergeCards(a: Cards, b: Cards): Cards {
  const out = { ...a }
  for (const [k, card] of Object.entries(b)) {
    const mine = out[k]
    if (!mine || (card.at ?? 0) > (mine.at ?? 0)) out[k] = card
  }
  return out
}

/** True if `remote` has a card answered later than ours (only then is a local merge needed). */
export function hasNewer(local: Cards, remote: Cards): boolean {
  return Object.entries(remote).some(([k, c]) => !local[k] || (c.at ?? 0) > (local[k].at ?? 0))
}

/** How many of `keys` are new, being learned, or solid (answered right 3× in a row). */
export function progressCounts(keys: string[], cards: Cards) {
  let learning = 0
  let solid = 0
  for (const k of keys) {
    const c = cards[k]
    if (!c) continue
    if (c.box >= LEARNED_BOX) solid++
    else learning++
  }
  return { solid, learning, fresh: keys.length - solid - learning }
}

/**
 * useState that survives reloads, stored as JSON under `key` in localStorage. With `sync`, a change
 * made in another tab becomes sync(ours, theirs) here; without it, the tab that writes last wins.
 * `sync` must be a stable function and return `ours` itself when nothing changes, or two tabs would
 * answer each other forever.
 */
export function useStoredState<T>(key: string, initial: T | (() => T), sync?: (ours: T, theirs: T) => T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw) return JSON.parse(raw) as T
    } catch {
      // corrupt or blocked storage: start fresh
    }
    return initial instanceof Function ? initial() : initial
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  useEffect(() => {
    if (!sync) return
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || e.newValue === null) return
      const theirs = JSON.parse(e.newValue) as T
      setValue((ours) => sync(ours, theirs))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key, sync])
  return [value, setValue] as const
}

const dayOf = (now: number) => new Date(now).toLocaleDateString('sv') // YYYY-MM-DD, local time

const STORE = 'fwo-strassen:v1'
const EMPTY = { cards: {} as Cards, day: '', today: 0 }
type Stored = typeof EMPTY

/**
 * This tab's progress after another tab stored `theirs`: the newer card of each question and the
 * higher count for today. No cards at all means the driver signed out there, so they go here too.
 */
export function syncTabs(ours: Stored, theirs: Stored): Stored {
  if (!Object.keys(theirs.cards).length) return theirs
  if (!hasNewer(ours.cards, theirs.cards)) return ours
  const ahead = theirs.day > ours.day || (theirs.day === ours.day && theirs.today > ours.today)
  return { ...(ahead ? theirs : ours), cards: mergeCards(ours.cards, theirs.cards) }
}
const stashKey = (profile: string) => `${STORE}:profile:${profile}`

/**
 * Keeps a signed-out profile's cards on this device, so answers not yet synced are not lost. The
 * profile gets them back with `readStash` when it signs in here again; nobody else sees them.
 */
export function stashCards(profile: string, cards: Cards) {
  try {
    localStorage.setItem(stashKey(profile), JSON.stringify(cards))
  } catch {
    // blocked storage: the server copy is all there is
  }
}

/**
 * The cards `stashCards` kept for `profile` ({} if none). Left in place: the next sign-out
 * replaces it, and an outdated copy loses every card to a newer answer in `mergeCards`.
 */
export function readStash(profile: string): Cards {
  try {
    const raw = localStorage.getItem(stashKey(profile))
    return raw ? (JSON.parse(raw) as Cards) : {}
  } catch {
    return {}
  }
}

/**
 * Progress for this device. `today` = answers given today; `merge` folds in backed-up cards;
 * `reset` starts an empty guest round (after «Abmelden»).
 */
export function useProgress() {
  const [state, setState] = useStoredState(STORE, EMPTY, syncTabs)
  const [openedOn] = useState(() => dayOf(Date.now()))

  const record = useCallback(
    (key: string, correct: boolean) => {
      const now = Date.now()
      setState((s) => {
        const day = dayOf(now)
        return {
          cards: { ...s.cards, [key]: review(s.cards[key], correct, now) },
          day,
          today: (s.day === day ? s.today : 0) + 1,
        }
      })
    },
    [setState],
  )
  const merge = useCallback(
    (cards: Cards) => setState((s) => ({ ...s, cards: mergeCards(s.cards, cards) })),
    [setState],
  )

  const reset = useCallback(() => setState(EMPTY), [setState])

  const today = state.day === openedOn ? state.today : 0
  return { cards: state.cards, today, record, merge, reset }
}

export type Progress = ReturnType<typeof useProgress>
