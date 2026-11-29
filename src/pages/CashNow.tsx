import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownLeft, ArrowUpRight, Boxes, CalendarDays, ChartLine, Check, FlaskConical, GitBranch, TriangleAlert, Wallet } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { DISTRICT_ICONS, PROV_TONE, provOf, zoneOf } from '../app/cashModel'
import { useView } from '../app/widgets'
import { EventCard, Kpi, panel, PanelHeader, StepTimeline, Tile, TimelinePanel } from '../app/workspace'
import { addDays, IN_CATS, isWeekend, OUT_CATS, type CashItem, type CashWeek } from '../engine'
import { useFmt } from '../i18n/format'
import { useDomain, usePrefs } from '../store'
import { C, ChartTooltip, Legend, useChartAxes } from '../ui/charts'
import { Badge, Button, cn, Money, Segmented, Table, TBody, TD, TH, THead, TR, Text } from '../ui/primitives'

function MiniCalendar({ week }: { week: CashWeek }) {
  const { t } = useTranslation()
  const f = useFmt()
  const days = Array.from({ length: 7 }, (_, i) => addDays(week.start, i))
  const max = Math.max(1, ...days.map((d) => week.items.filter((i) => i.date === d).reduce((s, i) => s + i.amount, 0)))
  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((d) => {
        const items = week.items.filter((it) => it.date === d)
        const inflow = items.filter((i) => i.dir === 'in').reduce((s, i) => s + i.amount, 0)
        const outflow = items.filter((i) => i.dir === 'out').reduce((s, i) => s + i.amount, 0)
        return (
          <div key={d} title={isWeekend(d) ? t('cashnow.weekend') : undefined} className={cn('flex h-16 flex-col justify-between rounded-md p-1', isWeekend(d) ? 'border border-dashed border-line bg-surface' : 'bg-surface-2')}>
            <span className="text-center text-2xs text-ink-3">{f.date(d, 'day').split(/[ ,،]/)[0]}</span>
            <span className="flex h-8 items-end justify-center gap-0.5">
              {inflow > 0 && <span className="w-1.5 rounded-sm bg-safe" style={{ height: `${Math.max(10, (inflow / max) * 100)}%` }} />}
              {outflow > 0 && <span className="w-1.5 rounded-sm bg-accent" style={{ height: `${Math.max(10, (outflow / max) * 100)}%` }} />}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export default function CashNow() {
  const { t } = useTranslation()
  const f = useFmt()
  const ax = useChartAxes()
  const nav = useNavigate()
  const ds = useDomain((d) => d.state.dataset)
  const locale = usePrefs((p) => p.locale)
  const { base, scen, scenarioName } = useView()
  const now = base.now
  const [sel, setSel] = useState(now.minWeek)
  const [mode, setMode] = useState<'summary' | 'detail'>('summary')
  const [playing, setPlaying] = useState(false)
  const week = now.weeks[sel]
  const minCash = now.minCash

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => setSel((w) => (w + 1) % now.weeks.length), 1600)
    return () => window.clearInterval(id)
  }, [playing, now.weeks.length])

  const name = (i: CashItem) => {
    const c = i.clientId ? ds.clients.find((x) => x.id === i.clientId) : undefined
    if (c) return locale === 'ar' ? c.nameAr : c.name
    const v = i.vendorId ? ds.vendors.find((x) => x.id === i.vendorId) : undefined
    if (v) return locale === 'ar' ? v.nameAr : v.name
    return t(i.labelKey)
  }

  const totalIn = now.weeks.reduce((s, w) => s + w.totalIn, 0)
  const totalOut = now.weeks.reduce((s, w) => s + w.totalOut, 0)
  const status: 'safe' | 'watch' | 'breach' = week.closing < minCash ? 'breach' : week.closing < minCash * 1.25 ? 'watch' : 'safe'
  const chartData = now.weeks.map((w, i) => ({ label: f.week(i), in: w.totalIn, out: -w.totalOut, closing: w.closing, scen: scen?.now.weeks[i].closing }))
  const items = [...week.items].sort((a, b) => b.amount - a.amount)

  const rows: { key: string; label: string; get: (w: CashWeek) => number; strong?: boolean; tone?: 'in' | 'out' }[] = [
    { key: 'opening', label: t('cashnow.opening'), get: (w) => w.opening, strong: true },
    ...(mode === 'detail' ? IN_CATS.map((c) => ({ key: `in-${c}`, label: t(`cat.${c}`), get: (w: CashWeek) => w.inflows[c], tone: 'in' as const })) : []),
    { key: 'in', label: t('cashnow.total_in'), get: (w) => w.totalIn, strong: mode === 'detail', tone: 'in' },
    ...(mode === 'detail' ? OUT_CATS.map((c) => ({ key: `out-${c}`, label: t(`cat.${c}`), get: (w: CashWeek) => -w.outflows[c], tone: 'out' as const })) : []),
    { key: 'out', label: t('cashnow.total_out'), get: (w) => -w.totalOut, strong: mode === 'detail', tone: 'out' },
    { key: 'closing', label: t('cashnow.closing'), get: (w) => w.closing, strong: true },
    ...(scen ? [{ key: 'var', label: t('cashnow.variance', { name: scenarioName }), get: (w: CashWeek) => scen.now.weeks[w.index].closing - w.closing }] : []),
  ]

  return (
    <div>
      <PageHeader
        title={t('cashnow.title')}
        subtitle={t('cashnow.subtitle', { date: f.date(now.asOf, 'long') })}
        actions={
          <Button size="sm" icon={<Boxes className="size-3.5" />} onClick={() => nav('/world')}>
            {t('cw.open_world')}
          </Button>
        }
      />

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={<Wallet className="size-5" />}
          label={t('cw.opening_cash')}
          value={f.money(now.opening, { compact: true })}
          sub={`${t('cw.accounts', { n: ds.accounts.length })} · ${f.date(now.asOf, 'short')}`}
          delta={t('cw.prov.actual')}
          deltaTone="info"
        />
        <Kpi
          icon={<ArrowDownLeft className="size-5" />}
          label={t('cw.in_13w')}
          value={f.money(totalIn, { compact: true })}
          sub={t('cw.moves', { n: now.weeks.reduce((s, w) => s + w.items.filter((i) => i.dir === 'in').length, 0) })}
          delta={t('cw.prov.expected')}
        />
        <Kpi
          icon={<ArrowUpRight className="size-5" />}
          label={t('cw.out_13w')}
          value={f.money(totalOut, { compact: true })}
          sub={t('cw.moves', { n: now.weeks.reduce((s, w) => s + w.items.filter((i) => i.dir === 'out').length, 0) })}
          delta={t('cw.prov.committed')}
          deltaTone="info"
        />
        <Kpi
          icon={<TriangleAlert className="size-5" />}
          label={t('kpi.low_point')}
          value={f.money(now.minClosing, { compact: true })}
          delta={now.breachWeeks.length ? t('status.breach') : t('status.safe')}
          deltaTone={now.breachWeeks.length ? 'breach' : 'safe'}
          sub={`${f.week(now.minWeek)} · ${now.breachWeeks.length ? t('cw.breach_weeks', { n: now.breachWeeks.length, count: now.breachWeeks.length }) : t('cw.no_breach')}`}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <section className={cn(panel, 'p-4')}>
            <div className="mb-3 flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <ChartLine className="size-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-ink">{t('cashnow.flows_title')}</h2>
                <p className="text-2xs text-ink-3">{t('cashnow.drill')}</p>
              </div>
              <div className="ms-auto hidden md:block">
                <Legend
                  items={[
                    { label: t('cashnow.total_in'), color: C.safe },
                    { label: t('cashnow.total_out'), color: C.accent },
                    { label: t('cashnow.closing'), color: C.ink },
                    { label: t('chart.min_cash'), color: C.breach, dashed: true },
                    ...(scen ? [{ label: scenarioName ?? '', color: C.info, dashed: true }] : []),
                  ]}
                />
              </div>
            </div>
            <div className="h-[22rem]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} onClick={(e) => e?.activeTooltipIndex != null && setSel(Number(e.activeTooltipIndex))}>
                  <CartesianGrid {...ax.grid} />
                  <XAxis dataKey="label" {...ax.x} />
                  <YAxis {...ax.y} />
                  <ReferenceLine y={minCash} stroke={C.breach} strokeDasharray="4 4" />
                  <ReferenceLine y={0} stroke={C.line} />
                  <ReferenceLine x={f.week(sel)} stroke={C.accent} strokeWidth={8} strokeOpacity={0.12} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      const p = payload?.[0]?.payload
                      return (
                        <ChartTooltip
                          active={active}
                          label={label}
                          rows={
                            p
                              ? [
                                  { name: t('cashnow.total_in'), value: f.money(p.in, { compact: true }), color: C.safe },
                                  { name: t('cashnow.total_out'), value: f.money(p.out, { compact: true }), color: C.accent },
                                  { name: t('cashnow.closing'), value: f.money(p.closing, { compact: true }), color: C.ink },
                                ]
                              : []
                          }
                        />
                      )
                    }}
                  />
                  <Bar dataKey="in" fill={C.safe} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                  <Bar dataKey="out" fill={C.accent} fillOpacity={0.85} radius={[0, 0, 4, 4]} maxBarSize={24} isAnimationActive={false} />
                  <Line type="monotone" dataKey="closing" stroke={C.ink} strokeWidth={2.5} dot={{ r: 3, fill: C.ink }} isAnimationActive={false} />
                  {scen && <Line type="monotone" dataKey="scen" stroke={C.info} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <TimelinePanel
            icon={<GitBranch className="size-4" />}
            title={t('cw.timeline')}
            playing={playing}
            onPlay={() => setPlaying((v) => !v)}
            meta={scenarioName ? `${scenarioName} · ${t('cw.prov.simulated')}` : t('shell.baseline')}
            aside={
              <EventCard
                icon={now.breachWeeks.length ? <TriangleAlert className="size-5" /> : <Check className="size-5" />}
                tone={now.breachWeeks.length ? 'breach' : 'safe'}
                title={`${f.week(now.minWeek)} · ${t('cw.lowest_week')}`}
                body={now.minClosing < minCash ? t('cw.pressure_gap', { gap: f.money(minCash - now.minClosing, { compact: true }) }) : t('cw.no_pressure_body')}
                meta={f.date(now.weeks[now.minWeek].end, 'short')}
                onClick={() => setSel(now.minWeek)}
              />
            }
          >
            <StepTimeline steps={now.weeks.map((w, i) => ({ key: w.start, label: f.week(i), sub: f.date(w.end, 'short'), breach: w.breach }))} current={sel} onSelect={setSel} />
          </TimelinePanel>
        </div>

        <aside className={cn(panel, 'flex min-w-0 flex-col overflow-hidden xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start')}>
          <PanelHeader
            icon={<CalendarDays className="size-5" />}
            eyebrow={`${t('cw.week')} · ${f.week(sel)}`}
            title={t('cashnow.week_title', { week: f.week(sel), from: f.date(week.start), to: f.date(week.end) })}
            sub={t('cw.moves', { n: week.items.length })}
          />
          <div className="flex items-center gap-2 px-4 py-3">
            <Badge tone={status} dot>
              {t(`status.${status}`)}
            </Badge>
            <span className="truncate text-2xs text-ink-2">
              {f.money(Math.abs(week.closing - minCash), { compact: true })} {week.closing < minCash ? t('cw.below') : t('cw.above')}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pb-3">
            <div className="grid grid-cols-2 gap-2 px-4">
              <Tile label={t('cashnow.opening')} value={f.money(week.opening, { compact: true })} />
              <Tile label={t('cashnow.closing')} value={f.money(week.closing, { compact: true })} bar={(week.closing / minCash) * 50} tone={status === 'safe' ? 'accent' : status} />
              <Tile label={t('cw.cash_in')} value={f.money(week.totalIn, { compact: true })} />
              <Tile label={t('cw.cash_out')} value={f.money(week.totalOut, { compact: true })} />
            </div>
            <div className="px-4 pt-3">
              <MiniCalendar week={week} />
              <Text tone="faint" size="2xs" className="mt-1.5">
                {t('cashnow.calendar_note')}
              </Text>
            </div>
            <div className="px-4 pt-3">
              <p className="text-xs font-semibold text-ink">{t('cashnow.items_title')}</p>
              {items.length === 0 ? (
                <p className="py-3 text-xs text-ink-3">{t('cashnow.no_items')}</p>
              ) : (
                <ul className="mt-1">
                  {items.map((i) => {
                    const prov = provOf(i)
                    const Icon = DISTRICT_ICONS[zoneOf(i)]
                    return (
                      <li key={i.id} className="flex items-center gap-2.5 py-1.5 text-xs">
                        <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', i.dir === 'in' ? 'bg-safe-soft text-safe' : 'bg-accent-soft text-accent')}>
                          <Icon className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-ink">{name(i)}</span>
                          <span className="block truncate text-2xs text-ink-3">
                            {f.date(i.date, 'day')} · {t(`cat.${i.cat}`)}
                            {i.currency !== 'EGP' && <> · {f.money(i.orig, { currency: 'USD', compact: true })}</>}
                          </span>
                        </span>
                        <Money value={i.dir === 'in' ? i.amount : -i.amount} sign className={cn('font-semibold', i.dir === 'in' ? 'text-safe' : 'text-ink')} />
                        <Badge tone={PROV_TONE[prov]} className="w-[4.75rem] justify-center">
                          {t(`cw.prov.${prov}`)}
                        </Badge>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
          <div className="flex gap-2 border-t border-line px-4 py-3">
            <Button className="flex-1 whitespace-nowrap" size="sm" variant="primary" icon={<FlaskConical className="size-3.5" />} onClick={() => nav('/simulate')}>
              {t('nav.simulate')}
            </Button>
            <Button className="flex-1 whitespace-nowrap" size="sm" icon={<Boxes className="size-3.5" />} onClick={() => nav('/world')}>
              {t('nav.world')}
            </Button>
          </div>
        </aside>
      </div>

      <section className={cn(panel, 'mt-3 overflow-hidden')}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
          <div>
            <p className="text-sm font-semibold text-ink">{t('cashnow.grid_title')}</p>
            <p className="text-2xs text-ink-3">{t('cashnow.grid_sub')}</p>
          </div>
          <Segmented
            value={mode}
            onChange={setMode}
            items={[
              { value: 'summary', label: t('cashnow.summary') },
              { value: 'detail', label: t('cashnow.by_category') },
            ]}
          />
        </div>
        <Table className="mt-3">
          <THead>
            <tr>
              <TH className="sticky start-0 z-10 bg-surface">{t('cashnow.line')}</TH>
              {now.weeks.map((w) => (
                <TH key={w.index} align="end" className={cn('cursor-pointer', w.index === sel && 'text-accent', w.breach && 'text-breach')}>
                  <span onClick={() => setSel(w.index)}>
                    {f.week(w.index)}
                    <span className="block font-normal normal-case tracking-normal">{f.date(w.start)}</span>
                  </span>
                </TH>
              ))}
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <TR key={r.key} className={r.strong ? 'bg-surface-2/40' : ''}>
                <TD className={cn('sticky start-0 z-10 whitespace-nowrap bg-surface', r.strong ? 'font-medium text-ink' : 'ps-6 text-ink-2')}>{r.label}</TD>
                {now.weeks.map((w) => {
                  const v = r.get(w)
                  return (
                    <TD key={w.index} align="end" className={cn('text-xs', w.index === sel && 'bg-accent-soft/40', r.key === 'closing' && w.breach && 'bg-breach-soft font-semibold text-breach', r.strong && 'font-medium', v === 0 && 'text-ink-3')}>
                      {v === 0 ? '—' : <Money value={v} className={r.key === 'var' ? (v > 0 ? 'text-safe' : 'text-breach') : ''} sign={r.key === 'var'} />}
                    </TD>
                  )
                })}
              </TR>
            ))}
          </TBody>
        </Table>
        {now.assumptions.length > 0 && (
          <Text tone="faint" size="2xs" className="px-4 py-3">
            {t('cashnow.fx_assumption', { n: now.assumptions.length })}
          </Text>
        )}
      </section>
    </div>
  )
}
