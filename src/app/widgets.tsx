import { ArrowRight, FlaskConical, Gavel, Zap } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DecisionOption, Lever } from '../domain/types'
import type { CashNowResult, EngineBundle, Intervention, Risk } from '../engine'
import { useFmt } from '../i18n/format'
import { getScenarioBundle, useDomain, useSim } from '../store'
import { C, ChartTooltip, Legend, useChartAxes } from '../ui/charts'
import { Badge, Button, Card, cn, Eyebrow, Money, Text } from '../ui/primitives'
import { useCommands } from './commands'
import { leverText, severityTone, uid } from './labels'

/** Baseline plus the scenario selected in the top bar (if any). */
export function useView(): { base: EngineBundle; scen: EngineBundle | null; scenarioName: string | null } {
  const state = useDomain((d) => d.state)
  const id = useSim((s) => s.viewScenarioId)
  return useMemo(() => {
    const base = getScenarioBundle(state, [])
    const sc = state.scenarios.find((s) => s.id === id)
    return { base, scen: sc ? getScenarioBundle(state, sc.levers) : null, scenarioName: sc?.name ?? null }
  }, [state, id])
}

export function RunwayChart({
  now,
  compare,
  compareLabel,
  heightClass = 'h-64',
  selected,
  onSelect,
}: {
  now: CashNowResult
  compare?: CashNowResult | null
  compareLabel?: string
  heightClass?: string
  selected?: number
  onSelect?: (w: number) => void
}) {
  const { t } = useTranslation()
  const f = useFmt()
  const ax = useChartAxes()
  const data = now.weeks.map((w, i) => ({
    i,
    label: f.week(i),
    closing: w.closing,
    compare: compare?.weeks[i].closing,
    breach: w.breach ? w.closing : undefined,
  }))
  return (
    <div>
      <div className={heightClass}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} onClick={(e) => onSelect && e?.activeTooltipIndex != null && onSelect(Number(e.activeTooltipIndex))}>
            <defs>
              <linearGradient id="runwayFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={C.accent} stopOpacity={0.22} />
                <stop offset="100%" stopColor={C.accent} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid {...ax.grid} />
            <XAxis dataKey="label" {...ax.x} />
            <YAxis {...ax.y} />
            <ReferenceLine y={now.minCash} stroke={C.breach} strokeDasharray="4 4" label={{ value: t('chart.min_cash'), position: ax.rtl ? 'insideTopLeft' : 'insideTopRight', fill: C.breach, fontSize: 10 }} />
            {selected !== undefined && <ReferenceLine x={f.week(selected)} stroke={C.ink3} />}
            <Tooltip
              content={({ active, payload, label }) => (
                <ChartTooltip
                  active={active}
                  label={label}
                  rows={[
                    { name: t('chart.closing'), value: f.money(Number(payload?.[0]?.payload?.closing ?? 0), { compact: true }), color: C.accent },
                    ...(compare ? [{ name: compareLabel ?? t('chart.scenario'), value: f.money(Number(payload?.[0]?.payload?.compare ?? 0), { compact: true }), color: C.info }] : []),
                  ]}
                />
              )}
            />
            <Area type="monotone" dataKey="closing" stroke={C.accent} strokeWidth={2} fill="url(#runwayFill)" isAnimationActive={false} />
            {compare && <Line type="monotone" dataKey="compare" stroke={C.info} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
            <Line dataKey="breach" stroke="none" dot={{ r: 5, fill: C.breach, stroke: C.surface, strokeWidth: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2">
        <Legend items={[{ label: t('chart.closing'), color: C.accent }, { label: t('chart.min_cash'), color: C.breach, dashed: true }, ...(compare ? [{ label: compareLabel ?? t('chart.scenario'), color: C.info, dashed: true }] : [])]} />
      </div>
    </div>
  )
}

export function interventionOptions(ivs: Intervention[], t: (k: string) => string): DecisionOption[] {
  const opts: DecisionOption[] = ivs.map((iv) => ({ id: uid('opt'), labelKey: `iv.${iv.kind}`, levers: [iv.lever], expectedMinCashDelta: iv.cashEffect, cost: iv.cost }))
  if (ivs.length >= 2) {
    const combo = ivs.slice(0, 2)
    opts.push({ id: uid('opt'), labelKey: 'decision.combo', levers: combo.map((i) => i.lever), expectedMinCashDelta: combo.reduce((s, i) => s + i.cashEffect, 0), cost: combo.reduce((s, i) => s + i.cost, 0) })
  }
  opts.push({ id: uid('opt'), labelKey: 'decision.do_nothing', levers: [], expectedMinCashDelta: 0, cost: 0 })
  void t
  return opts
}

export function useRiskActions() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const cmd = useCommands()
  const addLever = useSim((s) => s.addLever)
  return {
    simulate(levers: Lever[]) {
      levers.forEach(addLever)
      nav('/simulate')
    },
    decide(risk: Risk) {
      cmd.createDecision({
        title: t(`risk.${risk.kind}.title`, risk.params),
        rationale: t(`risk.${risk.kind}.why`, risk.params),
        riskId: risk.id,
        options: interventionOptions(risk.interventions, t),
      })
      nav('/decisions')
    },
  }
}

export function InterventionRow({ iv, onSimulate }: { iv: Intervention; onSimulate?: () => void }) {
  const { t } = useTranslation()
  const f = useFmt()
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 sm:grid-cols-[1fr_7rem_6rem_5rem_auto]">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-ink">{leverText(iv.lever, t, f)}</p>
        <p className="text-2xs text-ink-3">{t(`ivhow.${iv.kind}`)}</p>
      </div>
      <div className="hidden text-end sm:block">
        <p className="text-2xs text-ink-3">{t('risk.cash_effect')}</p>
        <Money value={iv.cashEffect} sign className={cn('text-sm font-semibold', iv.cashEffect > 0 ? 'text-safe' : iv.cashEffect < 0 ? 'text-breach' : 'text-ink-3')} />
      </div>
      <div className="hidden text-end sm:block">
        <p className="text-2xs text-ink-3">{t('risk.cost')}</p>
        <Money value={iv.cost} className="text-sm text-ink" />
      </div>
      <div className="hidden text-end sm:block">
        <p className="text-2xs text-ink-3">{t('risk.timing')}</p>
        <span className="text-sm text-ink tnum">{f.week(iv.timingWeek)}</span>
      </div>
      {onSimulate && (
        <Button size="xs" variant="ghost" icon={<FlaskConical className="size-3" />} onClick={onSimulate} aria-label={t('risk.simulate')}>
          <span className="hidden xl:inline">{t('risk.simulate')}</span>
        </Button>
      )}
    </div>
  )
}

