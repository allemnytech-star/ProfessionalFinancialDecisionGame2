import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Dices, FlaskConical, Gavel, Plus, Save, Target, Trash2, TriangleAlert } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useCommands } from '../app/commands'
import { leverText, uid } from '../app/labels'
import { RunwayChart } from '../app/widgets'
import type { Dataset, Lever, LeverKind } from '../domain/types'
import { addDays, runScenario } from '../engine'
import { isMainThreadFallback, runMonteCarlo } from '../engine/client'
import { committedLevers } from '../governance/policy'
import { useFmt } from '../i18n/format'
import { playCue } from '../sound'
import { getScenarioBundle, useDomain, useSim } from '../store'
import { C, ChartTooltip, Legend, useChartAxes } from '../ui/charts'
import { Dialog } from '../ui/overlays'
import { Badge, Button, Card, CardHeader, cn, EmptyState, Eyebrow, Field, IconButton, Input, Money, Progress, Select, Slider, Stat, Text } from '../ui/primitives'

const KINDS: LeverKind[] = [
  'collect_early',
  'defer_hire',
  'credit_line',
  'dso_shift',
  'dpo_shift',
  'defer_bill',
  'factoring',
  'pause_vendor',
  'fx_hedge',
  'price_change',
  'new_client',
  'churn',
  'hire',
  'salary_increase',
  'fx_shock',
  'capex',
  'reduce_headcount',
]

export function defaultLever(kind: LeverKind, ds: Dataset): Lever {
  const id = uid('lv')
  const asOf = ds.entity.asOf
  const openInv = ds.invoices.filter((i) => i.status === 'open' && i.issueDate <= asOf).sort((a, b) => b.net - a.net)
  switch (kind) {
    case 'price_change':
      return { id, kind, pct: 5 }
    case 'new_client':
      return {
        id,
        kind,
        monthlyFee: 200_000_00,
        currency: 'EGP',
        startDate: addDays(asOf, 18),
        daysLate: 10,
      }
    case 'churn':
      return {
        id,
        kind,
        clientId: ds.clients[1].id,
        fromDate: addDays(asOf, 18),
      }
    case 'hire':
      return {
        id,
        kind,
        count: 1,
        monthlyGross: 80_000_00,
        startDate: addDays(asOf, 18),
      }
    case 'defer_hire':
      return { id, kind, hireId: ds.plannedHires[0].id, months: 2 }
    case 'salary_increase':
      return { id, kind, pct: 8, fromDate: addDays(asOf, 18) }
    case 'dso_shift':
      return { id, kind, days: -7 }
    case 'dpo_shift':
      return { id, kind, days: 10 }
    case 'fx_shock':
      return { id, kind, pct: 15 }
    case 'capex':
      return { id, kind, amount: 350_000_00, date: addDays(asOf, 30) }
    case 'credit_line':
      return {
        id,
        kind,
        amount: 1_000_000_00,
        drawDate: addDays(asOf, 33),
        ratePct: 24,
        termMonths: 3,
      }
    case 'collect_early':
      return {
        id,
        kind,
        invoiceIds: openInv.slice(0, 2).map((i) => i.id),
        discountPct: 2,
        date: addDays(asOf, 36),
      }
    case 'factoring':
      return {
        id,
        kind,
        invoiceIds: openInv.slice(0, 2).map((i) => i.id),
        advancePct: 80,
        feePct: 3,
        date: addDays(asOf, 35),
      }
    case 'pause_vendor':
      return {
        id,
        kind,
        recurringId: ds.recurring.find((r) => r.id === 'r-maxon')?.id ?? ds.recurring[0].id,
        months: 3,
      }
    case 'fx_hedge':
      return {
        id,
        kind,
        coverPct: 60,
        rate: Math.round(((ds.fx[1]?.usdEgp ?? 48) + 0.5) * 100) / 100,
      }
    case 'defer_bill':
      return {
        id,
        kind,
        billIds: ds.bills
          .filter((b) => b.status === 'open')
          .slice(-3)
          .map((b) => b.id),
        days: 14,
      }
    case 'reduce_headcount':
      return { id, kind, count: 1, fromDate: addDays(asOf, 45) }
  }
}

