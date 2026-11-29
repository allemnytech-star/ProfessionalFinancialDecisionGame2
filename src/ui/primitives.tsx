import { forwardRef, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { useFmt } from '../i18n/format'

export const cn = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ')

// ---------------------------------------------------------------------------
// Typography

type HeadingLevel = 1 | 2 | 3 | 4
const headingCls: Record<HeadingLevel, string> = {
  1: 'text-2xl font-semibold tracking-tight text-ink',
  2: 'text-lg font-semibold tracking-tight text-ink',
  3: 'text-sm font-semibold text-ink',
  4: 'text-xs font-semibold uppercase tracking-wider text-ink-3',
}

export function Heading({ level = 2, className, children }: { level?: HeadingLevel; className?: string; children: ReactNode }) {
  const Tag = `h${level}` as 'h1'
  return <Tag className={cn(headingCls[level], className)}>{children}</Tag>
}

export function Text({ tone = 'default', size = 'sm', className, children }: { tone?: 'default' | 'muted' | 'faint' | 'safe' | 'watch' | 'breach' | 'accent'; size?: 'xs' | 'sm' | 'base' | '2xs'; className?: string; children: ReactNode }) {
  const tones = { default: 'text-ink', muted: 'text-ink-2', faint: 'text-ink-3', safe: 'text-safe', watch: 'text-watch', breach: 'text-breach', accent: 'text-accent' }
  const sizes = { '2xs': 'text-2xs', xs: 'text-xs', sm: 'text-sm', base: 'text-base' }
  return <p className={cn(tones[tone], sizes[size], 'leading-relaxed', className)}>{children}</p>
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('text-2xs font-semibold uppercase tracking-[0.12em] text-ink-3', className)}>{children}</span>
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('font-mono text-xs tnum', className)}>{children}</span>
}

/** Money: compact by default with the exact value on hover. */
export function Money({ value, compact = true, currency, sign, className, tone }: { value: number; compact?: boolean; currency?: 'EGP' | 'USD'; sign?: boolean; className?: string; tone?: 'auto' }) {
  const f = useFmt()
  const toneCls = tone === 'auto' ? (value < 0 ? 'text-breach' : value > 0 ? 'text-safe' : '') : ''
  return (
    <span className={cn('tnum whitespace-nowrap', toneCls, className)} title={f.money(value, { currency, sign })}>
      {f.money(value, { compact, currency, sign })}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Buttons

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet'
type Size = 'xs' | 'sm' | 'md'

const variantCls: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-strong shadow-card',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-surface-2',
  ghost: 'text-ink-2 hover:text-ink hover:bg-surface-2',
  danger: 'bg-breach text-on-accent hover:opacity-90',
  quiet: 'bg-surface-2 text-ink hover:bg-surface-3',
}
const sizeCls: Record<Size, string> = {
  xs: 'h-7 px-2.5 text-xs gap-1.5',
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  icon?: ReactNode
  iconEnd?: ReactNode
  to?: string
  loading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = 'secondary', size = 'sm', icon, iconEnd, to, loading, className, children, disabled, ...rest }, ref) {
  const cls = cn('inline-flex shrink-0 items-center justify-center rounded-control font-medium transition-colors duration-150 select-none', 'disabled:pointer-events-none disabled:opacity-45', variantCls[variant], sizeCls[size], className)
  const inner = (
    <>
      {loading ? <Spinner /> : icon}
      {children}
      {iconEnd}
    </>
  )
  if (to)
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    )
  return (
    <button ref={ref} type="button" className={cls} disabled={disabled || loading} {...rest}>
      {inner}
    </button>
  )
})

export function IconButton({ label, children, active, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('inline-flex size-8 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink', active && 'bg-accent-soft text-accent', className)}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block size-3.5 animate-spin rounded-full border-2 border-current border-e-transparent', className)} aria-hidden />
}

// ---------------------------------------------------------------------------
// Surfaces

export function Card({ className, children, padded = true, tone }: { className?: string; children: ReactNode; padded?: boolean; tone?: 'breach' | 'watch' | 'safe' | 'accent' }) {
  const toneCls = { breach: 'border-breach/40', watch: 'border-watch/40', safe: 'border-safe/40', accent: 'border-accent/40' }
  return <section className={cn('rounded-xl border border-line/70 bg-surface/95 shadow-panel backdrop-blur', padded && 'p-5', tone && toneCls[tone], className)}>{children}</section>
}

