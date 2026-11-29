import {
  BadgeCheck,
  Bell,
  Bot,
  Boxes,
  CalendarDays,
  ChartLine,
  ChevronDown,
  Database,
  FlaskConical,
  Gavel,
  GitBranch,
  GraduationCap,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  Monitor,
  Moon,
  Search,
  ScrollText,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Target,
  TriangleAlert,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation } from 'react-router'
import { deterministicRuntime, routeIntent, type AgentReport } from '../agents'
import i18n from '../i18n'
import { useFmt } from '../i18n/format'
import { getBaseline, useDomain, usePrefs, useSim, useUi } from '../store'
import { Drawer, Toaster } from '../ui/overlays'
import { Badge, Button, cn, IconButton, Input, Select, Text } from '../ui/primitives'
import { AgentReportView } from './AgentReport'

type NavItem = { to: string; key: string; icon: ReactNode }
const I = 'size-4'
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'see',
    items: [
      { to: '/', key: 'overview', icon: <LayoutDashboard className={I} /> },
      { to: '/world', key: 'world', icon: <Boxes className={I} /> },
      { to: '/cash-now', key: 'cash_now', icon: <CalendarDays className={I} /> },
    ],
  },
  {
    group: 'understand',
    items: [
      { to: '/cash-ahead', key: 'cash_ahead', icon: <ChartLine className={I} /> },
      { to: '/drivers', key: 'drivers', icon: <GitBranch className={I} /> },
      { to: '/risks', key: 'risks', icon: <ShieldAlert className={I} /> },
    ],
  },
  {
    group: 'simulate',
    items: [
      { to: '/simulate', key: 'simulate', icon: <FlaskConical className={I} /> },
      { to: '/optimize', key: 'optimize', icon: <Target className={I} /> },
    ],
  },
  {
    group: 'execute',
    items: [
      { to: '/decisions', key: 'decisions', icon: <Gavel className={I} /> },
      { to: '/actions', key: 'actions', icon: <Zap className={I} /> },
      { to: '/outcomes', key: 'outcomes', icon: <BadgeCheck className={I} /> },
      { to: '/learning', key: 'learning', icon: <GraduationCap className={I} /> },
    ],
  },
  {
    group: 'system',
    items: [
      { to: '/agents', key: 'agents', icon: <Bot className={I} /> },
      { to: '/audit', key: 'audit', icon: <ScrollText className={I} /> },
      { to: '/data', key: 'data', icon: <Database className={I} /> },
      { to: '/settings', key: 'settings', icon: <Settings className={I} /> },
    ],
  },
]

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 28 28" className="size-7" aria-hidden>
        <path d="M14 2 25 8.5v11L14 26 3 19.5v-11Z" fill="var(--color-accent)" />
        <path d="M14 2 25 8.5 14 15 3 8.5Z" fill="var(--color-accent-strong)" opacity=".55" />
        <path d="M14 15v11" stroke="var(--color-on-accent)" strokeWidth="1.4" opacity=".7" />
        <path d="M8.5 11.7 14 15l5.5-3.3" stroke="var(--color-on-accent)" strokeWidth="1.4" fill="none" />
      </svg>
      <span className="text-[0.95rem] font-semibold tracking-tight text-ink">Thirvive</span>
    </span>
  )
}

