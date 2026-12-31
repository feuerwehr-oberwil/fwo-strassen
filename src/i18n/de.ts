import type { Item } from '../town.ts'

type Kind = Item['kind']
const dec = (m: number) => (m / 1000).toFixed(1).replace('.', ',')
/** How far off a wrong tap was: alone in the summary list, after «Daneben» on the card. */
const off = (m: number) => (m < 50 ? 'knapp' : m < 1000 ? `rund ${Math.round(m / 50) * 50} m` : `rund ${dec(m)} km`)

/**
 * German copy (Swiss: ss, «», –), the source of truth: fr.ts and en.ts must have the same shape.
 * Parameterised messages are functions that own their plurals and grammar.
 */
export const de = {
  appName: 'Strassen-Trainer',
  /** index.html and the web manifest (cli/site.ts). */
  page: {
    title: (town: string) => `Strassen-Trainer ${town}`,
    shortName: 'Strassen',
    description: (town: string, brand: string) =>
      `Strassen und Hausnummern von ${town} lernen – für die Fahrer der ${brand}`,
  },
  recentre: 'Karte zurücksetzen',
  north: 'Nach Norden drehen',
  quit: 'Runde beenden',
  retry: 'Erneut versuchen',

  home: {
    due: (n: number) => `${n} ${n === 1 ? 'Wiederholung' : 'Wiederholungen'} fällig`,
    learnNew: 'Neue Strassen lernen',
    allLearned: 'Alles gelernt',
    nextRound: 'Nächste Runde',
    questions: (n: number, withNew: boolean) =>
      `${n === 1 ? '1 Frage' : `${n} Fragen`}${withNew ? ', dazu neue Strassen' : ''}`,
    start: 'Runde starten',
    mode: 'Modus',
    modes: {
      find: { label: 'Finden', hint: 'Name → Karte' },
      name: { label: 'Benennen', hint: 'Karte → Name' },
    },
    numbers: 'Hausnummern',
    numbersHint: 'Abschnitte langer Strassen, bei kürzeren wo Nr. 1 liegt',
    repeatOnly: 'Nur Wiederholen',
    repeatOnlyHint: 'Keine neuen Strassen, nur bekannte üben',
    repeat: 'Wiederholen',
    nothingKnown: 'Noch nichts gelernt',
    intro: 'Neue Strassen vorstellen',
    introHint: 'Zuerst zeigen, dann abfragen',
  },
  progress: {
    solid: (n: number) => `${n} sicher`,
    learning: (n: number) => `${n} am Lernen`,
    fresh: (n: number) => `${n} neu`,
    today: (n: number) => `heute ${n}`,
  },
  /** aria-label of the round's progress bars. */
  roundDots: (current: number, total: number, right: number) => `Frage ${current} von ${total}, ${right} richtig`,

  question: {
    check: 'Prüfen',
    next: 'Weiter',
    results: 'Auswertung',
    right: 'Richtig',
    off,
    wrong: (m: number) => `Daneben – ${off(m)}`,
    target: 'gesucht',
    yourTap: 'dein Tipp',
    tap: (kind: Kind) => `Tippe auf ${kind === 'area' ? 'das Gebiet' : 'die Strasse'}`,
    name: (kind: Kind) => `Wie heisst ${kind === 'area' ? 'das orange Gebiet' : 'die orange Strasse'}?`,
    /** A house number or range on map labels and list rows: «Nr. 12», «Nr. 150–189». */
    nr: (n: number | string) => `Nr. ${n}`,
    whereSection: (range: string) => `Wo liegt Nr. ${range}?`,
    sectionRight: (street: string) => `Richtig – ${street}`,
    sectionWrong: (range: string) => `Daneben – das war Nr. ${range}`,
    whereStart: (n: number) => `Wo ist Nr. ${n}?`,
    tapEnd: 'Tippe auf ein Ende der Strasse',
    /** The «pass» button; a pass counts as wrong and shows the answer. */
    giveUp: 'Weiss nicht',
    gaveUp: 'Nicht gewusst',
    /** Note of a passed question in the summary list. */
    passed: 'nicht gewusst',
    startRight: (n: number) => `Richtig – Nr. ${n} liegt hier`,
    startWrong: (n: number) => `Daneben – Nr. ${n} ist am anderen Ende`,
    range: (from: number, to: number) => `Nr. ${from} bis Nr. ${to}`,
  },
  intro: {
    badge: 'NEU',
    /** `kind` is the first item's; it only matters for n = 1. */
    remember: (n: number, kind: Kind) =>
      `Merk dir ${n === 1 ? (kind === 'area' ? 'dieses Gebiet' : 'diese Strasse') : 'diese Strassen'}`,
    title: (n: number) => (n === 1 ? '1 neue Strasse' : `${n} neue Strassen`),
    km: (m: number) => `${dec(m)} km`,
    area: 'Gebiet',
    go: 'Gemerkt – los geht’s',
  },
  summary: {
    practiceDone: 'Fehler korrigiert',
    roundDone: 'Runde fertig',
    score: (right: number, total: number) => `${right} / ${total} richtig`,
    missesBack: 'Fehler kommen in der nächsten Runde wieder.',
    roundTitle: 'Deine Runde – antippen zum Ansehen',
    perfect: 'Alles richtig – stark!',
    fixMisses: (n: number) => `Fehler korrigieren (${n})`,
    newRound: 'Neue Runde',
    done: 'Fertig',
  },
  map: {
    loading: 'Karte lädt …',
    failed: 'Karte konnte nicht laden – Verbindung prüfen.',
    station: 'Feuerwehrmagazin',
  },
  backup: {
    title: 'Fortschritt sichern',
    lineHint: 'Name + PIN',
    close: 'Schliessen',
    hint: 'Mit Name und PIN auf jedem Gerät weiterlernen. Nur du kennst die PIN.',
    name: 'Name',
    pin: 'PIN (4 Ziffern)',
    next: 'Weiter',
    notFound: (name: string) => `Kein Profil «${name}» mit dieser PIN`,
    notFoundHint: 'Neu hier? Dann lege es an. Schon eingerichtet? Dann ist die PIN wohl eine andere.',
    create: 'Neu anlegen',
    changePin: 'PIN ändern',
    welcome: (name: string) => `Willkommen zurück, ${name} – Fortschritt geladen.`,
    status: {
      saving: (name: string) => `${name} · wird gesichert …`,
      saved: (name: string) => `Gesichert als ${name}`,
      offline: (name: string) => `${name} · offline, wird nachgeholt`,
      limited: (name: string) => `${name} · zu viele Anfragen, wird nachgeholt`,
      server: (name: string) => `${name} · Server-Fehler, wird nachgeholt`,
    },
    signOut: 'Abmelden',
    failed: {
      offline: 'Keine Verbindung – später nochmal versuchen.',
      limited: 'Zu viele Versuche – in einer Minute nochmal versuchen.',
      server: 'Server-Fehler – später nochmal versuchen.',
    },
  },
  /** iOS Safari's own labels («Teilen», «Zum Home-Bildschirm») must match the system language. */
  install: {
    title: 'Als App öffnen – mehr Platz für die Karte',
    /** Safari's share icon sits between `before` and `after`. */
    before: 'Tippe in Safari auf Teilen',
    after: 'und dann auf «Zum Home-Bildschirm». Dann fällt die Safari-Leiste weg.',
    dismiss: 'Hinweis ausblenden',
  },
}

export type Messages = typeof de