function Chips({ options, value, onChange }: { options: { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.id)
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}
            className={cn('rounded-full border px-2.5 py-1 text-2xs transition-colors', on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink-2 hover:border-line-strong')}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function MoneyInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <Field label={label}>
      <Input type="number" className="tnum" value={Math.round(value / 100)} min={0} step={10000} onChange={(e) => onChange(Math.max(0, Math.round(Number(e.target.value) * 100)))} />
    </Field>
  )
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Input type="date" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </Field>
  )
}

function LeverEditor({ lever, onChange, ds }: { lever: Lever; onChange: (l: Lever) => void; ds: Dataset }) {
  const { t } = useTranslation()
  const f = useFmt()
  const days = (v: number) => t('kpi.days', { n: v })
  const pct = (v: number) => `${f.num(v)}%`
  const up = (patch: Partial<Lever>) => onChange({ ...lever, ...patch } as Lever)
  const openInv = ds.invoices.filter((i) => i.status === 'open' && i.issueDate <= ds.entity.asOf)
  const invOpts = openInv.map((i) => ({
    id: i.id,
    label: `${i.id} · ${f.money(i.net + i.vat, { compact: true, currency: i.currency })}`,
  }))
  const grid = (children: ReactNode) => <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  switch (lever.kind) {
    case 'price_change':
      return <Slider label={t('param.pct')} value={lever.pct} min={-30} max={40} onChange={(v) => up({ pct: v })} display={pct(lever.pct)} />
    case 'salary_increase':
      return grid(
        <>
          <Slider label={t('param.pct')} value={lever.pct} min={0} max={40} onChange={(v) => up({ pct: v })} display={pct(lever.pct)} />
          <DateInput label={t('param.from')} value={lever.fromDate} onChange={(v) => up({ fromDate: v })} />
        </>,
      )
    case 'dso_shift':
      return <Slider label={t('param.days')} value={lever.days} min={-45} max={60} onChange={(v) => up({ days: v })} display={days(lever.days)} />
    case 'dpo_shift':
      return <Slider label={t('param.days')} value={lever.days} min={-30} max={45} onChange={(v) => up({ days: v })} display={days(lever.days)} />
    case 'fx_shock':
      return <Slider label={t('param.pct')} value={lever.pct} min={-30} max={80} onChange={(v) => up({ pct: v })} display={pct(lever.pct)} />
    case 'new_client':
      return grid(
        <>
          <MoneyInput label={t('param.monthly_fee')} value={lever.monthlyFee} onChange={(v) => up({ monthlyFee: v })} />
          <DateInput label={t('param.start')} value={lever.startDate} onChange={(v) => up({ startDate: v })} />
        </>,
      )
    case 'churn':
      return grid(
        <>
          <Field label={t('param.client')}>
            <Select value={lever.clientId} onChange={(e) => up({ clientId: e.target.value })}>
              {ds.clients
                .filter((c) => c.kind === 'retainer')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {f.locale === 'ar' ? c.nameAr : c.name}
                  </option>
                ))}
            </Select>
          </Field>
          <DateInput label={t('param.from')} value={lever.fromDate} onChange={(v) => up({ fromDate: v })} />
        </>,
      )
    case 'hire':
      return grid(
        <>
          <Slider label={t('param.count')} value={lever.count} min={1} max={6} onChange={(v) => up({ count: v })} display={lever.count} />
          <MoneyInput label={t('param.gross')} value={lever.monthlyGross} onChange={(v) => up({ monthlyGross: v })} />
          <DateInput label={t('param.start')} value={lever.startDate} onChange={(v) => up({ startDate: v })} />
        </>,
      )
    case 'reduce_headcount':
      return grid(
        <>
          <Slider label={t('param.count')} value={lever.count} min={1} max={5} onChange={(v) => up({ count: v })} display={lever.count} />
          <DateInput label={t('param.from')} value={lever.fromDate} onChange={(v) => up({ fromDate: v })} />
        </>,
      )
    case 'defer_hire':
      return grid(
        <>
          <Field label={t('param.hire')}>
            <Select value={lever.hireId} onChange={(e) => up({ hireId: e.target.value })}>
              {ds.plannedHires.map((h) => (
                <option key={h.id} value={h.id}>
                  {t(`hire.${h.id}`, { defaultValue: h.role })} · {f.date(h.startDate)}
                </option>
              ))}
            </Select>
          </Field>
          <Slider label={t('param.months')} value={lever.months} min={1} max={6} onChange={(v) => up({ months: v })} display={t('kpi.months', { n: lever.months })} />
        </>,
      )
    case 'capex':
      return grid(
        <>
          <MoneyInput label={t('param.amount')} value={lever.amount} onChange={(v) => up({ amount: v })} />
          <DateInput label={t('param.date')} value={lever.date} onChange={(v) => up({ date: v })} />
        </>,
      )
    case 'credit_line':
      return grid(
        <>
          <MoneyInput label={t('param.amount')} value={lever.amount} onChange={(v) => up({ amount: v })} />
          <DateInput label={t('param.draw')} value={lever.drawDate} onChange={(v) => up({ drawDate: v })} />
          <Slider label={t('param.rate')} value={lever.ratePct} min={12} max={36} onChange={(v) => up({ ratePct: v })} display={pct(lever.ratePct)} />
          <Slider label={t('param.term')} value={lever.termMonths} min={1} max={12} onChange={(v) => up({ termMonths: v })} display={t('kpi.months', { n: lever.termMonths })} />
        </>,
      )
    case 'collect_early':
      return (
        <div className="space-y-3">
          <Field label={t('param.invoices')}>
            <Chips options={invOpts} value={lever.invoiceIds} onChange={(v) => up({ invoiceIds: v })} />
          </Field>
          {grid(
            <>
              <Slider label={t('param.discount')} value={lever.discountPct} min={0} max={8} step={0.5} onChange={(v) => up({ discountPct: v })} display={pct(lever.discountPct)} />
              <DateInput label={t('param.collect_by')} value={lever.date} onChange={(v) => up({ date: v })} />
            </>,
          )}
        </div>
      )
    case 'factoring':
      return (
        <div className="space-y-3">
          <Field label={t('param.invoices')}>
            <Chips options={invOpts} value={lever.invoiceIds} onChange={(v) => up({ invoiceIds: v })} />
          </Field>
          {grid(
            <>
              <Slider label={t('param.advance')} value={lever.advancePct} min={50} max={95} onChange={(v) => up({ advancePct: v })} display={pct(lever.advancePct)} />
              <Slider label={t('param.fee')} value={lever.feePct} min={0.5} max={8} step={0.5} onChange={(v) => up({ feePct: v })} display={pct(lever.feePct)} />
            </>,
          )}
        </div>
      )
    case 'pause_vendor':
      return grid(
        <>
          <Field label={t('param.vendor')}>
            <Select value={lever.recurringId} onChange={(e) => up({ recurringId: e.target.value })}>
              {ds.recurring
                .filter((r) => r.id !== 'r-rent')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {t(r.labelKey)}
                  </option>
                ))}
            </Select>
          </Field>
          <Slider label={t('param.months')} value={lever.months} min={1} max={6} onChange={(v) => up({ months: v })} display={t('kpi.months', { n: lever.months })} />
        </>,
      )
    case 'fx_hedge':
      return grid(
        <>
          <Slider label={t('param.cover')} value={lever.coverPct} min={10} max={100} step={5} onChange={(v) => up({ coverPct: v })} display={pct(lever.coverPct)} />
          <Field label={t('param.rate_fx')}>
            <Input type="number" step={0.1} value={lever.rate} onChange={(e) => up({ rate: Number(e.target.value) || lever.rate })} />
          </Field>
        </>,
      )
    case 'defer_bill':
      return (
        <div className="space-y-3">
          <Field label={t('param.bills')}>
            <Chips
              options={ds.bills
                .filter((b) => b.status === 'open')
                .map((b) => ({
                  id: b.id,
                  label: `${b.id} · ${f.money(b.net + b.vat, { compact: true })}`,
                }))}
              value={lever.billIds}
              onChange={(v) => up({ billIds: v })}
            />
          </Field>
          <Slider label={t('param.days')} value={lever.days} min={3} max={30} onChange={(v) => up({ days: v })} display={days(lever.days)} />
        </div>
      )
  }
}