/** FrostLine-style chain: trigger → interventions → economics. */
export function RiskCard({ risk, compact }: { risk: Risk; compact?: boolean }) {
  const { t } = useTranslation()
  const f = useFmt()
  const ra = useRiskActions()
  const ivs = compact ? risk.interventions.slice(0, 2) : risk.interventions
  return (
    <Card tone={risk.severity === 'breach' ? 'breach' : undefined} className="overflow-hidden" padded={false}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <Badge tone={severityTone(risk.severity)} dot>
              {t(`severity.${risk.severity}`)}
            </Badge>
            <Badge tone="neutral">{t(`district.${risk.district}`)}</Badge>
            {risk.week !== null && <Badge tone="neutral">{f.week(risk.week)}</Badge>}
          </div>
          <p className="text-sm font-semibold text-ink">{t(`risk.${risk.kind}.title`, risk.params)}</p>
        </div>
        <div className="flex gap-5 text-end">
          <div>
            <p className="text-2xs text-ink-3">{t('risk.probability')}</p>
            <p className="text-sm font-semibold text-ink tnum">{f.pct(risk.probability)}</p>
          </div>
          <div>
            <p className="text-2xs text-ink-3">{t('risk.impact')}</p>
            <Money value={risk.impact} className="text-sm font-semibold text-ink" />
          </div>
        </div>
      </div>
      <div className="mt-3 grid gap-0 border-t border-line md:grid-cols-[minmax(0,15rem)_1fr]">
        <div className="border-b border-line bg-surface-2/50 px-5 py-3.5 md:border-b-0 md:border-e">
          <Eyebrow>{t('risk.trigger')}</Eyebrow>
          <Text tone="muted" size="xs" className="mt-1.5">
            {t(`risk.${risk.kind}.why`, risk.params)}
          </Text>
        </div>
        <div className="px-5 py-3.5">
          <div className="mb-2 flex items-center gap-2">
            <Eyebrow>{t('risk.interventions')}</Eyebrow>
            <ArrowRight className="size-3 text-ink-3 flip-rtl" />
            <Eyebrow>{t('risk.economics')}</Eyebrow>
          </div>
          <div className="space-y-1.5">
            {ivs.map((iv) => (
              <InterventionRow key={iv.id} iv={iv} onSimulate={() => ra.simulate([iv.lever])} />
            ))}
          </div>
          {!compact && (
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="secondary" icon={<FlaskConical className="size-3.5" />} onClick={() => ra.simulate(risk.interventions.slice(0, 2).map((i) => i.lever))}>
                {t('risk.simulate_top')}
              </Button>
              <Button size="sm" variant="primary" icon={<Gavel className="size-3.5" />} onClick={() => ra.decide(risk)}>
                {t('risk.create_decision')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

export function StatusPipeline({ steps, current, failed }: { steps: string[]; current: number; failed?: boolean }) {
  return (
    <ol className="flex flex-wrap items-center gap-1">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-1">
          {i > 0 && <span className={cn('h-px w-4', i <= current ? 'bg-accent' : 'bg-line-strong')} />}
          <span
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-full px-2 text-2xs font-medium',
              i < current && 'bg-accent-soft text-accent',
              i === current && (failed ? 'bg-breach text-on-accent' : 'bg-accent text-on-accent'),
              i > current && 'bg-surface-2 text-ink-3',
            )}
          >
            {i === current && <Zap className="size-2.5" />}
            {s}
          </span>
        </li>
      ))}
    </ol>
  )
}