export function CardHeader({ title, subtitle, actions, eyebrow, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        {eyebrow && <Eyebrow className="mb-1 block">{eyebrow}</Eyebrow>}
        <Heading level={3}>{title}</Heading>
        {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export type Tone = 'neutral' | 'accent' | 'safe' | 'watch' | 'breach' | 'info'
const badgeCls: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-2 border-line',
  accent: 'bg-accent-soft text-accent border-accent/25',
  safe: 'bg-safe-soft text-safe border-safe/25',
  watch: 'bg-watch-soft text-watch border-watch/30',
  breach: 'bg-breach-soft text-breach border-breach/25',
  info: 'bg-info-soft text-info border-info/25',
}

export function Badge({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-2xs font-medium whitespace-nowrap', badgeCls[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Stat({ label, value, sub, tone, icon, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'safe' | 'watch' | 'breach' | 'accent'; icon?: ReactNode; className?: string }) {
  const toneCls = { safe: 'text-safe', watch: 'text-watch', breach: 'text-breach', accent: 'text-accent' }
  const tileCls = { safe: 'bg-safe-soft text-safe', watch: 'bg-watch-soft text-watch', breach: 'bg-breach-soft text-breach', accent: 'bg-accent-soft text-accent' }
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg [&>svg]:size-5', tone ? tileCls[tone] : 'bg-accent-soft text-accent')} aria-hidden>
        {icon ?? <span className="size-2.5 rounded-sm bg-current" />}
      </span>
      <div className="min-w-0">
        <div className="truncate text-2xs font-medium text-ink-2">{label}</div>
        <div className={cn('truncate text-xl font-semibold leading-tight tracking-tight tnum', tone ? toneCls[tone] : 'text-ink')}>{value}</div>
        {sub && <div className="truncate text-2xs text-ink-3">{sub}</div>}
      </div>
    </div>
  )
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn('border-line', className)} />
}

export function Progress({ value, tone = 'accent', className }: { value: number; tone?: 'accent' | 'safe' | 'watch' | 'breach'; className?: string }) {
  const toneCls = { accent: 'bg-accent', safe: 'bg-safe', watch: 'bg-watch', breach: 'bg-breach' }
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-surface-3', className)} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn('h-full rounded-full transition-[width] duration-300', toneCls[tone])} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line-strong px-6 py-10 text-center">
      {icon && <div className="mb-1 text-ink-3">{icon}</div>}
      <p className="text-sm font-medium text-ink">{title}</p>
      {body && <p className="max-w-sm text-xs text-ink-3">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Tooltip({ content, children, className }: { content: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn('group/tt relative inline-flex', className)}>
      {children}
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute inset-x-0 bottom-full z-50 mx-auto mb-2 w-max max-w-64 rounded-md bg-ink px-2 py-1 text-2xs text-canvas opacity-0 shadow-pop transition-opacity duration-150 group-hover/tt:visible group-hover/tt:opacity-100 group-focus-within/tt:visible group-focus-within/tt:opacity-100"
      >
        {content}
      </span>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Selection controls

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <div role="tablist" className={cn('flex items-center gap-1 border-b border-line', className)}>
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn('-mb-px inline-flex h-9 items-center gap-2 border-b-2 px-3 text-sm transition-colors', value === it.value ? 'border-accent font-medium text-ink' : 'border-transparent text-ink-3 hover:text-ink')}
        >
          {it.label}
          {it.count !== undefined && <span className="rounded-full bg-surface-2 px-1.5 text-2xs text-ink-2 tnum">{it.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, items, size = 'sm', label }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode; icon?: ReactNode }[]; size?: 'xs' | 'sm'; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-control border border-line bg-surface-2 p-0.5">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="radio"
          aria-checked={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-[calc(var(--radius-control)-2px)] font-medium transition-colors',
            size === 'xs' ? 'h-6 px-2 text-2xs' : 'h-7 px-2.5 text-xs',
            value === it.value ? 'bg-surface text-ink shadow-card' : 'text-ink-3 hover:text-ink',
          )}
        >
          {it.icon}
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode }) {
  const id = useId()
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-ink-3">{description}</span>}
      </span>
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cn('relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-accent' : 'bg-surface-3')}>
        <span className={cn('absolute top-0.5 size-4 rounded-full bg-surface shadow-card transition-[inset-inline-start] duration-150', checked ? 'start-[1.125rem]' : 'start-0.5')} />
      </button>
    </label>
  )
}

export function Slider({ value, min, max, step = 1, onChange, label, display, id }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label?: ReactNode; display?: ReactNode; id?: string }) {
  const autoId = useId()
  const fid = id ?? autoId
  return (
    <div>
      {(label || display) && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <label htmlFor={fid} className="text-ink-2">
            {label}
          </label>
          <span className="font-medium text-ink tnum">{display}</span>
        </div>
      )}
      <input id={fid} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-1.5 w-full cursor-pointer accent-[var(--color-accent)]" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Form fields

export function Field({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink-2">
        {label}
      </label>
      {children}
      {hint && <span className="text-2xs text-ink-3">{hint}</span>}
    </div>
  )
}

const controlCls = 'h-9 w-full rounded-control border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-3 transition-colors hover:border-line-strong focus:border-accent focus:outline-none'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(controlCls, className)} {...rest} />
})

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(controlCls, 'cursor-pointer pe-8', className)} {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(controlCls, 'h-auto min-h-20 py-2', className)} {...rest} />
}

// ---------------------------------------------------------------------------
// Table

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  )
}
export function THead({ children }: { children: ReactNode }) {
  return <thead className="border-b border-line text-2xs uppercase tracking-wider text-ink-3">{children}</thead>
}
export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-line">{children}</tbody>
}
export function TR({ children, className, onClick, selected }: { children: ReactNode; className?: string; onClick?: () => void; selected?: boolean }) {
  return (
    <tr onClick={onClick} className={cn('transition-colors', onClick && 'cursor-pointer hover:bg-surface-2', selected && 'bg-accent-soft/60', className)}>
      {children}
    </tr>
  )
}
export function TH({ children, align = 'start', className }: { children?: ReactNode; align?: 'start' | 'end' | 'center'; className?: string }) {
  return <th className={cn('px-3 py-2.5 font-medium whitespace-nowrap', align === 'end' ? 'text-end' : align === 'center' ? 'text-center' : 'text-start', className)}>{children}</th>
}
export function TD({ children, align = 'start', className, colSpan }: { children?: ReactNode; align?: 'start' | 'end' | 'center'; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn('px-3 py-2.5 align-middle', align === 'end' ? 'text-end tnum' : align === 'center' ? 'text-center' : 'text-start', className)}>
      {children}
    </td>
  )
}

// ---------------------------------------------------------------------------
// Key/value list

export function KV({ items, className }: { items: { k: ReactNode; v: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-line text-sm', className)}>
      {items.map((it, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-2">
          <dt className="text-ink-3">{it.k}</dt>
          <dd className="text-end font-medium text-ink tnum">{it.v}</dd>
        </div>
      ))}
    </dl>
  )
}
