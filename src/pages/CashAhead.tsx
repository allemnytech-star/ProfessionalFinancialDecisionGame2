import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarRange, ChartLine, Check, Clock, FlaskConical, GitBranch, Landmark, TrendingUp, TriangleAlert, Wallet } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useView } from '../app/widgets'
import { EventCard, Kpi, panel, PanelHeader, StepTimeline, Tile, TimelinePanel } from '../app/workspace'
import type { MonthRow } from '../engine'
import { useFmt } from '../i18n/format'
import { C, ChartTooltip, Legend, useChartAxes } from '../ui/charts'
import { Badge, Button, cn, Money, Segmented, Table, TBody, TD, TH, THead, TR, Text } from '../ui/primitives'

type RowDef = { key: string; get: (m: MonthRow) => number; strong?: boolean; indent?: boolean }

const PNL: RowDef[] = [
  { key: 'retainers', get: (m) => m.revenue.retainers, indent: true },
  { key: 'projects', get: (m) => m.revenue.projects, indent: true },
  { key: 'pipeline', get: (m) => m.revenue.pipeline, indent: true },
  { key: 'revenue', get: (m) => m.totalRevenue, strong: true },
  { key: 'payroll', get: (m) => -m.costs.payroll, indent: true },
  { key: 'opex', get: (m) => -m.costs.opex, indent: true },
  { key: 'usd_costs', get: (m) => -m.costs.usdCosts, indent: true },
  { key: 'costs', get: (m) => -m.totalCosts, strong: true },
  { key: 'ebitda', get: (m) => m.ebitda, strong: true },
]
const BRIDGE: RowDef[] = [
  { key: 'opening', get: (m) => m.opening, strong: true },
  { key: 'ebitda', get: (m) => m.ebitda },
  { key: 'ar_change', get: (m) => m.arChange, indent: true },
  { key: 'ap_change', get: (m) => m.apChange, indent: true },
  { key: 'financing', get: (m) => m.financing, indent: true },
  { key: 'capex', get: (m) => -m.capex, indent: true },
  { key: 'net_cash', get: (m) => m.netCash, strong: true },
  { key: 'closing', get: (m) => m.closing, strong: true },
]

