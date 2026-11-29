import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { GraduationCap, Lightbulb } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { learn } from '../engine'
import { useFmt } from '../i18n/format'
import { useDomain } from '../store'
import { C, ChartTooltip, Legend, useChartAxes } from '../ui/charts'
import { Card, CardHeader, EmptyState, Progress, Stat, Text } from '../ui/primitives'

export default function Learning() {
  const { t } = useTranslation()
  const f = useFmt()
  const ax = useChartAxes()
  const state = useDomain((s) => s.state)
  const res = useMemo(() => learn(state.dataset, state.outcomes), [state.dataset, state.outcomes])
  const data = res.trend.map((w) => ({
    label: f.date(w.weekStart),
    band: [w.p10, w.p90],
    forecast: w.forecast,
    actual: w.actual,
    p10: w.p10,
    p90: w.p90,
  }))
  return (
    <div>
      <PageHeader stages={['learn']} title={t('learn.title')} subtitle={t('learn.subtitle')} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <Stat label={t('learn.mape')} value={f.pct(res.mape, 1)} sub={t('learn.mape_sub')} tone={res.mape < 0.05 ? 'safe' : 'watch'} />
        </Card>
        <Card>
          <Stat label={t('learn.bias')} value={f.pct(res.bias, 1)} sub={res.bias > 0 ? t('learn.optimistic') : t('learn.conservative')} />
        </Card>
        <Card>
          <Stat label={t('learn.coverage')} value={f.pct(res.coverage)} sub={t('learn.coverage_sub')} tone={res.coverage >= 0.75 ? 'safe' : 'watch'} />
        </Card>
        <Card>
          <Stat
            label={t('learn.hit_rate')}
            value={res.decisionHitRate === null ? '—' : f.pct(res.decisionHitRate)}
            sub={
              res.avgRealization === null
                ? t('learn.no_outcomes')
                : t('learn.realization', {
                    pct: f.pct(res.avgRealization),
                    days: f.num(res.avgTimingDays ?? 0, 1),
                  })
            }
          />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader title={t('learn.accuracy')} subtitle={t('learn.accuracy_sub')} />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid {...ax.grid} />
                <XAxis dataKey="label" {...ax.x} interval={3} />
                <YAxis {...ax.y} domain={['dataMin', 'dataMax']} />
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
                                  name: t('learn.forecast'),
                                  value: f.money(p.forecast, { compact: true }),
                                  color: C.accent,
                                },
                                {
                                  name: t('learn.actual'),
                                  value: f.money(p.actual, { compact: true }),
                                  color: C.ink,
                                },
                                {
                                  name: 'P10–P90',
                                  value: `${f.money(p.p10, { compact: true, bare: true })} – ${f.money(p.p90, { compact: true, bare: true })}`,
                                },
                              ]
                            : []
                        }
                      />
                    )
                  }}
                />
                <Area dataKey="band" stroke="none" fill={C.accent} fillOpacity={0.12} isAnimationActive={false} />
                <Line dataKey="forecast" stroke={C.accent} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
                <Line dataKey="actual" stroke={C.ink} strokeWidth={2} dot={{ r: 2, fill: C.ink }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2">
            <Legend
              items={[
                { label: t('learn.actual'), color: C.ink },
                { label: t('learn.forecast'), color: C.accent, dashed: true },
                { label: t('learn.band'), color: C.accentSoft },
              ]}
            />
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t('learn.calibration')} subtitle={t('learn.calibration_sub')} />
            <ul className="space-y-3">
              {res.calibration.map((c) => (
                <li key={c.bucket}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-ink-2">
                      {t(`learn.bucket.${c.bucket}`, {
                        defaultValue: c.bucket,
                      })}
                    </span>
                    <span className="tnum text-ink">
                      {f.pct(c.observed)} <span className="text-ink-3">/ {f.pct(c.expected)}</span>
                    </span>
                  </div>
                  <Progress value={c.observed} tone={Math.abs(c.observed - c.expected) < 0.1 ? 'safe' : 'watch'} />
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title={t('learn.lessons')} subtitle={t('learn.lessons_sub')} />
            {state.lessons.length === 0 ? (
              <EmptyState icon={<GraduationCap className="size-5" />} title={t('learn.no_lessons')} body={t('learn.no_lessons_body')} />
            ) : (
              <ul className="space-y-3">
                {[...state.lessons].reverse().map((l) => (
                  <li key={l.id} className="flex gap-2.5">
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-watch" />
                    <div>
                      <Text size="xs">{t(l.key, l.params)}</Text>
                      <p className="text-2xs text-ink-3">{f.time(l.at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