function FanChart({ mc, base, minCash }: { mc: NonNullable<ReturnType<typeof useSim.getState>['mc']>; base: boolean; minCash: number }) {
  const { t } = useTranslation()
  const f = useFmt()
  const ax = useChartAxes()
  const s = mc.scenario ?? mc.baseline!
  const data = s.bands.map((b, i) => ({
    label: f.week(i),
    band: [b.p10, b.p90],
    p50: b.p50,
    base: base && mc.baseline && mc.scenario ? mc.baseline.bands[i].p50 : undefined,
    p10: b.p10,
    p90: b.p90,
  }))
  return (
    <div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
            <CartesianGrid {...ax.grid} />
            <XAxis dataKey="label" {...ax.x} />
            <YAxis {...ax.y} />
            <ReferenceLine y={minCash} stroke={C.breach} strokeDasharray="4 4" />
            <Tooltip
              content={({ active, payload, label }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined
                return (
                  <ChartTooltip
                    active={active}
                    label={label}
                    rows={
                      p
                        ? [
                            {
                              name: 'P90',
                              value: f.money(p.p90, { compact: true }),
                              color: C.accentSoft,
                            },
                            {
                              name: 'P50',
                              value: f.money(p.p50, { compact: true }),
                              color: C.accent,
                            },
                            {
                              name: 'P10',
                              value: f.money(p.p10, { compact: true }),
                              color: C.accentSoft,
                            },
                            ...(p.base !== undefined
                              ? [
                                  {
                                    name: t('sim.baseline_p50'),
                                    value: f.money(p.base, { compact: true }),
                                    color: C.ink3,
                                  },
                                ]
                              : []),
                          ]
                        : []
                    }
                  />
                )
              }}
            />
            <Area dataKey="band" stroke="none" fill={C.accent} fillOpacity={0.16} isAnimationActive={false} />
            {base && <Line dataKey="base" stroke={C.ink3} strokeDasharray="5 4" dot={false} strokeWidth={1.5} isAnimationActive={false} />}
            <Line dataKey="p50" stroke={C.accent} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2">
        <Legend
          items={[{ label: t('sim.band'), color: C.accentSoft }, { label: 'P50', color: C.accent }, ...(base ? [{ label: t('sim.baseline_p50'), color: C.ink3, dashed: true }] : []), { label: t('chart.min_cash'), color: C.breach, dashed: true }]}
        />
      </div>
    </div>
  )
}