function Rail({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation()
  const state = useDomain((d) => d.state)
  const b = getBaseline(state)
  const pending = state.actions.filter((a) => a.status === 'pending_approval').length
  const breaches = b.risks.filter((r) => r.severity === 'breach').length
  const counts: Record<string, ReactNode> = {
    risks: breaches ? <Badge tone="breach">{breaches}</Badge> : null,
    actions: pending ? <Badge tone="watch">{pending}</Badge> : null,
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-5">
        <Logo />
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="mb-1 px-2 text-2xs font-semibold uppercase tracking-[0.12em] text-ink-3">{t(`nav.group.${g.group}`)}</p>
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <li key={it.to}>
                  <NavLink
                    to={it.to}
                    end={it.to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) => cn('flex h-8 items-center gap-2.5 rounded-control px-2 text-sm transition-colors', isActive ? 'bg-surface font-medium text-ink shadow-card' : 'text-ink-2 hover:bg-surface/60 hover:text-ink')}
                  >
                    <span className="text-ink-3">{it.icon}</span>
                    <span className="flex-1 truncate">{t(`nav.${it.key}`)}</span>
                    {counts[it.key]}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-line px-5 py-3">
        <p className="text-2xs text-ink-3">{t('shell.engine_note')}</p>
      </div>
    </div>
  )
}

function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return { open, setOpen, ref }
}

const popCls = 'absolute top-[calc(100%+0.5rem)] z-50 rounded-xl border border-line bg-surface p-1.5 shadow-pop'

