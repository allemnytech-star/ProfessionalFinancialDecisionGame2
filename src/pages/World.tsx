import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronRight,
  Construction,
  Crosshair,
  FlaskConical,
  Gavel,
  GitBranch,
  Home,
  Landmark,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scale,
  TriangleAlert,
  Users,
  Vault,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router'
import { useRiskActions, useView } from '../app/widgets'
import type { CashItem, District, Risk } from '../engine'
import { makeFxPath, toEgp } from '../engine/fx'
import { useFmt } from '../i18n/format'
import { playCue } from '../sound'
import { useDomain, usePrefs } from '../store'
import { Badge, Button, cn, IconButton, Progress, Segmented } from '../ui/primitives'
import { DISTRICT_ICONS, PROV_TONE, provOf, zoneOf, type Zone } from '../app/cashModel'
import { EventCard, Kpi, KVRow, panel, StepTimeline, Tile, TimelinePanel } from '../app/workspace'
import { blockOf, hasWebGL, useReducedMotionPref, type CameraCmd, type DistrictDatum, type Selection } from '../world/Scene'
import RoadScene, { type RoadTick, type RoadTruck } from '../world/RoadScene'

type CamInput = NonNullable<CameraCmd> extends infer U ? (U extends unknown ? Omit<U, 'n'> : never) : never
const ZONES: Zone[] = ['receivables', 'pipeline', 'reserves', 'fx', 'payables', 'tax', 'payroll']
const ZONE_DIR: Record<Zone, 'in' | 'out' | 'none'> = { receivables: 'in', pipeline: 'in', reserves: 'none', fx: 'none', payables: 'out', tax: 'out', payroll: 'out' }

const inZone = (z: Zone, i: CashItem) => (z === 'fx' ? i.currency !== 'EGP' : zoneOf(i) === z)

function useDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const ob = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')))
    ob.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => ob.disconnect()
  }, [])
  return dark
}

/* ------------------------------------------------------------ fallback 2D */

function FlatMap({ districts, selected, onSelect }: { districts: DistrictDatum[]; selected: Selection; onSelect: (s: Selection) => void }) {
  const { t } = useTranslation()
  const all: { id: District; label: string; value: string }[] = [{ id: 'treasury', label: t('district.treasury'), value: '' }, ...districts]
  return (
    <div className="relative size-full p-6" role="img" aria-label={t('world.flat')}>
      <div className="mx-auto grid aspect-square max-h-full grid-cols-3 gap-3">
        {[-14, 0, 14].flatMap((z) =>
          [-14, 0, 14].map((x) => {
            const d = all.find((dd) => {
              const [bx, bz] = blockOf(dd.id)
              return bx === x && bz === z
            })
            if (!d) return <div key={`${x}${z}`} className="rounded-xl bg-safe-soft/60" />
            const sel = selected?.kind === 'district' && selected.id === d.id
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onSelect({ kind: 'district', id: d.id })}
                className={cn('flex flex-col items-center justify-center rounded-xl border text-center', sel ? 'border-accent bg-accent-soft' : 'border-line bg-surface')}
              >
                <span className="text-xs font-semibold text-ink">{d.label}</span>
                <span className="text-2xs text-ink-3 tnum">{d.value}</span>
              </button>
            )
          }),
        )}
      </div>
    </div>
  )
}

/* ----------------------------------------------------------------- page */

