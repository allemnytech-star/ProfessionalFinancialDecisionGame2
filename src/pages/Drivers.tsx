import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronRight, FlaskConical } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { leverText } from '../app/labels'
import { drivers } from '../engine'
import type { DriverNode } from '../engine/drivers'
import { committedLevers } from '../governance/policy'
import { useFmt } from '../i18n/format'
import { useDomain, useSim } from '../store'
import { C, ChartTooltip } from '../ui/charts'
import { Badge, Button, Card, CardHeader, cn, Money, Segmented, Text } from '../ui/primitives'
import { useNavigate } from 'react-router'

function NodeValue({ n }: { n: DriverNode }) {
  const { t } = useTranslation()
  const f = useFmt()
  if (n.kind === 'money') return <Money value={n.value} />
  if (n.kind === 'days') return <span className="tnum">{t('kpi.days', { n: n.value })}</span>
  if (n.kind === 'ratio') return <span className="tnum">{f.pct(n.value, 0)}</span>
  return <span className="tnum">{f.num(n.value)}</span>
}

function Tree({ node, depth = 0, total }: { node: DriverNode; depth?: number; total: number }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(depth < 2)
  const has = !!node.children?.length
  const share = node.kind === 'money' && total > 0 ? Math.min(1, Math.abs(node.value) / total) : null
  return (
    <li>
      <button
        type="button"
        onClick={() => has && setOpen(!open)}
        className={cn('group flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start transition-colors', has ? 'hover:bg-surface-2' : 'cursor-default')}
        aria-expanded={has ? open : undefined}
      >
        <ChevronRight className={cn('size-3.5 shrink-0 text-ink-3 transition-transform flip-rtl', open && 'rotate-90', !has && 'invisible')} />
        <span className={cn('flex-1 truncate text-sm', depth === 0 ? 'font-semibold text-ink' : 'text-ink-2')}>{t(`driver.${node.id}`)}</span>
        {share !== null && depth > 0 && (
          <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-surface-3 sm:block" aria-hidden>
            <span className="block h-full rounded-full bg-accent/60" style={{ width: `${share * 100}%` }} />
          </span>
        )}
        <span className={cn('min-w-24 text-end text-sm', depth === 0 ? 'font-semibold' : 'font-medium text-ink')}>
          <NodeValue n={node} />
        </span>
      </button>
      {has && open && (
        <ul className="ms-4 border-s border-line ps-2">
          {node.children!.map((c) => (
            <Tree key={c.id} node={c} depth={depth + 1} total={total} />
          ))}
        </ul>
      )}
    </li>
  )
}

export default function Drivers() {
  const { t } = useTranslation()
  const f = useFmt()
  const nav = useNavigate()
  const state = useDomain((d) => d.state)
  const addLever = useSim((s) => s.addLever)
  const [metric, setMetric] = useState<'min' | 'ahead'>('min')
  const res = useMemo(() => drivers(state.dataset, committedLevers(state)), [state])
  const total = Math.max(...(res.tree.children ?? []).map((c) => Math.abs(c.value)), 1)
  const data = res.sensitivities
    .map((s) => ({
      id: s.id,
      name: t(`sens.${s.id}`),
      v: metric === 'min' ? s.deltaMin : s.deltaAhead,
      s,
    }))
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v))

  return (
    <div>
      <PageHeader stages={['understand']} title={t('drivers.title')} subtitle={t('drivers.subtitle')} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader title={t('drivers.tree')} subtitle={t('drivers.tree_sub')} />
          <ul>
            <Tree node={res.tree} total={total} />
          </ul>
        </Card>
        <Card>
          <CardHeader
            title={t('drivers.sensitivity')}
            subtitle={t('drivers.sensitivity_sub')}
            actions={
              <Segmented
                label={t('drivers.metric')}
                value={metric}
                onChange={setMetric}
                items={[
                  { value: 'min', label: t('drivers.metric_min') },
                  { value: 'ahead', label: t('drivers.metric_ahead') },
                ]}
              />
            }
          />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 4 }}>
                <CartesianGrid stroke={C.line} strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" reversed={f.rtl} tick={{ fill: C.ink3, fontSize: 11 }} tickFormatter={(v: number) => f.money(v, { compact: true, bare: true })} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={150} orientation={f.rtl ? 'right' : 'left'} tick={{ fill: C.ink2, fontSize: 11 }} axisLine={false} tickLine={false} />
                <ReferenceLine x={0} stroke={C.ink3} />
                <Tooltip
                  cursor={{ fill: 'var(--color-surface-2)' }}
                  content={({ active, payload }) => (
                    <ChartTooltip
                      active={active}
                      label={payload?.[0]?.payload?.name}
                      rows={
                        payload?.length
                          ? [
                              {
                                name: t('drivers.delta'),
                                value: f.money(Number(payload[0].value), {
                                  compact: true,
                                  sign: true,
                                }),
                              },
                            ]
                          : []
                      }
                    />
                  )}
                />
                <Bar dataKey="v" radius={3} isAnimationActive={false}>
                  {data.map((d) => (
                    <Cell key={d.id} fill={d.v >= 0 ? C.safe : C.breach} fillOpacity={0.75} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {data.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{leverText(d.s.lever, t, f)}</p>
                  <p className="text-2xs text-ink-3">
                    {t('drivers.metric_min')}: <Money value={d.s.deltaMin} sign /> · {t('drivers.metric_ahead')}: <Money value={d.s.deltaAhead} sign />
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={d.v >= 0 ? 'safe' : 'breach'}>{d.v >= 0 ? t('drivers.helps') : t('drivers.hurts')}</Badge>
                  <Button
                    size="xs"
                    variant="ghost"
                    icon={<FlaskConical className="size-3" />}
                    onClick={() => {
                      addLever({
                        ...d.s.lever,
                        id: `sens-${d.id}-${Date.now().toString(36)}`,
                      })
                      nav('/simulate')
                    }}
                  >
                    {t('risk.simulate')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <Text tone="faint" size="xs" className="mt-3">
            {t('drivers.method')}
          </Text>
        </Card>
      </div>
    </div>
  )
}