export default function CashAhead() {
  const { t } = useTranslation()
  const f = useFmt()
  const ax = useChartAxes()
  const nav = useNavigate()
  const { base, scen, scenarioName } = useView()
  const ahead = base.ahead
  const minCash = base.now.minCash
  const [view, setView] = useState<'pnl' | 'bridge'>('bridge')
  const [sel, setSel] = useState(0)
  const [playing, setPlaying] = useState(false)
  const m = ahead.months[sel]

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => setSel((v) => (v + 1) % ahead.months.length), 1600)
    return () => window.clearInterval(id)
  }, [playing, ahead.months.length])

  const data = useMemo(() => ahead.months.map((mm, i) => ({ label: f.month(mm.month), revenue: mm.totalRevenue, costs: -mm.totalCosts, closing: mm.closing, scen: scen?.ahead.months[i].closing })), [ahead, scen, f])
  const lowest = ahead.months.reduce((lo, mm) => (mm.closing < lo.closing ? mm : lo), ahead.months[0])
  const status: 'safe' | 'watch' | 'breach' = m.closing < minCash ? 'breach' : m.closing < minCash * 1.25 ? 'watch' : 'safe'
  const rows = view === 'pnl' ? PNL : BRIDGE
  const bridge = BRIDGE.filter((r) => !['opening', 'closing', 'net_cash'].includes(r.key))
  const bridgeMax = Math.max(1, ...bridge.map((r) => Math.abs(r.get(m))))

  return (
    <div>
      <PageHeader
        title={t('ahead.title')}
        subtitle={t('ahead.subtitle')}
        actions={
          <Segmented
            label={t('ahead.view')}
            value={view}
            onChange={setView}
            items={[
              { value: 'bridge', label: t('ahead.bridge') },
              { value: 'pnl', label: t('ahead.pnl') },
            ]}
          />
        }
      />

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={<Clock className="size-5" />}
          label={t('kpi.runway')}
          value={ahead.runwayMonths === null ? t('kpi.runway_beyond') : t('kpi.months', { n: f.num(ahead.runwayMonths, 1) })}
          sub={ahead.avgBurn > 0 ? t('ahead.avg_burn', { amount: f.money(ahead.avgBurn, { compact: true }) }) : t('ahead.cash_generative')}
        />
        <Kpi
          icon={<TrendingUp className="size-5" />}
          label={t('ahead.revenue_12m')}
          value={f.money(ahead.annualRevenue, { compact: true })}
          delta={t('cw.projection')}
          deltaTone="info"
          sub={t('ahead.ebitda_margin', { pct: f.pct(ahead.annualEbitda / Math.max(1, ahead.annualRevenue), 1) })}
        />
        <Kpi
          icon={<Wallet className="size-5" />}
          label={t('ahead.ending_cash')}
          value={f.money(ahead.endingCash, { compact: true })}
          delta={scen ? f.money(scen.ahead.endingCash - ahead.endingCash, { compact: true, sign: true }) : undefined}
          deltaTone={scen && scen.ahead.endingCash < ahead.endingCash ? 'breach' : 'safe'}
          sub={scen ? `${scenarioName} · ${t('cw.prov.simulated')}` : f.month(ahead.months[ahead.months.length - 1].month)}
        />
        <Kpi icon={<Landmark className="size-5" />} label={t('kpi.dso')} value={t('kpi.days', { n: ahead.dso })} sub={t('kpi.dpo', { n: ahead.dpo })} />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <section className={cn(panel, 'p-4')}>
            <div className="mb-3 flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <ChartLine className="size-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-ink">{t('ahead.chart_title')}</h2>
                <p className="text-2xs text-ink-3">{scenarioName ? t('overview.runway_vs', { name: scenarioName }) : t('ahead.chart_sub')}</p>
              </div>
              <div className="ms-auto hidden md:block">
                <Legend
                  items={[
                    { label: t('ahead.row.revenue'), color: C.safe },
                    { label: t('ahead.row.costs'), color: C.accent },
                    { label: t('ahead.row.closing'), color: C.ink },
                    { label: t('chart.min_cash'), color: C.breach, dashed: true },
                    ...(scen ? [{ label: scenarioName ?? t('chart.scenario'), color: C.info, dashed: true }] : []),
                  ]}
                />
              </div>
            </div>
            <div className="h-[22rem]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} stackOffset="sign" onClick={(e) => e?.activeTooltipIndex != null && setSel(Number(e.activeTooltipIndex))}>
                  <CartesianGrid {...ax.grid} />
                  <XAxis dataKey="label" {...ax.x} />
                  <YAxis {...ax.y} />
                  <ReferenceLine y={0} stroke={C.line} />
                  <ReferenceLine y={minCash} stroke={C.breach} strokeDasharray="4 4" />
                  <ReferenceLine x={f.month(m.month)} stroke={C.accent} strokeWidth={14} strokeOpacity={0.12} />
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
                                  { name: t('ahead.row.revenue'), value: f.money(p.revenue, { compact: true }), color: C.safe },
                                  { name: t('ahead.row.costs'), value: f.money(p.costs, { compact: true }), color: C.accent },
                                  { name: t('ahead.row.closing'), value: f.money(p.closing, { compact: true }), color: C.ink },
                                  ...(p.scen !== undefined ? [{ name: scenarioName ?? t('chart.scenario'), value: f.money(p.scen, { compact: true }), color: C.info }] : []),
                                ]
                              : []
                          }
                        />
                      )
                    }}
                  />
                  <Bar dataKey="revenue" stackId="pl" fill={C.safe} fillOpacity={0.7} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="costs" stackId="pl" fill={C.accent} fillOpacity={0.55} radius={[0, 0, 4, 4]} isAnimationActive={false} />
                  <Line type="monotone" dataKey="closing" stroke={C.ink} strokeWidth={2.5} dot={{ r: 3, fill: C.ink }} isAnimationActive={false} />
                  {scen && <Line type="monotone" dataKey="scen" stroke={C.info} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <TimelinePanel
            icon={<GitBranch className="size-4" />}
            title={t('cw.outlook')}
            playing={playing}
            onPlay={() => setPlaying((v) => !v)}
            meta={scenarioName ? `${scenarioName} · ${t('cw.prov.simulated')}` : `${t('shell.baseline')} · ${t('cw.projection')}`}
            aside={
              <EventCard
                icon={lowest.closing < minCash ? <TriangleAlert className="size-5" /> : <Check className="size-5" />}
                tone={lowest.closing < minCash ? 'breach' : 'safe'}
                title={`${f.month(lowest.month)} · ${t('cw.lowest_month')}`}
                body={lowest.closing < minCash ? t('cw.pressure_gap', { gap: f.money(minCash - lowest.closing, { compact: true }) }) : `${f.money(lowest.closing, { compact: true })} · ${t('cw.above')}`}
                meta={t('ahead.row.closing')}
                onClick={() => setSel(lowest.index)}
              />
            }
          >
            <StepTimeline steps={ahead.months.map((mm) => ({ key: mm.month, label: f.month(mm.month), breach: mm.closing < minCash }))} current={sel} onSelect={setSel} minStep="3rem" />
          </TimelinePanel>
        </div>

        <aside className={cn(panel, 'flex min-w-0 flex-col overflow-hidden xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start')}>
          <PanelHeader icon={<CalendarRange className="size-5" />} eyebrow={`${t('cw.month')} · ${sel + 1}/${ahead.months.length}`} title={f.month(m.month)} sub={t('ahead.bridge_sub')} />
          <div className="flex items-center gap-2 px-4 py-3">
            <Badge tone={status} dot>
              {t(`status.${status}`)}
            </Badge>
            <Badge tone="info">{t('cw.projection')}</Badge>
            <span className="truncate text-2xs text-ink-2">
              {f.money(Math.abs(m.closing - minCash), { compact: true })} {m.closing < minCash ? t('cw.below') : t('cw.above')}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pb-3">
            <div className="grid grid-cols-2 gap-2 px-4">
              <Tile label={t('ahead.row.opening')} value={f.money(m.opening, { compact: true })} />
              <Tile label={t('ahead.row.closing')} value={f.money(m.closing, { compact: true })} bar={(m.closing / minCash) * 50} tone={status === 'safe' ? 'accent' : status} />
              <Tile label={t('ahead.row.revenue')} value={f.money(m.totalRevenue, { compact: true })} />
              <Tile label={t('ahead.row.ebitda')} value={f.money(m.ebitda, { compact: true, sign: true })} />
            </div>
            <div className="px-4 pt-4">
              <p className="text-xs font-semibold text-ink">{t('cw.bridge')}</p>
              <ul className="mt-2 space-y-2">
                {bridge.map((r) => {
                  const v = r.get(m)
                  return (
                    <li key={r.key} className="text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-ink-2">{t(`ahead.row.${r.key}`)}</span>
                        <Money value={v} sign className={cn('font-semibold', v > 0 ? 'text-safe' : v < 0 ? 'text-ink' : 'text-ink-3')} />
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-surface-2">
                        <div className={cn('h-full rounded-full', v >= 0 ? 'bg-safe' : 'bg-accent')} style={{ width: `${(Math.abs(v) / bridgeMax) * 100}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs">
                <span className="font-semibold text-ink">{t('ahead.row.net_cash')}</span>
                <Money value={m.netCash} sign className={cn('font-semibold', m.netCash >= 0 ? 'text-safe' : 'text-breach')} />
              </div>
            </div>
            <div className="mx-4 mt-3 flex items-center justify-between rounded-lg border border-watch/30 bg-watch-soft px-3 py-2 text-xs">
              <span className="text-watch">{t('cw.pipeline_share')}</span>
              <span className="flex items-center gap-2 font-semibold text-ink tnum">
                {f.money(m.revenue.pipeline, { compact: true })}
                <Badge tone="watch">{t('cw.prov.uncertain')}</Badge>
              </span>
            </div>
            {scen && (
              <div className="mx-4 mt-2 flex items-center justify-between rounded-lg border border-info/25 bg-info-soft px-3 py-2 text-xs">
                <span className="truncate text-info">{scenarioName}</span>
                <span className="flex items-center gap-2 font-semibold text-ink tnum">
                  {f.money(scen.ahead.months[sel].closing, { compact: true })}
                  <Badge tone="info">{t('cw.prov.simulated')}</Badge>
                </span>
              </div>
            )}
          </div>
          <div className="flex gap-2 border-t border-line px-4 py-3">
            <Button className="flex-1 whitespace-nowrap" size="sm" variant="primary" icon={<FlaskConical className="size-3.5" />} onClick={() => nav('/simulate')}>
              {t('nav.simulate')}
            </Button>
            <Button className="flex-1 whitespace-nowrap" size="sm" icon={<GitBranch className="size-3.5" />} onClick={() => nav('/drivers')}>
              {t('nav.drivers')}
            </Button>
          </div>
        </aside>
      </div>

      <section className={cn(panel, 'mt-3 overflow-hidden')}>
        <div className="px-4 pt-4">
          <p className="text-sm font-semibold text-ink">{view === 'pnl' ? t('ahead.pnl') : t('ahead.bridge')}</p>
          <Text tone="faint" size="2xs">
            {view === 'pnl' ? t('ahead.pnl_sub') : t('ahead.bridge_sub')}
          </Text>
        </div>
        <Table className="mt-3">
          <THead>
            <tr>
              <TH className="sticky start-0 bg-surface">{t('common.line')}</TH>
              {ahead.months.map((mm) => (
                <TH key={mm.month} align="end" className={cn('cursor-pointer', mm.index === sel && 'text-accent')}>
                  <span onClick={() => setSel(mm.index)}>{f.month(mm.month)}</span>
                </TH>
              ))}
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <TR key={r.key} className={cn(r.strong && 'bg-surface-2/50')}>
                <TD className={cn('sticky start-0 whitespace-nowrap bg-surface', r.strong ? 'font-semibold text-ink' : 'text-ink-2', r.indent && 'ps-6')}>{t(`ahead.row.${r.key}`)}</TD>
                {ahead.months.map((mm) => {
                  const v = r.get(mm)
                  return (
                    <TD key={mm.month} align="end" className={cn('whitespace-nowrap text-xs', mm.index === sel && 'bg-accent-soft/40', r.strong && 'font-semibold', r.key === 'closing' && mm.closing < minCash && 'text-breach')}>
                      <Money value={v} />
                    </TD>
                  )
                })}
              </TR>
            ))}
          </TBody>
        </Table>
      </section>
    </div>
  )
}