function ModuleMenu() {
  const { t } = useTranslation()
  const location = useLocation()
  const { open, setOpen, ref } = usePopover()
  const all = NAV.flatMap((g) => g.items)
  const current = all.find((it) => (it.to === '/' ? location.pathname === '/' : location.pathname.startsWith(it.to))) ?? all[0]
  useEffect(() => setOpen(false), [location.pathname, setOpen])
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className={cn('flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors', open ? 'border-accent/40 bg-accent-soft text-accent' : 'border-line bg-surface text-ink hover:border-line-strong')}
      >
        <LayoutGrid className="size-4 text-accent" />
        <span className="hidden xl:inline">{t(`nav.${current.key}`)}</span>
        <ChevronDown className="size-3.5 text-ink-3" />
      </button>
      {open && (
        <div className={cn(popCls, 'start-0 grid w-[46rem] grid-cols-5 gap-1 p-3')} role="menu">
          {NAV.map((g, gi) => (
            <div key={g.group} className="min-w-0">
              <p className="mb-1.5 flex items-center gap-1.5 px-2 text-2xs font-semibold uppercase tracking-wider text-ink-3">
                <span className="flex size-4 items-center justify-center rounded bg-accent-soft text-[0.6rem] text-accent">{gi + 1}</span>
                {t(`nav.group.${g.group}`)}
              </p>
              {g.items.map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.to === '/'}
                  role="menuitem"
                  className={({ isActive }) => cn('flex h-9 items-center gap-2 rounded-lg px-2 text-xs transition-colors', isActive ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:bg-surface-2 hover:text-ink')}
                >
                  {it.icon}
                  <span className="truncate">{t(`nav.${it.key}`)}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ScenarioSwitcher() {
  const { t } = useTranslation()
  const f = useFmt()
  const state = useDomain((d) => d.state)
  const viewScenarioId = useSim((s) => s.viewScenarioId)
  const setSim = useSim((s) => s.set)
  const { open, setOpen, ref } = usePopover()
  const ent = state.dataset.entity
  const sc = state.scenarios.find((s) => s.id === viewScenarioId)
  const options = [{ id: '', name: t('shell.baseline') }, ...state.scenarios.map((s) => ({ id: s.id, name: s.name }))]
  return (
    <div ref={ref} className="relative hidden xl:block">
      <div className="flex h-11 items-center rounded-lg border border-line bg-surface">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex h-full min-w-0 items-center gap-2.5 ps-1.5 pe-3 text-start" aria-expanded={open} aria-label={t('shell.scenario')}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-2xs font-bold text-on-accent">N&I</span>
          <span className="min-w-0">
            <span className="block max-w-44 truncate text-xs font-semibold text-ink">{f.locale === 'ar' ? ent.nameAr : ent.name}</span>
            <span className="block max-w-44 truncate text-2xs text-ink-3">
              {sc ? sc.name : t('shell.baseline')} · {t('cw.staff', { n: ent.staff })}
            </span>
          </span>
        </button>
        <span className="h-6 w-px bg-line" />
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex h-full items-center px-2.5 text-ink-3 hover:text-ink" aria-label={t('cw.scenarios')}>
          <ChevronDown className="size-4" />
        </button>
      </div>
      {open && (
        <div className={cn(popCls, 'end-0 w-72')} role="menu">
          <p className="px-2.5 pb-1 pt-1.5 text-2xs font-semibold uppercase tracking-wider text-ink-3">{t('cw.scenarios')}</p>
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="menuitemradio"
              aria-checked={(viewScenarioId ?? '') === o.id}
              onClick={() => {
                setSim({ viewScenarioId: o.id || null })
                setOpen(false)
              }}
              className={cn('flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-start text-xs', (viewScenarioId ?? '') === o.id ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:bg-surface-2')}
            >
              <span className="flex-1 truncate">{o.name}</span>
              {o.id ? <Badge tone="info">{t('cw.prov.simulated')}</Badge> : <Badge tone="neutral">{t('cw.forecast_sub')}</Badge>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { t } = useTranslation()
  const f = useFmt()
  const prefs = usePrefs()
  const ui = useUi()
  const personas = useDomain((d) => d.state.dataset.personas)
  const { open, setOpen, ref } = usePopover()
  const me = personas.find((p) => p.id === prefs.personaId) ?? personas[0]
  const nm = (p: (typeof personas)[number]) => (f.locale === 'ar' ? p.nameAr : p.name)
  const initials = (p: (typeof personas)[number]) =>
    nm(p)
      .split(' ')
      .map((x) => x[0])
      .slice(0, 2)
      .join('')
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" className="flex h-11 items-center gap-2.5 rounded-lg ps-1 pe-2 hover:bg-surface-2">
        <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent ring-2 ring-surface">{me ? initials(me) : '?'}</span>
        <span className="hidden text-start md:block">
          <span className="block text-xs font-semibold text-ink">{me ? nm(me) : ''}</span>
          <span className="block text-2xs text-ink-3">{me ? t(`role.${me.role}`) : ''}</span>
        </span>
        <ChevronDown className="size-3.5 text-ink-3" />
      </button>
      {open && (
        <div className={cn(popCls, 'end-0 w-72')} role="menu">
          <p className="px-2.5 pb-1 pt-1.5 text-2xs font-semibold uppercase tracking-wider text-ink-3">{t('shell.persona')}</p>
          {personas.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={p.id === prefs.personaId}
              onClick={() => prefs.set({ personaId: p.id })}
              className={cn('flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-start text-xs', p.id === prefs.personaId ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-surface-2')}
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-2xs font-semibold text-ink-2">{initials(p)}</span>
              <span className="flex-1 font-medium">{nm(p)}</span>
              <span className="text-2xs text-ink-3">{t(`role.${p.role}`)}</span>
            </button>
          ))}
          <div className="my-1.5 h-px bg-line" />
          <p className="px-2.5 pb-1 pt-1 text-2xs font-semibold uppercase tracking-wider text-ink-3">{t('cw.preferences')}</p>
          <div className="flex items-center justify-between px-2.5 py-1.5 text-xs text-ink-2">
            <span>{t('cw.theme')}</span>
            <div className="flex rounded-lg bg-surface-2 p-0.5">
              {(
                [
                  ['light', Sun],
                  ['dark', Moon],
                  ['system', Monitor],
                ] as const
              ).map(([k, Ico]) => (
                <button
                  key={k}
                  type="button"
                  aria-label={t(`shell.theme_${k}`)}
                  aria-pressed={prefs.theme === k}
                  onClick={() => prefs.set({ theme: k })}
                  className={cn('flex size-7 items-center justify-center rounded-md', prefs.theme === k ? 'bg-surface text-accent shadow-card' : 'text-ink-3 hover:text-ink')}
                >
                  <Ico className="size-3.5" />
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between px-2.5 py-1.5 text-xs text-ink-2">
            <span>{t('shell.language')}</span>
            <div className="flex rounded-lg bg-surface-2 p-0.5">
              {(['en', 'ar'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={prefs.locale === l}
                  onClick={() => prefs.set({ locale: l })}
                  className={cn('h-7 rounded-md px-2.5 text-2xs font-semibold', prefs.locale === l ? 'bg-surface text-accent shadow-card' : 'text-ink-3 hover:text-ink')}
                >
                  {l === 'en' ? 'EN' : 'ع'}
                </button>
              ))}
            </div>
          </div>
          <button type="button" onClick={() => prefs.set({ sound: !prefs.sound })} className="flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-xs text-ink-2 hover:bg-surface-2">
            <span>{t('cw.sound')}</span>
            {prefs.sound ? <Volume2 className="size-4 text-accent" /> : <VolumeX className="size-4 text-ink-3" />}
          </button>
          <div className="my-1.5 h-px bg-line" />
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              ui.set({ askOpen: true })
            }}
            className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-accent hover:bg-accent-soft"
          >
            <Sparkles className="size-4" />
            {t('shell.ask')}
          </button>
          <NavLink to="/settings" onClick={() => setOpen(false)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-xs text-ink-2 hover:bg-surface-2">
            <Settings className="size-4" />
            {t('nav.settings')}
          </NavLink>
        </div>
      )}
    </div>
  )
}

function TopBar() {
  const { t } = useTranslation()
  const f = useFmt()
  const state = useDomain((d) => d.state)
  const ui = useUi()
  const ent = state.dataset.entity
  const breaches = getBaseline(state).risks.filter((r) => r.severity === 'breach').length
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !el.isContentEditable) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-surface/95 backdrop-blur">
      <div className="flex h-16 items-center gap-3 px-4 lg:px-5">
        <IconButton label={t('shell.menu')} className="lg:hidden" onClick={() => ui.set({ navOpen: true })}>
          <Menu className="size-4" />
        </IconButton>
        <NavLink to="/" className="me-2 shrink-0" aria-label="Thirvive">
          <Logo />
        </NavLink>
        <div className="hidden lg:block">
          <ModuleMenu />
        </div>
        <form
          className="relative hidden w-full max-w-sm md:block"
          onSubmit={(e) => {
            e.preventDefault()
            ui.set({ askOpen: true, askQuery: search })
          }}
        >
          <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <Input ref={searchRef} value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 rounded-lg bg-surface ps-10 pe-10 text-xs" placeholder={t('ask.placeholder')} aria-label={t('ask.placeholder')} />
          <kbd className="pointer-events-none absolute end-3 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded border border-line bg-surface-2 font-sans text-2xs text-ink-3">/</kbd>
        </form>
        <div className="ms-auto flex items-center gap-2.5">
          <ScenarioSwitcher />
          <span className="hidden h-9 items-center gap-1.5 rounded-lg bg-surface-2 px-3 text-2xs font-semibold text-ink-2 sm:flex" title={t('shell.as_of', { date: f.date(ent.asOf, 'long') })}>
            <span className="size-1.5 rounded-full bg-watch" />
            {t('cw.demo')} · {f.date(ent.asOf, 'short')}
          </span>
          <NavLink to="/risks" aria-label={t('nav.risks')} className="relative flex size-10 items-center justify-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink">
            <Bell className="size-[1.15rem]" />
            {breaches > 0 && <span className="absolute end-2 top-2 size-2 rounded-full bg-breach ring-2 ring-surface" />}
          </NavLink>
          <span className="hidden h-8 w-px bg-line md:block" />
          <UserMenu />
        </div>
      </div>
    </header>
  )
}

function AskPanel() {
  const { t } = useTranslation()
  const ui = useUi()
  const { state, events } = useDomain()
  const [q, setQ] = useState('')
  const [report, setReport] = useState<AgentReport | null>(null)
  const ask = (question: string) => {
    if (!question.trim()) return
    const agent = routeIntent(question)
    setReport(deterministicRuntime.run(agent, { bundle: getBaseline(state), state, events }))
  }
  useEffect(() => {
    if (ui.askOpen && ui.askQuery) {
      setQ(ui.askQuery)
      ask(ui.askQuery)
      ui.set({ askQuery: '' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.askOpen])
  const suggestions = ['ask.s1', 'ask.s2', 'ask.s3', 'ask.s4']
  return (
    <Drawer open={ui.askOpen} onClose={() => ui.set({ askOpen: false })} title={t('ask.title')} subtitle={t('ask.subtitle')} width="lg">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          ask(q)
        }}
      >
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ask.placeholder')} aria-label={t('ask.placeholder')} />
        <Button type="submit" variant="primary" size="md">
          {t('ask.send')}
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {suggestions.map((s) => (
          <Button
            key={s}
            size="xs"
            variant="quiet"
            onClick={() => {
              setQ(t(s))
              ask(t(s))
            }}
          >
            {t(s)}
          </Button>
        ))}
      </div>
      <div className="mt-6">
        {report ? (
          <>
            <Text tone="faint" size="xs" className="mb-3">
              {t('ask.routed', { agent: t(`agent.${report.agent}.name`) })}
            </Text>
            <AgentReportView report={report} compact />
          </>
        ) : (
          <Text tone="faint" size="xs">
            {t('ask.empty')}
          </Text>
        )}
      </div>
    </Drawer>
  )
}

function IntegrityBanner() {
  const { t } = useTranslation()
  const integrity = useDomain((d) => d.integrity)
  const events = useDomain((d) => d.events)
  const reset = useDomain((d) => d.resetToSeed)
  if (integrity.ok && !integrity.storageCorrupt) return null
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(events, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'thirvive-audit-export.json'
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-breach/30 bg-breach-soft px-6 py-2.5 text-sm text-breach">
      <TriangleAlert className="size-4" />
      <span className="flex-1">{integrity.storageCorrupt ? t('integrity.storage') : t('integrity.chain', { seq: integrity.brokenAt ?? 0 })}</span>
      <Button size="xs" onClick={exportJson}>
        {t('integrity.export')}
      </Button>
      <Button size="xs" variant="danger" onClick={reset}>
        {t('integrity.reset')}
      </Button>
    </div>
  )
}

function usePreferencesEffects() {
  const theme = usePrefs((p) => p.theme)
  const locale = usePrefs((p) => p.locale)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && mq.matches))
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    void i18n.changeLanguage(locale)
    document.documentElement.lang = locale
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
    document.title = locale === 'ar' ? 'ثرايف · ذكاء القرار المالي' : 'Thirvive · Financial Decision Intelligence'
  }, [locale])
}

export default function Shell() {
  usePreferencesEffects()
  const ui = useUi()
  const loc = useLocation()
  const { t } = useTranslation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [loc.pathname])
  const fullBleed = loc.pathname === '/world'
  return (
    <div className="min-h-screen bg-canvas">
      <Drawer open={ui.navOpen} onClose={() => ui.set({ navOpen: false })} title={t('shell.menu')}>
        <Rail onNavigate={() => ui.set({ navOpen: false })} />
      </Drawer>
      <div>
        <IntegrityBanner />
        <TopBar />
        <main className={cn('workspace-bg', fullBleed ? '' : 'min-h-[calc(100dvh-4rem)]')}>
          {fullBleed ? (
            <Outlet />
          ) : (
            <div className="mx-auto max-w-[110rem] px-3 py-3 lg:px-4 lg:py-4">
              <Outlet />
            </div>
          )}
        </main>
      </div>
      <AskPanel />
      <Toaster />
    </div>
  )
}
