import type { ReactNode } from 'react'
import { Check, ChevronRight, Pause, Play } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn, IconButton, Progress } from '../ui/primitives'

/** Floating command-center surface shared by Cash World and every workspace page. */
export const panel = 'pointer-events-auto rounded-xl border border-line/70 bg-surface/95 shadow-panel backdrop-blur'

export function Kpi({ icon, label, value, delta, deltaTone, sub, className }: { icon: ReactNode; label: ReactNode; value: ReactNode; delta?: ReactNode; deltaTone?: 'safe' | 'breach' | 'watch' | 'info'; sub?: ReactNode; className?: string }) {
  return (
    <div className={cn(panel, 'flex min-w-0 items-center gap-3 px-3.5 py-3', className)}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">{icon}</span>
      <div className="min-w-0">
        <p className="truncate text-2xs font-medium text-ink-2">{label}</p>
        <div className="flex items-baseline gap-2">
          <span className="whitespace-nowrap text-lg font-semibold leading-tight tracking-tight text-ink tnum">{value}</span>
          {delta && <span className={cn('whitespace-nowrap text-2xs font-semibold tnum', deltaTone === 'breach' ? 'text-breach' : deltaTone === 'watch' ? 'text-watch' : deltaTone === 'info' ? 'text-info' : 'text-safe')}>{delta}</span>}
        </div>
        {sub && <p className="truncate text-2xs text-ink-3">{sub}</p>}
      </div>
    </div>
  )
}

export function PanelHeader({ icon, eyebrow, title, sub, actions }: { icon: ReactNode; eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 pt-4">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">{icon}</span>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="truncate text-2xs font-semibold uppercase tracking-wider text-accent">{eyebrow}</p>}
        <p className="truncate text-base font-semibold leading-snug text-ink">{title}</p>
        {sub && <p className="truncate text-2xs text-ink-3">{sub}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-1">{actions}</div>}
    </div>
  )
}

export function Tile({ label, value, of, bar, tone = 'accent' }: { label: ReactNode; value: ReactNode; of?: ReactNode; bar?: number; tone?: 'accent' | 'safe' | 'watch' | 'breach' }) {
  return (
    <div className="rounded-lg bg-surface-2 px-3 py-2.5">
      <p className="text-2xs text-ink-3">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-ink tnum">
        {value}
        {of && <span className="ms-1 text-2xs font-normal text-ink-3">{of}</span>}
      </p>
      {bar !== undefined && <Progress value={Math.max(0, Math.min(100, bar))} tone={tone} className="mt-1.5 h-1" />}
    </div>
  )
}

export function KVRow({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-xs">
      <span className="shrink-0 text-ink-3">{k}</span>
      <span className="min-w-0 text-end font-medium text-ink">{v}</span>
    </div>
  )
}

export interface Step {
  key: string
  label: string
  sub?: string
  breach?: boolean
}

/** The persistent operational timeline: numbered steps, completed steps ticked, breaches in red. */
export function StepTimeline({ steps, current, onSelect, minStep = '2.5rem' }: { steps: Step[]; current: number; onSelect: (i: number) => void; minStep?: string }) {
  return (
    <ol className="flex min-w-0 flex-1 items-start overflow-x-auto pb-1">
      {steps.map((s, i) => {
        const past = i < current
        const cur = i === current
        return (
          <li key={s.key} className="relative flex flex-1 flex-col items-center" style={{ minWidth: minStep }}>
            {i > 0 && <span className={cn('absolute end-1/2 top-3.5 h-0.5 w-full -translate-y-1/2', i <= current ? 'bg-accent' : 'bg-line-strong')} />}
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-label={`${s.label}${s.sub ? ` · ${s.sub}` : ''}`}
              aria-current={cur ? 'step' : undefined}
              className={cn(
                'relative z-10 flex size-7 items-center justify-center rounded-full border text-2xs font-semibold transition-all',
                cur && (s.breach ? 'border-breach bg-breach text-on-accent ring-4 ring-breach/20' : 'border-accent bg-accent text-on-accent ring-4 ring-accent/20'),
                past && (s.breach ? 'border-breach bg-breach text-on-accent' : 'border-accent bg-accent text-on-accent'),
                !cur && !past && (s.breach ? 'border-breach bg-breach-soft text-breach' : 'border-line-strong bg-surface text-ink-3 hover:border-accent'),
              )}
            >
              {past && !s.breach ? <Check className="size-3.5" /> : i + 1}
            </button>
            <span className={cn('mt-1.5 whitespace-nowrap text-2xs font-medium', cur ? 'text-ink' : 'text-ink-2')}>{s.label}</span>
            {s.sub && <span className="whitespace-nowrap text-2xs text-ink-3 tnum">{s.sub}</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** Timeline panel: header with play control, the stepper, and an optional event card on the side. */
export function TimelinePanel({
  icon,
  title,
  meta,
  playing,
  onPlay,
  children,
  aside,
  className,
}: {
  icon: ReactNode
  title: ReactNode
  meta?: ReactNode
  playing?: boolean
  onPlay?: () => void
  children: ReactNode
  aside?: ReactNode
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <section className={cn(panel, 'min-w-0 p-4', className)}>
      <div className="flex items-center gap-3">
        <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent">{icon}</span>
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {onPlay && (
          <IconButton label={playing ? t('world.pause') : t('world.play')} active={playing} onClick={onPlay}>
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </IconButton>
        )}
        {meta && <span className="ms-auto truncate text-2xs text-ink-3">{meta}</span>}
      </div>
      <div className="mt-3 flex flex-col gap-4 xl:flex-row xl:items-center">
        {children}
        {aside}
      </div>
    </section>
  )
}

export function EventCard({ icon, tone, title, body, meta, onClick }: { icon: ReactNode; tone: 'breach' | 'safe' | 'watch' | 'accent'; title: ReactNode; body: ReactNode; meta?: ReactNode; onClick?: () => void }) {
  const soft = { breach: 'bg-breach-soft text-breach', safe: 'bg-safe-soft text-safe', watch: 'bg-watch-soft text-watch', accent: 'bg-accent-soft text-accent' }[tone]
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className={cn('flex w-full shrink-0 items-center gap-3 rounded-lg bg-surface-2 p-3 text-start transition-colors xl:w-64', onClick && 'hover:bg-surface-3')}>
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', soft)}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-xs font-semibold', tone === 'breach' ? 'text-breach' : 'text-ink')}>{title}</span>
        <span className="mt-0.5 block truncate text-2xs text-ink-2">{body}</span>
        {meta && <span className="block truncate text-2xs text-ink-3">{meta}</span>}
      </span>
      {onClick && <ChevronRight className="size-4 shrink-0 text-ink-3 rtl:rotate-180" />}
    </button>
  )
}
