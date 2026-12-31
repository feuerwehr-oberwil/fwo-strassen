import { describe, expect, it, vi } from 'vitest'
import { hasNewer, INTERVALS, mergeCards, progressCounts, review, readStash, stashCards, syncTabs } from './progress'

describe('review', () => {
  it('fast-tracks a street that is right the very first time', () => {
    expect(review(undefined, true, 0)).toEqual({ box: 2, due: INTERVALS[2], at: 0 })
  })

  it('moves a right answer up one box and a wrong one back to box 0', () => {
    expect(review({ box: 1, due: 0 }, true, 5).box).toBe(2)
    expect(review({ box: 4, due: 0 }, false, 100)).toEqual({ box: 0, due: 100 + INTERVALS[0], at: 100 })
  })

  it('keeps box and due date for a right answer before the card is due', () => {
    expect(review({ box: 3, due: 50 }, true, 10)).toEqual({ box: 3, due: 50, at: 10 })
    expect(review({ box: 3, due: 50 }, false, 10).box).toBe(0)
  })

  it('stops at the last box', () => {
    expect(review({ box: 5, due: 0 }, true, 0).box).toBe(5)
  })
})

describe('mergeCards', () => {
  it('keeps the card answered last, from either side', () => {
    const local = { a: { box: 3, due: 9, at: 5 }, b: { box: 1, due: 1, at: 1 } }
    const backup = { a: { box: 0, due: 7, at: 6 }, b: { box: 4, due: 2 }, c: { box: 2, due: 3, at: 2 } }
    expect(mergeCards(local, backup)).toEqual({ a: backup.a, b: local.b, c: backup.c })
  })
})

describe('progressCounts', () => {
  it('splits keys into solid, learning and new', () => {
    const cards = { a: { box: 3, due: 0 }, b: { box: 0, due: 0 } }
    expect(progressCounts(['a', 'b', 'c', 'd'], cards)).toEqual({ solid: 1, learning: 1, fresh: 2 })
  })
})

describe('stashCards / readStash', () => {
  it("gives a signed-out profile's cards back to that profile, and to nobody else", () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    })
    const cards = { 'find:1': { box: 3, due: 9, at: 5 } }
    stashCards('anna', cards)
    expect(readStash('ben')).toEqual({})
    expect(readStash('anna')).toEqual(cards)
    vi.unstubAllGlobals()
  })
})

describe('hasNewer', () => {
  it('is true only when the backup holds a card answered later', () => {
    const local = { a: { box: 1, due: 0, at: 5 } }
    expect(hasNewer(local, { a: { box: 0, due: 0, at: 4 } })).toBe(false)
    expect(hasNewer(local, { a: { box: 0, due: 0, at: 6 } })).toBe(true)
    expect(hasNewer(local, { b: { box: 0, due: 0, at: 1 } })).toBe(true)
  })
})

describe('syncTabs', () => {
  const card = (at: number) => ({ box: 1, due: 0, at })
  it('takes over the other tab’s answers and keeps its own', () => {
    const ours = { cards: { a: card(5), b: card(1) }, day: '2026-12-31', today: 1 }
    const theirs = { cards: { b: card(9) }, day: '2026-12-31', today: 4 }
    expect(syncTabs(ours, theirs)).toEqual({ cards: { a: card(5), b: card(9) }, day: '2026-12-31', today: 4 })
  })

  it('returns the same object when there is nothing new, so two tabs do not answer each other forever', () => {
    const ours = { cards: { a: card(5), b: card(1) }, day: '2026-12-31', today: 2 }
    expect(syncTabs(ours, { ...ours, cards: { a: card(5) } })).toBe(ours)
  })

  it('drops the cards when the driver signed out in the other tab', () => {
    const ours = { cards: { a: card(5) }, day: '2026-12-31', today: 1 }
    expect(syncTabs(ours, { cards: {}, day: '', today: 0 }).cards).toEqual({})
  })
})
