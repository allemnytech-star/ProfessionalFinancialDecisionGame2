import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { buildSeed } from '../data/seed/nileInk'
import type { Actor, AuditEvent, DomainEvent, DomainState, Lever, Scenario } from '../domain/types'
import { computeBundle, type EngineBundle, type MonteCarloResult, type OptimizeResult } from '../engine'
import { makeEvent, rebuild, resultHashOf, verifyChain, type ChainCheck } from '../governance/audit'
import { committedLevers, reduce } from '../governance/policy'

export const SEED = buildSeed()
const AUDIT_KEY = 'thirvive.audit.v1'

function loadEvents(): { events: AuditEvent[]; corrupt: boolean } {
  try {
    const raw = localStorage.getItem(AUDIT_KEY)
    if (!raw) return { events: [], corrupt: false }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return { events: [], corrupt: true }
    return { events: parsed as AuditEvent[], corrupt: false }
  } catch {
    return { events: [], corrupt: true }
  }
}

function storeEvents(events: AuditEvent[] | null): boolean {
  try {
    if (events) localStorage.setItem(AUDIT_KEY, JSON.stringify(events))
    else localStorage.removeItem(AUDIT_KEY)
    return true
  } catch {
    return false
  }
}

function safeRebuild(events: AuditEvent[]): DomainState {
  try {
    return rebuild(SEED, events)
  } catch {
    return rebuild(SEED, [])
  }
}

interface DomainStore {
  events: AuditEvent[]
  state: DomainState
  integrity: ChainCheck & { storageCorrupt: boolean }
  dispatch: (e: DomainEvent, actor: Actor) => AuditEvent
  resetToSeed: () => void
  /** Testing aid for the demo: corrupt one stored event to show tamper detection. */
  tamper: () => void
}

const initial = loadEvents()

export const useDomain = create<DomainStore>((set, get) => ({
  events: initial.events,
  state: safeRebuild(initial.events),
  integrity: { ...verifyChain(initial.events), storageCorrupt: initial.corrupt },
  dispatch: (payload, actor) => {
    const { events, state } = get()
    const next = reduce(state, payload)
    const ev = makeEvent(events[events.length - 1], payload, actor, Date.now(), resultHashOf(next))
    const nextEvents = [...events, ev]
    const stored = storeEvents(nextEvents)
    set({
      events: nextEvents,
      state: next,
      integrity: { ...verifyChain(nextEvents), storageCorrupt: !stored },
    })
    return ev
  },
  resetToSeed: () => {
    const stored = storeEvents(null)
    set({ events: [], state: rebuild(SEED, []), integrity: { ok: true, brokenAt: null, reason: null, storageCorrupt: !stored } })
  },
  tamper: () => {
    const { events } = get()
    if (!events.length) return
    const forged = events.map((e, i) => (i === 0 ? { ...e, ts: e.ts + 1 } : e))
    const stored = storeEvents(forged)
    set({ events: forged, integrity: { ...verifyChain(forged), storageCorrupt: !stored } })
  },
}))

// ---------------------------------------------------------------------------
// Engine selectors (memoized outside React so every view shares one result)

const baselineCache = new WeakMap<DomainState, EngineBundle>()
export function getBaseline(s: DomainState): EngineBundle {
  let b = baselineCache.get(s)
  if (!b) {
    b = computeBundle(s.dataset, committedLevers(s))
    baselineCache.set(s, b)
  }
  return b
}

const scenarioCache = new Map<string, { state: DomainState; bundle: EngineBundle }>()
export function getScenarioBundle(s: DomainState, levers: Lever[]): EngineBundle {
  if (!levers.length) return getBaseline(s)
  const key = JSON.stringify(levers)
  const hit = scenarioCache.get(key)
  if (hit && hit.state === s) return hit.bundle
  const bundle = computeBundle(s.dataset, [...committedLevers(s), ...levers])
  if (scenarioCache.size > 24) scenarioCache.clear()
  scenarioCache.set(key, { state: s, bundle })
  return bundle
}

export const useDomainState = () => useDomain((d) => d.state)
export const useBaseline = () => getBaseline(useDomain((d) => d.state))

// ---------------------------------------------------------------------------
// Preferences

export type ThemePref = 'system' | 'light' | 'dark'
export type Locale = 'en' | 'ar'

interface Prefs {
  theme: ThemePref
  locale: Locale
  digits: 'latn' | 'arab'
  sound: boolean
  personaId: string
  failNextExecution: boolean
  set: (p: Partial<Omit<Prefs, 'set'>>) => void
}

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      theme: 'system',
      locale: 'en',
      digits: 'latn',
      sound: false,
      personaId: 'p-omar',
      failNextExecution: false,
      set: (p) => set(p),
    }),
    { name: 'thirvive.prefs.v1', storage: createJSONStorage(() => localStorage) },
  ),
)

export function usePersona() {
  const id = usePrefs((p) => p.personaId)
  return SEED.personas.find((p) => p.id === id) ?? SEED.personas[1]
}

export function actorOf(personaId: string): Actor {
  return { type: 'user', id: personaId }
}

// ---------------------------------------------------------------------------
// Simulator workspace (draft, not audited until saved)

interface SimStore {
  draft: Lever[]
  name: string
  seed: number
  runs: number
  compareId: string | null
  /** scenario shown as overlay in Cash Now / Cash World */
  viewScenarioId: string | null
  mc: { baseline: MonteCarloResult | null; scenario: MonteCarloResult | null; key: string } | null
  opt: OptimizeResult | null
  set: (p: Partial<Omit<SimStore, 'set' | 'addLever' | 'removeLever' | 'updateLever' | 'loadScenario'>>) => void
  addLever: (l: Lever) => void
  removeLever: (id: string) => void
  updateLever: (l: Lever) => void
  loadScenario: (s: Scenario) => void
}

export const useSim = create<SimStore>()(
  persist(
    (set) => ({
      draft: [],
      name: '',
      seed: 42,
      runs: 1000,
      compareId: null,
      viewScenarioId: null,
      mc: null,
      opt: null,
      set: (p) => set(p),
      addLever: (l) => set((s) => ({ draft: [...s.draft.filter((x) => x.id !== l.id), l] })),
      removeLever: (id) => set((s) => ({ draft: s.draft.filter((x) => x.id !== id) })),
      updateLever: (l) => set((s) => ({ draft: s.draft.map((x) => (x.id === l.id ? l : x)) })),
      loadScenario: (sc) => set({ draft: sc.levers, name: sc.name, seed: sc.seed }),
    }),
    {
      name: 'thirvive.sim.v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ draft: s.draft, name: s.name, seed: s.seed, runs: s.runs, compareId: s.compareId, viewScenarioId: s.viewScenarioId }),
    },
  ),
)

// ---------------------------------------------------------------------------
// Toasts + UI

export interface Toast {
  id: number
  tone: 'neutral' | 'safe' | 'watch' | 'breach'
  title: string
  body?: string
}

interface UiStore {
  toasts: Toast[]
  askOpen: boolean
  askQuery: string
  navOpen: boolean
  toast: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
  set: (p: Partial<Pick<UiStore, 'askOpen' | 'askQuery' | 'navOpen'>>) => void
}

let toastId = 1
export const useUi = create<UiStore>((set) => ({
  toasts: [],
  askOpen: false,
  askQuery: '',
  navOpen: false,
  toast: (t) => {
    const id = toastId++
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 4200)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
  set: (p) => set(p),
}))