export default function World() {
  const { t, i18n } = useTranslation()
  const f = useFmt()
  const nav = useNavigate()
  const ds = useDomain((d) => d.state.dataset)
  const locale = usePrefs((p) => p.locale)
  const { base, scen, scenarioName } = useView()
  const ra = useRiskActions()
  const dark = useDark()
  const reduced = useReducedMotionPref()
  const webgl = useMemo(hasWebGL, [])
  const [wk, setWk] = useState(0)
  const [sel, setSel] = useState<Selection>({ kind: 'district', id: 'treasury' })
  const [playing, setPlaying] = useState(false)
  const [tab, setTab] = useState<'in' | 'out' | 'risks'>('out')
  const [cmd, setCmd] = useState<CameraCmd>(null)
  // 'safe' drops unsigned pipeline inflows; 'expected' is the engine baseline
  const [mode, setMode] = useState<'expected' | 'safe'>('expected')
  const camera = (c: CamInput) => setCmd((prev) => ({ ...c, n: (prev?.n ?? 0) + 1 }) as CameraCmd)

  useEffect(() => playCue('worldEnter'), [])
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => setWk((w) => (w + 1) % base.now.weeks.length), 2400)
    return () => window.clearInterval(id)
  }, [playing, base.now.weeks.length])

  const minCash = ds.policy.minCash
  const weeks = useMemo(() => {
    const raw = base.now.weeks
    if (mode === 'expected') return raw
    let cut = 0
    return raw.map((w) => {
      const opening = w.opening - cut
      const pipe = w.items.filter((i) => provOf(i) === 'uncertain')
      const lost = pipe.reduce((s, i) => s + i.amount, 0)
      cut += lost
      const closing = w.closing - cut
      return { ...w, opening, closing, items: w.items.filter((i) => provOf(i) !== 'uncertain'), totalIn: w.totalIn - lost, breach: closing < minCash }
    })
  }, [base.now.weeks, mode, minCash])
  const week = weeks[wk]
  const hiddenPipe = base.now.weeks[wk].totalIn - week.totalIn
  const prevClosing = wk > 0 ? weeks[wk - 1].closing : week.opening
  const scale = Math.max(...base.now.weeks.map((w) => Math.abs(w.closing)), minCash * 1.6, 1)
  const status: 'safe' | 'watch' | 'breach' = week.closing < minCash ? 'breach' : week.closing < minCash * 1.25 ? 'watch' : 'safe'
  const crateUnit = 25_000_000 // EGP 250K in minor units
  const name = (i: CashItem) => {
    const c = i.clientId ? ds.clients.find((x) => x.id === i.clientId) : undefined
    if (c) return locale === 'ar' ? c.nameAr : c.name
    const v = i.vendorId ? ds.vendors.find((x) => x.id === i.vendorId) : undefined
    if (v) return locale === 'ar' ? v.nameAr : v.name
    return t(i.labelKey)
  }

  const reserves = useMemo(() => {
    const fx = makeFxPath(ds.fx)
    return ds.accounts.reduce((s, a) => s + toEgp(a.balance, a.currency, ds.entity.asOf, fx), 0)
  }, [ds])

  const districts: DistrictDatum[] = useMemo(
    () =>
      ZONES.map((z) => {
        const flow = week.items.filter((i) => inZone(z, i)).reduce((s, i) => s + i.amount, 0)
        const amount = z === 'reserves' ? reserves : flow
        const risk = base.risks.filter((r) => r.district === z).sort((a, b) => b.score - a.score)[0]
        return { id: z, amount, flow, dir: ZONE_DIR[z], risk, label: t(`district.${z}`), value: flow || z === 'reserves' ? f.money(amount, { compact: true }) : '—' }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [week, base, reserves, locale, i18n.language],
  )

  const sorted = useMemo(() => [...week.items].sort((a, b) => b.amount - a.amount), [week])

  // the road shows the rest of the horizon: biggest moves per direction, placed by due date
  const horizon = useMemo(() => weeks.slice(wk).flatMap((w) => w.items), [weeks, wk])
  const road = useMemo(() => {
    const t0 = Date.parse(week.start)
    const day = 864e5
    const pick = (dir: 'in' | 'out') =>
      horizon
        .filter((i) => i.dir === dir)
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 7)
    const trucks: RoadTruck[] = [...pick('in'), ...pick('out')].map((i) => ({
      id: i.id,
      dir: i.dir,
      prov: provOf(i),
      days: (Date.parse(i.date) - t0) / day,
      amount: f.money(i.amount, { compact: true, bare: true }),
      label: name(i),
    }))
    const ticks: RoadTick[] = weeks.slice(wk + 1).map((w, k) => ({ key: w.start, days: (Date.parse(w.start) - t0) / day, label: f.week(wk + 1 + k), breach: w.breach }))
    const horizonDays = Math.max(7, (Date.parse(weeks[weeks.length - 1].end) - t0) / day)
    return { trucks, ticks, horizonDays }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horizon, week, weeks, wk, locale, i18n.language])

  const pressureWeek = weeks.findIndex((w) => w.breach)
  const pw = pressureWeek >= 0 ? weeks[pressureWeek] : null
  const selItem = sel?.kind === 'item' ? horizon.find((i) => i.id === sel.id) : undefined
  const selDistrict: District | null = sel?.kind === 'district' ? sel.id : null
  // a van belongs to a week; when scrubbing away, fall back to its district
  useEffect(() => {
    if (sel?.kind === 'item' && !horizon.some((i) => i.id === sel.id)) setSel(null)
  }, [horizon, sel])

  const select = (s: Selection) => setSel(s)
  const totalIn = week.totalIn
  const totalOut = week.totalOut
  const net = totalIn - totalOut
  const headroom = week.closing - minCash

  return (
    <div className="relative flex flex-col bg-scene-ground lg:block lg:h-[calc(100dvh-4rem)] lg:min-h-[40rem] lg:overflow-hidden">
      {/* world */}
      <div className="relative h-[62vh] lg:absolute lg:inset-0 lg:h-auto">
        {webgl ? (
          <RoadScene
            trucks={road.trucks}
            ticks={road.ticks}
            horizonDays={road.horizonDays}
            status={status}
            cover={week.closing / minCash}
            vaultTitle={`${t('district.treasury')} · ${locale === 'ar' ? ds.entity.nameAr : ds.entity.name}`}
            vaultValue={f.money(week.closing, { compact: true })}
            laneIn={t('cw.lane_in')}
            laneOut={t('cw.lane_out')}
            selected={sel}
            onSelect={select}
            fog={mode === 'safe' ? { label: hiddenPipe > 0 ? t('cw.fog_label', { amount: f.money(hiddenPipe, { compact: true }) }) : t('cw.fog_empty'), onReveal: () => setMode('expected') } : null}
            dark={dark}
            reduced={reduced}
            cmd={cmd}
          />
        ) : (
          <FlatMap districts={districts} selected={sel} onSelect={select} />
        )}
      </div>

      {/* top overlays */}
      <div className="pointer-events-none relative z-30 flex flex-col gap-3 p-3 lg:absolute lg:inset-x-0 lg:top-0 lg:flex-row lg:items-start">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[46rem] lg:shrink xl:w-[52rem]">
          <Kpi
            icon={<Wallet className="size-5" />}
            label={t('cw.closing')}
            value={f.money(week.closing, { compact: true })}
            delta={
              <span className="inline-flex items-center gap-0.5">
                {week.closing >= prevClosing ? <ArrowUpRight className="size-3" /> : <ArrowDownLeft className="size-3" />}
                {f.money(Math.abs(week.closing - prevClosing), { compact: true, bare: true })}
              </span>
            }
            deltaTone={week.closing >= prevClosing ? 'safe' : 'breach'}
            sub={`${f.week(wk)} · ${f.date(week.end, 'short')}`}
          />
          <Kpi
            icon={<ArrowLeftRight className="size-5" />}
            label={t('cw.net')}
            value={f.money(net, { compact: true, sign: true })}
            sub={`${f.week(wk)} · ${t('cw.moves', { n: week.items.length })}`}
            delta={t(`cw.prov.${scen ? 'simulated' : 'expected'}`)}
            deltaTone={net >= 0 ? 'safe' : 'watch'}
          />
          <Kpi
            icon={<TriangleAlert className="size-5" />}
            label={t('cw.headroom')}
            value={f.money(headroom, { compact: true, sign: true })}
            delta={t(`status.${status}`)}
            deltaTone={status === 'safe' ? 'safe' : status}
            sub={`${t('cw.min_buffer')} ${f.money(minCash, { compact: true })}`}
          />
        </div>

        <div className="hidden flex-1 lg:block" />

        <div className={cn(panel, 'pointer-events-auto flex shrink-0 items-center gap-2 self-start p-1.5')} title={t(`cw.mode_hint_${mode}`)}>
          <Segmented
            label={t('cw.mode')}
            value={mode}
            onChange={setMode}
            items={[
              { value: 'expected', label: t('cw.mode_expected') },
              { value: 'safe', label: t('cw.mode_safe') },
            ]}
          />
        </div>

        <div className={cn(panel, 'hidden shrink-0 flex-col p-1 lg:flex')} role="toolbar" aria-label={t('cw.hint')} title={t('cw.hint')}>
          <IconButton label={t('cw.zoom_in')} onClick={() => camera({ type: 'zoom', factor: 1.3 })}>
            <Plus className="size-4" />
          </IconButton>
          <IconButton label={t('cw.zoom_out')} onClick={() => camera({ type: 'zoom', factor: 1 / 1.3 })}>
            <Minus className="size-4" />
          </IconButton>
          <span className="mx-2 my-1 h-px bg-line" />
          <IconButton label={t('cw.rotate_l')} onClick={() => camera({ type: 'rotate', delta: Math.PI / 4 })}>
            <RotateCcw className="size-4" />
          </IconButton>
          <IconButton label={t('cw.rotate_r')} onClick={() => camera({ type: 'rotate', delta: -Math.PI / 4 })}>
            <RotateCw className="size-4" />
          </IconButton>
          <span className="mx-2 my-1 h-px bg-line" />
          <IconButton label={t('cw.home')} onClick={() => camera({ type: 'home' })}>
            <Home className="size-4" />
          </IconButton>
        </div>

        {sel && (
          <DetailPanel
            key={sel.kind === 'item' ? sel.id : sel.id}
            wk={wk}
            sel={sel}
            item={selItem}
            district={selDistrict}
            districts={districts}
            itemsHere={selDistrict && selDistrict !== 'treasury' ? sorted.filter((i) => inZone(selDistrict as Zone, i)) : sorted}
            weekClosing={week.closing}
            weekStart={week.start}
            minCash={minCash}
            reserves={reserves}
            totalIn={totalIn}
            totalOut={totalOut}
            status={status}
            risks={base.risks}
            ghost={scen ? { name: scenarioName ?? '', closing: scen.now.weeks[wk].closing } : null}
            crateUnit={crateUnit}
            name={name}
            onClose={() => setSel(null)}
            onLocate={() => {
              if (sel.kind === 'item') camera({ type: 'locate' })
              else {
                const [x, z] = blockOf(sel.id)
                camera({ type: 'focus', x, z })
              }
            }}
            onSelect={select}
            onSimulate={(r) => ra.simulate(r.interventions.slice(0, 1).map((iv) => iv.lever))}
            onDecide={(r) => ra.decide(r)}
            onDrivers={() => nav('/drivers')}
          />
        )}
      </div>

      {/* bottom overlays */}
      <div className="pointer-events-none relative z-30 flex flex-col gap-3 p-3 lg:absolute lg:inset-x-0 lg:bottom-0 lg:flex-row lg:items-end">
        <TimelinePanel
          className="flex-1"
          icon={<GitBranch className="size-4" />}
          title={t('cw.timeline')}
          playing={playing}
          onPlay={() => setPlaying((v) => !v)}
          meta={`${scenarioName ? `${scenarioName} · ${t('cw.prov.simulated')}` : t('shell.baseline')} · ${locale === 'ar' ? ds.entity.nameAr : ds.entity.name}`}
          aside={
            <EventCard
              icon={pw ? <TriangleAlert className="size-5" /> : <Check className="size-5" />}
              tone={pw ? 'breach' : 'safe'}
              title={pw ? `${f.week(pressureWeek)} · ${t('cw.pressure')}` : t('cw.no_pressure')}
              body={pw ? t('cw.pressure_gap', { gap: f.money(minCash - pw.closing, { compact: true }) }) : t('cw.no_pressure_body')}
              meta={pw ? `${f.date(pw.end, 'short')} · ${pressureWeek - wk > 0 ? t('cw.weeks_ahead', { n: pressureWeek - wk }) : t('cw.this_week')}` : undefined}
              onClick={
                pw
                  ? () => {
                      setWk(pressureWeek)
                      setSel({ kind: 'district', id: 'treasury' })
                    }
                  : undefined
              }
            />
          }
        >
          <StepTimeline steps={weeks.map((w, i) => ({ key: w.start, label: f.week(i), sub: f.date(w.end, 'short'), breach: w.breach }))} current={wk} onSelect={setWk} />
        </TimelinePanel>

        <FlowList
          tab={tab}
          setTab={setTab}
          items={sorted}
          risks={base.risks}
          weekLabel={`${f.week(wk)} · ${f.date(week.end, 'short')}`}
          name={name}
          selectedId={sel?.kind === 'item' ? sel.id : null}
          onItem={(id) => setSel({ kind: 'item', id })}
          onRisk={(r) => {
            if (r.week !== null) setWk(r.week)
            setSel({ kind: 'district', id: r.district })
          }}
        />
      </div>
    </div>
  )
}

