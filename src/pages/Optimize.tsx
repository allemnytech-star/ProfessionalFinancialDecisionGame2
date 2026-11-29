import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { CircleCheck, FlaskConical, Gavel, OctagonX, Target } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useCommands } from '../app/commands'
import { leverText, uid } from '../app/labels'
import type { Constraints, Goal, Plan } from '../engine'
import { runOptimize } from '../engine/client'
import { committedLevers } from '../governance/policy'
import { useFmt } from '../i18n/format'
import { playCue } from '../sound'
import { useDomain, useSim } from '../store'
import { Badge, Button, Card, CardHeader, cn, EmptyState, Eyebrow, Money, Progress, Segmented, Slider, Table, TBody, TD, TH, THead, Text, Toggle, TR } from '../ui/primitives'

export default function Optimize() {
  const { t } = useTranslation()
  const f = useFmt()
  const nav = useNavigate()
  const cmd = useCommands()
  const state = useDomain((d) => d.state)
  const sim = useSim()
  const [goal, setGoal] = useState<Goal>('max_min_cash')
  const [c, setC] = useState<Constraints>({
    noLayoffs: true,
    maxCost: 150_000_00,
    minServiceLevel: 0.75,
  })
  const [busy, setBusy] = useState(false)
  const res = sim.opt

  const run = async () => {
    setBusy(true)
    playCue('simStart')
    try {
      const r = await runOptimize(state.dataset, committedLevers(state), goal, c)
      sim.set({ opt: r })
      playCue('simComplete')
    } finally {
      setBusy(false)
    }
  }

  const toDecision = (chosen: Plan) => {
    if (!res) return
    const options = res.plans.map((p, i) => ({
      id: uid('opt'),
      labelKey: `decision.plan_${i + 1}`,
      levers: p.levers,
      expectedMinCashDelta: p.deltaMin,
      cost: p.cost,
    }))
    const chosenOpt = options[res.plans.findIndex((p) => p.id === chosen.id)]
    const none = {
      id: uid('opt'),
      labelKey: 'decision.do_nothing',
      levers: [],
      expectedMinCashDelta: 0,
      cost: 0,
    }
    cmd.createDecision({
      title: t('opt.decision_title'),
      rationale: t('opt.decision_rationale', {
        goal: t(`opt.goal.${goal}`),
        delta: f.money(chosen.deltaMin, { compact: true, sign: true }),
        cost: f.money(chosen.cost, { compact: true }),
      }),
      riskId: 'risk-min-cash',
      options: [...options, none],
      chosenOptionId: chosenOpt.id,
    })
    nav('/decisions')
  }

  return (
    <div>
      <PageHeader stages={['simulate', 'decide']} title={t('opt.title')} subtitle={t('opt.subtitle')} />
      <div className="grid gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader title={t('opt.setup')} />
          <div className="space-y-5">
            <div>
              <Eyebrow>{t('opt.goal_label')}</Eyebrow>
              <div className="mt-2">
                <Segmented
                  label={t('opt.goal_label')}
                  value={goal}
                  onChange={setGoal}
                  items={[
                    {
                      value: 'max_min_cash',
                      label: t('opt.goal.max_min_cash'),
                    },
                    { value: 'max_runway', label: t('opt.goal.max_runway') },
                  ]}
                />
              </div>
              <Text tone="faint" size="xs" className="mt-2">
                {t(`opt.goal_hint.${goal}`)}
              </Text>
            </div>
            <Toggle checked={c.noLayoffs} onChange={(v) => setC({ ...c, noLayoffs: v })} label={t('opt.no_layoffs')} description={t('opt.no_layoffs_hint')} />
            <Slider label={t('opt.max_cost')} value={c.maxCost / 100} min={0} max={400_000} step={10_000} onChange={(v) => setC({ ...c, maxCost: v * 100 })} display={f.money(c.maxCost, { compact: true })} />
            <Slider label={t('opt.min_service')} value={Math.round(c.minServiceLevel * 100)} min={50} max={100} step={5} onChange={(v) => setC({ ...c, minServiceLevel: v / 100 })} display={f.pct(c.minServiceLevel)} />
            <Button variant="primary" size="md" className="w-full" icon={<Target className="size-4" />} loading={busy} onClick={run}>
              {t('opt.run')}
            </Button>
            <Text tone="faint" size="xs">
              {t('opt.method')}
            </Text>
          </div>
        </Card>

        <div className="min-w-0 space-y-6">
          {!res && <EmptyState icon={<Target className="size-6" />} title={t('opt.empty')} body={t('opt.empty_body')} />}
          {res && !res.feasible && (
            <Card tone="breach">
              <div className="flex items-start gap-3">
                <OctagonX className="mt-0.5 size-5 text-breach" />
                <div>
                  <p className="text-sm font-semibold text-ink">{t('opt.infeasible')}</p>
                  <Text tone="muted" size="xs" className="mt-1">
                    {t('opt.binding', {
                      constraint: t(`opt.constraint.${res.binding ?? 'maxCost'}`),
                    })}
                  </Text>
                </div>
              </div>
            </Card>
          )}
          {res && res.plans.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-3">
              {res.plans.map((p, i) => (
                <Card key={p.id} tone={i === 0 ? 'accent' : undefined} className="flex flex-col">
                  <div className="mb-3 flex items-center justify-between">
                    <Eyebrow>{t('opt.plan_n', { n: i + 1 })}</Eyebrow>
                    {p.breachFree ? (
                      <Badge tone="safe" dot>
                        {t('opt.breach_free')}
                      </Badge>
                    ) : (
                      <Badge tone="watch" dot>
                        {t('opt.partial')}
                      </Badge>
                    )}
                  </div>
                  <div className="mb-3">
                    <p className="text-2xs text-ink-3">{t('opt.new_low')}</p>
                    <p className="text-xl font-semibold tracking-tight text-ink">
                      <Money value={p.minClosing} />
                    </p>
                    <p className="text-xs">
                      <Money value={p.deltaMin} sign tone="auto" /> <span className="text-ink-3">{t('opt.vs_baseline')}</span>
                    </p>
                  </div>
                  <ul className="mb-4 flex-1 space-y-1.5">
                    {p.interventions.map((iv) => (
                      <li key={iv.id} className="flex gap-2 text-xs text-ink-2">
                        <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-accent" />
                        <span>{leverText(iv.lever, t, f)}</span>
                      </li>
                    ))}
                  </ul>
                  <dl className="mb-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
                    <div>
                      <dt className="text-2xs text-ink-3">{t('risk.cost')}</dt>
                      <dd className="font-medium">
                        <Money value={p.cost} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-2xs text-ink-3">{t('opt.service')}</dt>
                      <dd className="font-medium tnum">{f.pct(p.serviceLevel)}</dd>
                    </div>
                    <div>
                      <dt className="text-2xs text-ink-3">{t('opt.ahead')}</dt>
                      <dd className="font-medium">
                        <Money value={p.deltaAhead} sign />
                      </dd>
                    </div>
                  </dl>
                  <Progress value={p.serviceLevel} tone={p.serviceLevel >= 0.85 ? 'safe' : 'watch'} className="mb-4" />
                  <div className="flex gap-2">
                    <Button
                      className="flex-1"
                      icon={<FlaskConical className="size-3.5" />}
                      onClick={() => {
                        sim.set({
                          draft: p.levers.map((l) => ({ ...l, id: uid('lv') })),
                          name: t('opt.plan_n', { n: i + 1 }),
                          mc: null,
                        })
                        nav('/simulate')
                      }}
                    >
                      {t('opt.load')}
                    </Button>
                    <Button className="flex-1" variant={i === 0 ? 'primary' : 'secondary'} icon={<Gavel className="size-3.5" />} onClick={() => toDecision(p)}>
                      {t('opt.decide')}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
          {res && (
            <Card padded={false}>
              <div className="px-5 pt-4">
                <p className="text-sm font-semibold text-ink">{t('opt.trace')}</p>
                <p className="text-xs text-ink-3">
                  {t('opt.trace_sub', {
                    n: res.candidates.length,
                    base: f.money(res.baseline.minClosing, { compact: true }),
                  })}
                </p>
              </div>
              <Table className="mt-3">
                <THead>
                  <tr>
                    <TH>{t('opt.depth')}</TH>
                    <TH align="end">{t('opt.considered')}</TH>
                    <TH align="end">{t('opt.rejected')}</TH>
                    <TH>{t('opt.best_kept')}</TH>
                  </tr>
                </THead>
                <TBody>
                  {res.trace.map((s) => (
                    <TR key={s.depth}>
                      <TD className="tnum">{s.depth}</TD>
                      <TD align="end">{f.num(s.considered)}</TD>
                      <TD align="end" className="text-xs text-ink-3">
                        {t('opt.rejected_detail', {
                          cost: s.rejected.cost,
                          service: s.rejected.service,
                          layoffs: s.rejected.layoffs,
                        })}
                      </TD>
                      <TD className="text-xs text-ink-2">
                        {s.kept[0] ? (
                          <span className={cn('font-mono text-2xs')} dir="ltr">
                            {s.kept[0].ids.join(' + ')}
                          </span>
                        ) : (
                          '—'
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