function Histogram({ hist, minCash }: { hist: { from: number; to: number; count: number }[]; minCash: number }) {
  const { t } = useTranslation()
  const f = useFmt()
  const data = hist.map((h) => ({
    label: f.money((h.from + h.to) / 2, { compact: true, bare: true }),
    count: h.count,
    breach: (h.from + h.to) / 2 < minCash,
  }))
  return (
    <div className="h-32">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <XAxis dataKey="label" reversed={f.rtl} tick={{ fill: C.ink3, fontSize: 10 }} axisLine={{ stroke: C.line }} tickLine={false} interval={3} />
          <YAxis hide />
          <Tooltip
            cursor={{ fill: 'var(--color-surface-2)' }}
            content={({ active, payload }) => (
              <ChartTooltip
                active={active}
                label={payload?.[0]?.payload?.label}
                rows={
                  payload?.length
                    ? [
                        {
                          name: t('sim.runs'),
                          value: f.num(Number(payload[0].value)),
                        },
                      ]
                    : []
                }
              />
            )}
          />
          <Bar dataKey="count" radius={[2, 2, 0, 0]} isAnimationActive={false} fill={C.accent} fillOpacity={0.6}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.breach ? C.breach : C.accent} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export default function Simulate() {
  const { t } = useTranslation()
  const f = useFmt()
  const nav = useNavigate()
  const cmd = useCommands()
  const state = useDomain((d) => d.state)
  const ds = state.dataset
  const sim = useSim()
  const [adding, setAdding] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  const [name, setName] = useState('')
  const committed = committedLevers(state)
  const base = getScenarioBundle(state, [])
  const scen = useMemo(() => (sim.draft.length ? getScenarioBundle(state, sim.draft) : null), [state, sim.draft])
  const warnings = useMemo(() => runScenario(ds, [...committed, ...sim.draft]).warnings, [ds, committed, sim.draft])
  const key = JSON.stringify({
    d: sim.draft,
    s: sim.seed,
    r: sim.runs,
    c: committed.length,
  })
  const mcFresh = sim.mc?.key === key

  const run = async () => {
    playCue('simStart')
    setProgress(0)
    try {
      const [b, s] = await Promise.all([
        runMonteCarlo(ds, committed, sim.runs, sim.seed, (p) => setProgress((x) => Math.max(x ?? 0, p * 0.5))),
        sim.draft.length ? runMonteCarlo(ds, [...committed, ...sim.draft], sim.runs, sim.seed, (p) => setProgress((x) => Math.max(x ?? 0, 0.5 + p * 0.5))) : Promise.resolve(null),
      ])
      sim.set({ mc: { baseline: b, scenario: s, key } })
      playCue('simComplete')
    } finally {
      setProgress(null)
    }
  }

  const s = scen ?? base
  const dMin = s.now.minClosing - base.now.minClosing
  const dEnd = s.ahead.endingCash - base.ahead.endingCash
  const mcS = sim.mc?.scenario ?? sim.mc?.baseline

  return (
    <div>
      <PageHeader
        stages={['simulate']}
        title={t('sim.title')}
        subtitle={t('sim.subtitle')}
        actions={
          <>
            <Button icon={<Target className="size-3.5" />} to="/optimize">
              {t('sim.optimize')}
            </Button>
            <Button
              icon={<Save className="size-3.5" />}
              disabled={!sim.draft.length}
              onClick={() => {
                setName(sim.name || t('sim.default_name', { n: state.scenarios.length + 1 }))
                setSaveOpen(true)
              }}
            >
              {t('sim.save')}
            </Button>
            <Button
              variant="primary"
              icon={<Gavel className="size-3.5" />}
              disabled={!sim.draft.length}
              onClick={() => {
                const opt = {
                  id: uid('opt'),
                  labelKey: 'decision.scenario_option',
                  levers: sim.draft,
                  expectedMinCashDelta: dMin,
                  cost: 0,
                }
                const none = {
                  id: uid('opt'),
                  labelKey: 'decision.do_nothing',
                  levers: [],
                  expectedMinCashDelta: 0,
                  cost: 0,
                }
                const d = cmd.createDecision({
                  title: sim.name || t('sim.decision_title'),
                  rationale: t('sim.decision_rationale', {
                    delta: f.money(dMin, { compact: true, sign: true }),
                    count: sim.draft.length,
                  }),
                  options: [opt, none],
                  chosenOptionId: opt.id,
                })
                void d
                nav('/decisions')
              }}
            >
              {t('sim.to_decision')}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
        {/* Levers */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Eyebrow>{t('sim.levers', { n: sim.draft.length })}</Eyebrow>
            {sim.draft.length > 0 && (
              <Button size="xs" variant="ghost" onClick={() => sim.set({ draft: [], name: '' })}>
                {t('sim.clear')}
              </Button>
            )}
          </div>
          {committed.length > 0 && (
            <Card className="bg-surface-2/50" padded={false}>
              <p className="px-4 py-3 text-xs text-ink-2">{t('sim.committed_note', { n: committed.length })}</p>
            </Card>
          )}
          {sim.draft.length === 0 && <EmptyState icon={<FlaskConical className="size-6" />} title={t('sim.empty')} body={t('sim.empty_body')} />}
          {sim.draft.map((l) => (
            <Card key={l.id} padded={false}>
              <div className="flex items-start justify-between gap-3 px-4 pt-3.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink">{t(`lever.name.${l.kind}`)}</p>
                  <p className="mt-0.5 text-2xs text-ink-3">{leverText(l, t, f)}</p>
                </div>
                <IconButton label={t('common.remove')} onClick={() => sim.removeLever(l.id)}>
                  <Trash2 className="size-3.5" />
                </IconButton>
              </div>
              <div className="px-4 pb-4 pt-3">
                <LeverEditor lever={l} ds={ds} onChange={sim.updateLever} />
              </div>
            </Card>
          ))}
          <div className="relative">
            <Button className="w-full" icon={<Plus className="size-3.5" />} onClick={() => setAdding(!adding)} aria-expanded={adding}>
              {t('sim.add_lever')}
            </Button>
            {adding && (
              <Card className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto shadow-pop" padded={false}>
                <ul className="py-1">
                  {KINDS.map((k) => (
                    <li key={k}>
                      <button
                        type="button"
                        className="flex w-full flex-col items-start px-4 py-2 text-start hover:bg-surface-2"
                        onClick={() => {
                          sim.addLever(defaultLever(k, ds))
                          sim.set({ mc: null })
                          setAdding(false)
                        }}
                      >
                        <span className="text-sm text-ink">{t(`lever.name.${k}`)}</span>
                        <span className="text-2xs text-ink-3">{t(`lever.hint.${k}`)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
          {warnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-watch/30 bg-watch-soft px-3 py-2 text-xs text-watch">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              {t('sim.clamped', { n: warnings.length })}
            </div>
          )}
        </div>

        {/* Results */}
        <div className="min-w-0 space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card>
              <Stat label={t('sim.min_cash')} value={<Money value={s.now.minClosing} />} tone={s.now.breachWeeks.length ? 'breach' : 'safe'} sub={scen ? <Money value={dMin} sign tone="auto" /> : t('kpi.in_week', { week: f.week(s.now.minWeek) })} />
            </Card>
            <Card>
              <Stat
                label={t('sim.breach_weeks')}
                value={s.now.breachWeeks.length ? s.now.breachWeeks.map((w) => f.week(w)).join(', ') : t('sim.none')}
                tone={s.now.breachWeeks.length ? 'breach' : 'safe'}
                sub={t('sim.baseline_had', {
                  list: base.now.breachWeeks.map((w) => f.week(w)).join(', ') || t('sim.none'),
                })}
              />
            </Card>
            <Card>
              <Stat label={t('sim.ending_12m')} value={<Money value={s.ahead.endingCash} />} sub={scen ? <Money value={dEnd} sign tone="auto" /> : t('sim.baseline')} />
            </Card>
            <Card>
              <Stat
                label={t('sim.breach_prob')}
                value={mcS && mcFresh ? f.pct(mcS.breachProb) : '—'}
                tone={mcS && mcFresh ? (mcS.breachProb > 0.3 ? 'breach' : mcS.breachProb > 0.1 ? 'watch' : 'safe') : undefined}
                sub={
                  mcFresh && sim.mc?.baseline && sim.mc.scenario
                    ? t('sim.vs_baseline_prob', {
                        pct: f.pct(sim.mc.baseline.breachProb),
                      })
                    : t('sim.run_to_see')
                }
              />
            </Card>
          </div>

          <Card>
            <CardHeader title={t('sim.deterministic')} subtitle={scen ? t('sim.deterministic_sub') : t('sim.deterministic_empty')} />
            <RunwayChart now={s.now} compare={scen ? base.now : null} compareLabel={t('sim.baseline')} />
          </Card>

          <Card>
            <CardHeader
              title={t('sim.mc_title')}
              subtitle={t('sim.mc_sub', {
                runs: f.num(sim.runs),
                seed: sim.seed,
              })}
              actions={
                <Button variant="primary" icon={<Dices className="size-3.5" />} loading={progress !== null} onClick={run}>
                  {t('sim.run')}
                </Button>
              }
            />
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <Field label={t('sim.seed')}>
                <Input
                  type="number"
                  value={sim.seed}
                  onChange={(e) =>
                    sim.set({
                      seed: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                />
              </Field>
              <Field label={t('sim.runs')}>
                <Select value={sim.runs} onChange={(e) => sim.set({ runs: Number(e.target.value) })}>
                  {[250, 500, 1000, 2000].map((r) => (
                    <option key={r} value={r}>
                      {f.num(r)}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-end">
                <Text tone="faint" size="xs">
                  {t('sim.distributions')}
                </Text>
              </div>
            </div>
            {progress !== null && (
              <div className="mb-4">
                <Progress value={progress} />
                <p className="mt-1 text-2xs text-ink-3">{isMainThreadFallback() ? t('sim.main_thread') : t('sim.worker')}</p>
              </div>
            )}
            {sim.mc && mcFresh ? (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
                <FanChart mc={sim.mc} base={!!sim.mc.scenario} minCash={ds.policy.minCash} />
                <div>
                  <Eyebrow>{t('sim.min_dist')}</Eyebrow>
                  <Histogram hist={mcS!.histogram} minCash={ds.policy.minCash} />
                  <dl className="mt-3 space-y-1.5 text-xs">
                    {(['minP10', 'minP50', 'minP90'] as const).map((k) => (
                      <div key={k} className="flex justify-between">
                        <dt className="text-ink-3">{t(`sim.${k}`)}</dt>
                        <dd className={cn('font-medium tnum', mcS![k] < ds.policy.minCash ? 'text-breach' : 'text-ink')}>
                          <Money value={mcS![k]} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <Badge tone="neutral" className="mt-3">
                    {t('sim.reproducible', {
                      seed: sim.mc.baseline?.seed ?? sim.seed,
                    })}
                  </Badge>
                </div>
              </div>
            ) : (
              <EmptyState icon={<Dices className="size-6" />} title={sim.mc ? t('sim.stale') : t('sim.mc_empty')} body={t('sim.mc_empty_body')} />
            )}
          </Card>
        </div>
      </div>

      <Dialog
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={t('sim.save_title')}
        footer={
          <>
            <Button onClick={() => setSaveOpen(false)}>{t('common.cancel')}</Button>
            <Button
              variant="primary"
              disabled={!name.trim()}
              onClick={() => {
                cmd.saveScenario(name.trim(), sim.draft, sim.seed)
                sim.set({ name: name.trim() })
                setSaveOpen(false)
              }}
            >
              {t('common.save')}
            </Button>
          </>
        }
      >
        <Field label={t('sim.name')}>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Text tone="faint" size="xs" className="mt-3">
          {t('sim.save_note')}
        </Text>
      </Dialog>
    </div>
  )
}