/* --------------------------------------------------------- detail panel */

function DetailPanel(p: {
  wk: number
  sel: NonNullable<Selection>
  item?: CashItem
  district: District | null
  districts: DistrictDatum[]
  itemsHere: CashItem[]
  weekClosing: number
  weekStart: string
  minCash: number
  reserves: number
  totalIn: number
  totalOut: number
  status: 'safe' | 'watch' | 'breach'
  risks: Risk[]
  ghost: { name: string; closing: number } | null
  crateUnit: number
  name: (i: CashItem) => string
  onClose: () => void
  onLocate: () => void
  onSelect: (s: Selection) => void
  onSimulate: (r: Risk) => void
  onDecide: (r: Risk) => void
  onDrivers: () => void
}) {
  const { t } = useTranslation()
  const f = useFmt()
  const ds = useDomain((d) => d.state.dataset)
  const locale = usePrefs((pp) => pp.locale)

  let eyebrow = ''
  let title = ''
  let subtitle = ''
  let Icon = Landmark
  let statusChip: ReactNode = null
  let statusText = ''
  let body: ReactNode = null
  let risk: Risk | undefined

  if (p.sel.kind === 'item' && p.item) {
    const i = p.item
    const zone = zoneOf(i)
    const prov = provOf(i)
    const client = i.clientId ? ds.clients.find((c) => c.id === i.clientId) : undefined
    Icon = DISTRICT_ICONS[zone]
    eyebrow = `${t(i.dir === 'in' ? 'cw.cash_in' : 'cw.cash_out')} · ${t(`district.${zone}`)}`
    title = p.name(i)
    subtitle = `${t(i.labelKey)}${i.ref ? ` · ${i.ref}` : ''}`
    statusChip = <Badge tone={PROV_TONE[prov]}>{t(`cw.prov.${prov}`)}</Badge>
    statusText = i.dir === 'in' ? t('cw.to_treasury', { from: t(`district.${zone}`) }) : t('cw.from_treasury', { to: t(`district.${zone}`) })
    const basis = prov === 'uncertain' ? t('cw.basis.uncertain') : prov === 'committed' ? t('cw.basis.committed') : client ? t('cw.basis.expected_client', { late: client.avgDaysLate }) : t('cw.basis.expected')
    risk = p.risks.find((r) => r.district === zone)
    body = (
      <>
        <div className="px-4 pb-1">
          <Progress value={Math.min(100, (i.amount / Math.max(1, i.dir === 'in' ? p.totalIn : p.totalOut)) * 100)} tone={i.dir === 'in' ? 'safe' : 'accent'} className="h-1" />
          <p className="mt-1 text-end text-2xs text-ink-3">
            {Math.round((i.amount / Math.max(1, i.dir === 'in' ? p.totalIn : p.totalOut)) * 100)}% {t('cw.of_total', { total: f.money(i.dir === 'in' ? p.totalIn : p.totalOut, { compact: true }) })}
          </p>
        </div>
        <div className="divide-y divide-line/60 px-4">
          <KVRow k={t('cw.kv.amount')} v={<span className={i.dir === 'in' ? 'text-safe' : ''}>{f.money(i.dir === 'in' ? i.amount : -i.amount, { sign: true })}</span>} />
          {i.currency !== 'EGP' && <KVRow k={t('cw.kv.original')} v={f.money(i.orig, { currency: i.currency as 'USD' })} />}
          <KVRow k={t('cw.kv.date')} v={f.date(i.date, 'day')} />
          <KVRow k={t('cw.kv.week')} v={f.week(p.wk)} />
          <KVRow k={t('cw.kv.category')} v={t(`cat.${i.cat}`)} />
          <KVRow k={t('cw.kv.counterparty')} v={p.name(i)} />
          <KVRow k={t('cw.kv.basis')} v={<span className="font-normal text-ink-2">{basis}</span>} />
          {i.currency !== 'EGP' && <KVRow k="FX" v={<span className="font-normal text-ink-2">{t('cw.basis.fx')}</span>} />}
          <KVRow k={t('cw.kv.source')} v={<span className="font-normal text-ink-2">{t('cw.source_seed')}</span>} />
        </div>
      </>
    )
  } else if (p.district === 'treasury') {
    const top = p.itemsHere.filter((i) => i.dir === 'out')[0]
    risk = p.risks.find((r) => r.district === 'treasury')
    eyebrow = `${t('district.treasury')} · ${f.week(p.wk)}`
    title = locale === 'ar' ? ds.entity.nameAr : ds.entity.name
    subtitle = `${t('world.week_of', { week: f.week(p.wk), date: f.date(p.weekStart, 'short') })} · ${t('cw.accounts', { n: ds.accounts.length })}`
    statusChip = (
      <Badge tone={p.status} dot>
        {t(`status.${p.status}`)}
      </Badge>
    )
    statusText = `${f.money(Math.abs(p.weekClosing - p.minCash), { compact: true })} ${p.weekClosing < p.minCash ? t('cw.below') : t('cw.above')}`
    body = (
      <>
        <div className="grid grid-cols-2 gap-2 px-4">
          <Tile label={t('cw.closing')} value={f.money(p.weekClosing, { compact: true })} bar={(p.weekClosing / p.minCash) * 50} tone={p.status === 'safe' ? 'accent' : p.status} />
          <Tile label={t('cw.min_buffer')} value={f.money(p.minCash, { compact: true })} bar={50} tone="breach" />
          <Tile label={t('cw.cash_in')} value={f.money(p.totalIn, { compact: true })} />
          <Tile label={t('cw.cash_out')} value={f.money(p.totalOut, { compact: true })} />
        </div>
        {p.ghost && (
          <div className="mx-4 mt-2 flex items-center justify-between rounded-lg border border-info/25 bg-info-soft px-3 py-2 text-xs">
            <span className="truncate text-info">{p.ghost.name}</span>
            <span className="flex items-center gap-2 font-semibold text-ink tnum">
              {f.money(p.ghost.closing, { compact: true })}
              <Badge tone="info">{t('cw.prov.simulated')}</Badge>
            </span>
          </div>
        )}
        {top && (
          <div className="mx-4 mt-3 rounded-lg border border-line bg-surface p-3">
            <p className="text-2xs font-semibold uppercase tracking-wider text-ink-3">{t('cw.why')}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-2">{t('cw.why_body', { out: f.money(p.totalOut, { compact: true }), in: f.money(p.totalIn, { compact: true }), top: `${p.name(top)} (${f.money(top.amount, { compact: true })})` })}</p>
          </div>
        )}
        <ItemRows items={p.itemsHere} name={p.name} onSelect={(id) => p.onSelect({ kind: 'item', id })} />
        <div className="mx-4 mt-1 flex items-center gap-3 border-t border-line pt-3 text-xs">
          <span className="font-semibold text-ink">{t('cw.coverage')}</span>
          <Progress value={Math.max(0, Math.min(100, (p.weekClosing / p.minCash) * 100))} tone={p.status === 'safe' ? 'safe' : p.status} className="h-1.5 flex-1" />
          <span className="font-semibold text-ink tnum">{Math.round((p.weekClosing / p.minCash) * 100)}%</span>
        </div>
      </>
    )
  } else if (p.district) {
    const z = p.district as Zone
    const d = p.districts.find((dd) => dd.id === z)
    risk = d?.risk
    Icon = DISTRICT_ICONS[z]
    eyebrow = `${t('cw.district')} · ${f.week(p.wk)}`
    title = t(`district.${z}`)
    subtitle = t(`district.${z}_desc`)
    statusChip = risk ? (
      <Badge tone={risk.severity} dot>
        {t(`severity.${risk.severity}`)}
      </Badge>
    ) : (
      <Badge tone="safe" dot>
        {t('status.safe')}
      </Badge>
    )
    statusText = t('cw.moves', { n: p.itemsHere.length })
    const total = z === 'reserves' ? p.reserves : (d?.flow ?? 0)
    const denom = ZONE_DIR[z] === 'in' ? p.totalIn : ZONE_DIR[z] === 'out' ? p.totalOut : p.totalIn + p.totalOut
    body = (
      <>
        <div className="grid grid-cols-2 gap-2 px-4">
          <Tile label={z === 'reserves' ? t('world.balance') : t('world.this_week')} value={f.money(total, { compact: true })} bar={z === 'reserves' ? undefined : denom ? (total / denom) * 100 : 0} />
          <Tile label={t('cw.items')} value={p.itemsHere.length} of={t('cw.crate', { v: f.money(p.crateUnit, { compact: true }) })} />
          {risk && <Tile label={t('cw.risk_score')} value={`${Math.round(risk.probability * 100)}%`} of={f.money(risk.impact, { compact: true })} bar={risk.probability * 100} tone={risk.severity} />}
          {risk && <Tile label={t('cw.kv.week')} value={risk.week !== null ? f.week(risk.week) : '—'} />}
        </div>
        {risk && (
          <div className="mx-4 mt-3 rounded-lg border border-line bg-surface p-3">
            <p className="text-xs font-semibold text-ink">{t(`risk.${risk.kind}.title`, risk.params)}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-2">{t(`risk.${risk.kind}.why`, risk.params)}</p>
          </div>
        )}
        <ItemRows items={p.itemsHere} name={p.name} onSelect={(id) => p.onSelect({ kind: 'item', id })} />
      </>
    )
  }

  return (
    <aside className={cn(panel, 'flex max-h-[calc(100dvh-4rem-17rem)] min-h-0 w-full shrink-0 flex-col overflow-hidden lg:w-[22rem]')} aria-label={title}>
      <div className="flex items-start gap-3 px-4 pt-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-2xs font-semibold uppercase tracking-wider text-accent">{eyebrow}</p>
          <p className="truncate text-base font-semibold leading-snug text-ink">{title}</p>
          <p className="truncate text-2xs text-ink-3">{subtitle}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <IconButton label={t('cw.locate')} onClick={p.onLocate}>
            <Crosshair className="size-4" />
          </IconButton>
          <IconButton label={t('common.close')} onClick={p.onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
      </div>
      <div className="flex items-center gap-2 px-4 py-3">
        {statusChip}
        <span className="truncate text-2xs text-ink-2">{statusText}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">{body}</div>
      {risk && (
        <div className="flex gap-2 border-t border-line px-4 py-3">
          <Button className="flex-1 whitespace-nowrap" size="sm" variant="primary" icon={<FlaskConical className="size-3.5" />} disabled={!risk.interventions.length} onClick={() => p.onSimulate(risk)}>
            {t('world.simulate')}
          </Button>
          <Button className="flex-1 whitespace-nowrap" size="sm" icon={<Gavel className="size-3.5" />} onClick={() => p.onDecide(risk)}>
            {t('world.decide')}
          </Button>
          {p.district === 'treasury' && (
            <IconButton label={t('cw.drivers')} onClick={p.onDrivers}>
              <GitBranch className="size-4" />
            </IconButton>
          )}
        </div>
      )}
    </aside>
  )
}

function ItemRows({ items, name, onSelect }: { items: CashItem[]; name: (i: CashItem) => string; onSelect: (id: string) => void }) {
  const { t } = useTranslation()
  const f = useFmt()
  return (
    <div className="px-4 pt-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-ink">{t('world.items')}</p>
        <p className="text-2xs text-ink-3">EGP</p>
      </div>
      {items.length === 0 ? (
        <p className="py-3 text-xs text-ink-3">{t('world.no_items')}</p>
      ) : (
        <ul className="mt-1">
          {items.slice(0, 5).map((i) => {
            const prov = provOf(i)
            const Icon = DISTRICT_ICONS[zoneOf(i)]
            return (
              <li key={i.id}>
                <button type="button" onClick={() => onSelect(i.id)} className="flex w-full items-center gap-2.5 rounded-md px-1 py-1.5 text-start text-xs hover:bg-surface-2">
                  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', i.dir === 'in' ? 'bg-safe-soft text-safe' : 'bg-accent-soft text-accent')}>
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">{name(i)}</span>
                  <span className={cn('font-semibold tnum', i.dir === 'in' ? 'text-safe' : 'text-ink')}>{f.money(i.dir === 'in' ? i.amount : -i.amount, { compact: true, sign: true })}</span>
                  <Badge tone={PROV_TONE[prov]} className="w-[4.75rem] justify-center">
                    {t(`cw.prov.${prov}`)}
                  </Badge>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ flow list */

function FlowList(p: {
  tab: 'in' | 'out' | 'risks'
  setTab: (t: 'in' | 'out' | 'risks') => void
  items: CashItem[]
  risks: Risk[]
  weekLabel: string
  name: (i: CashItem) => string
  selectedId: string | null
  onItem: (id: string) => void
  onRisk: (r: Risk) => void
}) {
  const { t } = useTranslation()
  const f = useFmt()
  const ins = p.items.filter((i) => i.dir === 'in')
  const outs = p.items.filter((i) => i.dir === 'out')
  const tabs = [
    { v: 'in' as const, label: t('cw.inflows'), n: ins.length },
    { v: 'out' as const, label: t('cw.outflows'), n: outs.length },
    { v: 'risks' as const, label: t('cw.risks'), n: p.risks.length },
  ]
  const rows = p.tab === 'in' ? ins : outs
  return (
    <section className={cn(panel, 'w-full shrink-0 p-3 lg:w-[30rem]')} aria-label={t('cw.timeline')}>
      <div className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <ArrowLeftRight className="size-4" />
        </span>
        <div className="flex rounded-lg bg-surface-2 p-0.5" role="tablist">
          {tabs.map((tb) => (
            <button
              key={tb.v}
              type="button"
              role="tab"
              aria-selected={p.tab === tb.v}
              onClick={() => p.setTab(tb.v)}
              className={cn('flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors', p.tab === tb.v ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink')}
            >
              {tb.label}
              <span className={cn('tnum', tb.v === 'risks' && tb.n ? 'text-breach' : 'text-accent')}>{tb.n}</span>
            </button>
          ))}
        </div>
        <span className="ms-auto text-2xs text-ink-3">{p.weekLabel}</span>
      </div>
      <ul className="mt-2 h-40 overflow-y-auto">
        {p.tab === 'risks' ? (
          p.risks.length === 0 ? (
            <li className="py-6 text-center text-xs text-ink-3">{t('cw.no_risks')}</li>
          ) : (
            p.risks.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => p.onRisk(r)} className="grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 rounded-md px-2 py-2 text-start hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-ink">{t(`risk.${r.kind}.title`, r.params)}</span>
                    <span className="block truncate text-2xs text-ink-3">
                      {t(`district.${r.district}`)}
                      {r.week !== null ? ` · ${f.week(r.week)}` : ''}
                    </span>
                  </span>
                  <Badge tone={r.severity} dot>
                    {t(`severity.${r.severity}`)}
                  </Badge>
                  <ChevronRight className="size-4 text-ink-3 rtl:rotate-180" />
                </button>
              </li>
            ))
          )
        ) : rows.length === 0 ? (
          <li className="py-6 text-center text-xs text-ink-3">{t('cw.no_moves')}</li>
        ) : (
          rows.map((i) => {
            const prov = provOf(i)
            const zone = zoneOf(i)
            return (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => p.onItem(i.id)}
                  className={cn('grid w-full grid-cols-[minmax(0,1fr)_6.5rem_auto_auto_auto] items-center gap-3 rounded-md px-2 py-1.5 text-start transition-colors', p.selectedId === i.id ? 'bg-accent-soft' : 'hover:bg-surface-2')}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-ink">{p.name(i)}</span>
                    <span className="block truncate text-2xs text-ink-3">{t(`cat.${i.cat}`)}</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 text-2xs text-ink-2" title={i.dir === 'in' ? t('cw.to_treasury', { from: t(`district.${zone}`) }) : t('cw.from_treasury', { to: t(`district.${zone}`) })}>
                    {i.dir === 'in' ? <ArrowDownLeft className="size-3 shrink-0 text-safe" /> : <ArrowUpRight className="size-3 shrink-0 text-accent" />}
                    <span className="truncate">{t(`district.${zone}`)}</span>
                  </span>
                  <Badge tone={PROV_TONE[prov]}>{t(`cw.prov.${prov}`)}</Badge>
                  <span className={cn('w-16 text-end text-xs font-semibold tnum', i.dir === 'in' ? 'text-safe' : 'text-ink')}>{f.money(i.amount, { compact: true, bare: true })}</span>
                  <ChevronRight className="size-4 text-ink-3 rtl:rotate-180" />
                </button>
              </li>
            )
          })
        )}
      </ul>
    </section>
  )
}
