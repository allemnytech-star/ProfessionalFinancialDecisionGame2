import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { BadgeCheck, Bot, Boxes, CalendarDays, ChartLine, Database, FlaskConical, Gavel, GitBranch, GraduationCap, LayoutDashboard, ScrollText, Settings, ShieldAlert, Target, Zap } from 'lucide-react'
import { cn } from '../ui/primitives'

export type Stage = 'see' | 'understand' | 'simulate' | 'decide' | 'act' | 'verify' | 'learn'
export const STAGES: Stage[] = ['see', 'understand', 'simulate', 'decide', 'act', 'verify', 'learn']
const STAGE_HOME: Record<Stage, string> = {
  see: '/world',
  understand: '/risks',
  simulate: '/simulate',
  decide: '/decisions',
  act: '/actions',
  verify: '/outcomes',
  learn: '/learning',
}

export const ROUTE_STAGES: Record<string, Stage[]> = {
  '/': ['see'],
  '/world': ['see', 'understand'],
  '/cash-now': ['see', 'understand'],
  '/cash-ahead': ['understand'],
  '/drivers': ['understand'],
  '/risks': ['understand'],
  '/simulate': ['simulate'],
  '/optimize': ['simulate', 'decide'],
  '/decisions': ['decide'],
  '/actions': ['act'],
  '/outcomes': ['verify'],
  '/learning': ['learn'],
}

export function LoopIndicator({ compact }: { compact?: boolean }) {
  const { t } = useTranslation()
  const loc = useLocation()
  const nav = useNavigate()
  const active = ROUTE_STAGES[loc.pathname] ?? []
  return (
    <nav aria-label={t('loop.label')} className="flex items-center">
      {STAGES.map((s, i) => {
        const on = active.includes(s)
        return (
          <div key={s} className="flex items-center">
            {i > 0 && <span className={cn('h-px w-3 xl:w-5', on || active.includes(STAGES[i - 1]) ? 'bg-accent' : 'bg-line-strong')} aria-hidden />}
            <button
              type="button"
              onClick={() => nav(STAGE_HOME[s])}
              aria-current={on ? 'step' : undefined}
              className={cn('inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-2xs font-semibold uppercase tracking-wider transition-colors', on ? 'bg-accent text-on-accent' : 'text-ink-3 hover:bg-surface-2 hover:text-ink')}
            >
              <span className={cn('size-1.5 rounded-full', on ? 'bg-on-accent' : 'bg-line-strong')} />
              {!compact && t(`loop.${s}`)}
            </button>
          </div>
        )
      })}
    </nav>
  )
}

export function StageChips({ stages }: { stages: Stage[] }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-1">
      {stages.map((s) => (
        <span key={s} className="rounded-full bg-accent-soft px-2 py-0.5 text-2xs font-semibold uppercase tracking-wider text-accent">
          {t(`loop.${s}`)}
        </span>
      ))}
    </div>
  )
}

const ROUTE_ICON: Record<string, typeof Boxes> = {
  '/': LayoutDashboard,
  '/world': Boxes,
  '/cash-now': CalendarDays,
  '/cash-ahead': ChartLine,
  '/drivers': GitBranch,
  '/risks': ShieldAlert,
  '/simulate': FlaskConical,
  '/optimize': Target,
  '/decisions': Gavel,
  '/actions': Zap,
  '/outcomes': BadgeCheck,
  '/learning': GraduationCap,
  '/agents': Bot,
  '/audit': ScrollText,
  '/data': Database,
  '/settings': Settings,
}

/** Compact SEE → LEARN stepper; the page's own stages are lit. */
export function LoopStepper({ active }: { active: Stage[] }) {
  const { t } = useTranslation()
  const nav = useNavigate()
  return (
    <nav aria-label={t('loop.label')} className="flex items-start">
      {STAGES.map((s, i) => {
        const on = active.includes(s)
        return (
          <div key={s} className="relative flex w-[4.75rem] flex-col items-center">
            {i > 0 && <span className={cn('absolute end-1/2 top-3 h-0.5 w-full -translate-y-1/2', on && active.includes(STAGES[i - 1]) ? 'bg-accent' : 'bg-line')} aria-hidden />}
            <button
              type="button"
              onClick={() => nav(STAGE_HOME[s])}
              aria-current={on ? 'step' : undefined}
              aria-label={t(`loop.${s}`)}
              className={cn(
                'relative z-10 flex size-6 items-center justify-center rounded-full border text-2xs font-semibold transition-colors',
                on ? 'border-accent bg-accent text-on-accent ring-4 ring-accent/15' : 'border-line-strong bg-surface text-ink-3 hover:border-accent hover:text-accent',
              )}
            >
              {i + 1}
            </button>
            <span className={cn('mt-1 text-2xs', on ? 'font-semibold text-accent' : 'text-ink-3')}>{t(`loop.${s}`)}</span>
          </div>
        )
      })}
    </nav>
  )
}

export function PageHeader({ title, subtitle, actions, stages }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; stages?: Stage[] }) {
  const { t } = useTranslation()
  const loc = useLocation()
  const Icon = ROUTE_ICON[loc.pathname] ?? LayoutDashboard
  const active = stages ?? ROUTE_STAGES[loc.pathname] ?? []
  return (
    <header className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-line/70 bg-surface/95 px-4 py-3 shadow-panel backdrop-blur">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-2xs font-semibold uppercase tracking-wider text-accent">{active.length ? active.map((s) => t(`loop.${s}`)).join(' · ') : t('nav.group.system')}</p>
          <h1 className="truncate text-lg font-semibold leading-snug tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="max-w-3xl truncate text-xs text-ink-3">{subtitle}</p>}
        </div>
      </div>
      {active.length > 0 && (
        <div className="hidden xl:block">
          <LoopStepper active={active} />
        </div>
      )}
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
