import type { ReactNode } from 'react'
import { useFmt } from '../i18n/format'

/** Semantic chart colors (CSS variables resolve inside SVG presentation attributes). */
export const C = {
  accent: 'var(--color-accent)',
  accentSoft: 'var(--color-accent-soft)',
  safe: 'var(--color-safe)',
  watch: 'var(--color-watch)',
  breach: 'var(--color-breach)',
  info: 'var(--color-info)',
  ink: 'var(--color-ink)',
  ink2: 'var(--color-ink-2)',
  ink3: 'var(--color-ink-3)',
  line: 'var(--color-line)',
  surface: 'var(--color-surface)',
  surface3: 'var(--color-surface-3)',
}

export const CAT_COLORS: Record<string, string> = {
  receivables: 'var(--color-accent)',
  retainers: 'var(--color-safe)',
  pipeline: 'var(--color-info)',
  financing: 'var(--color-ink-3)',
  payroll: 'var(--color-ink)',
  vat: 'var(--color-breach)',
  social: 'var(--color-watch)',
  vendors: 'var(--color-ink-2)',
  rent: 'var(--color-info)',
  saas: 'var(--color-accent)',
  capex: 'var(--color-watch)',
  fees: 'var(--color-breach)',
}

/** Same palette as Tailwind background classes, for legend dots in HTML. */
export const CAT_BG: Record<string, string> = {
  receivables: 'bg-accent',
  retainers: 'bg-safe',
  pipeline: 'bg-info',
  financing: 'bg-ink-3',
  payroll: 'bg-ink',
  vat: 'bg-breach',
  social: 'bg-watch',
  vendors: 'bg-ink-2',
  rent: 'bg-info',
  saas: 'bg-accent',
  capex: 'bg-watch',
  fees: 'bg-breach',
}

/**
 * Single helper for RTL charts: time flows right→left in Arabic, the value axis
 * sits on the inline-start side, and tick text uses the active formatter.
 */
export function useChartAxes() {
  const f = useFmt()
  return {
    rtl: f.rtl,
    x: { reversed: f.rtl, tick: { fill: C.ink3, fontSize: 11 }, axisLine: { stroke: C.line }, tickLine: false },
    y: {
      orientation: (f.rtl ? 'right' : 'left') as 'left' | 'right',
      tick: { fill: C.ink3, fontSize: 11 },
      axisLine: false,
      tickLine: false,
      width: 64,
      tickFormatter: (v: number) => f.money(v, { compact: true, bare: true }),
    },
    grid: { stroke: C.line, strokeDasharray: '3 3', vertical: false },
  }
}

export function ChartTooltip({ active, label, rows }: { active?: boolean; label?: ReactNode; rows: { name: ReactNode; value: ReactNode; color?: string }[] }) {
  if (!active) return null
  return (
    <div className="min-w-44 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      {label && <div className="mb-1.5 font-medium text-ink">{label}</div>}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-ink-3">
            {r.color && (
              <svg className="size-2" viewBox="0 0 8 8" aria-hidden>
                <circle cx="4" cy="4" r="4" fill={r.color} />
              </svg>
            )}
            {r.name}
          </span>
          <span className="font-medium text-ink tnum">{r.value}</span>
        </div>
      ))}
    </div>
  )
}

export function Legend({ items }: { items: { label: ReactNode; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-ink-3">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <svg className="h-2 w-4" viewBox="0 0 16 8" aria-hidden>
            <line x1="0" y1="4" x2="16" y2="4" stroke={it.color} strokeWidth="2.5" strokeDasharray={it.dashed ? '3 2' : undefined} />
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  )
}
