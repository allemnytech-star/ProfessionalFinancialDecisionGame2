import { ArrowRight, Boxes, CircleAlert, Clock, Gauge, Landmark, ShieldCheck, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '../app/loop'
import { ACTION_TONE, DECISION_TONE, leverText } from '../app/labels'
import { RiskCard, RunwayChart, useView } from '../app/widgets'
import { useFmt } from '../i18n/format'
import { useDomain } from '../store'
import { Badge, Button, Card, CardHeader, cn, EmptyState, Eyebrow, Money, Stat, Text } from '../ui/primitives'

export default function Overview() {
  const { t } = useTranslation()
  const f = useFmt()
  const { base, scen, scenarioName } = useView()
  const state = useDomain((d) => d.state)
  const now = base.now
  const low = now.weeks[now.minWeek]
  const breach = now.breachWeeks.length > 0
  const headroom = now.minClosing - now.minCash
  const pendingActions = state.actions.filter((a) => ['draft', 'pending_approval', 'approved', 'dry_run_ok', 'failed'].includes(a.status))
  const openDecisions = state.decisions.filter((d) => d.status === 'proposed' || d.status === 'decided')
  const loop = [
    { k: 'see', v: f.week(now.minWeek) },
    { k: 'understand', v: base.risks.length },
    { k: 'simulate', v: state.scenarios.length },
    { k: 'decide', v: state.decisions.length },
    { k: 'act', v: state.actions.filter((a) => a.status === 'executed' || a.status === 'verified').length },
    { k: 'verify', v: state.outcomes.length },
    { k: 'learn', v: state.lessons.length },
  ]

  return (
    <div>
      <PageHeader
        stages={['see']}
        title={t('overview.title')}
        subtitle={t('overview.subtitle')}
        actions={
          <Button to="/world" variant="primary" icon={<Boxes className="size-4" />}>
            {t('overview.open_world')}
          </Button>
        }
      />

      {/* Stakes banner */}
      <Card tone={breach ? 'breach' : 'safe'} className="mb-6" padded={false}>
        <div className="flex flex-wrap items-center gap-5 px-5 py-4">
          <span className={cn('inline-flex size-10 items-center justify-center rounded-xl', breach ? 'bg-breach-soft text-breach' : 'bg-safe-soft text-safe')}>{breach ? <CircleAlert className="size-5" /> : <ShieldCheck className="size-5" />}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{breach ? t('overview.breach_title', { week: f.week(now.minWeek), date: f.date(low.start) }) : t('overview.safe_title')}</p>
            <Text tone="muted" size="xs" className="mt-0.5">
              {breach
                ? t('overview.breach_body', { closing: f.money(now.minClosing, { compact: true }), min: f.money(now.minCash, { compact: true }), gap: f.money(-headroom, { compact: true }) })
                : t('overview.safe_body', { headroom: f.money(headroom, { compact: true }), week: f.week(now.minWeek) })}
            </Text>
          </div>
          <div className="flex gap-2">
            <Button to="/risks" size="sm">
              {t('overview.see_risks')}
            </Button>
            <Button to="/optimize" size="sm" variant={breach ? 'primary' : 'secondary'} iconEnd={<ArrowRight className="size-3.5 flip-rtl" />}>
              {t('overview.resolve')}
            </Button>
          </div>
        </div>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Card>
          <Stat icon={<Wallet className="size-3.5" />} label={t('kpi.cash_today')} value={<Money value={now.opening} />} sub={t('kpi.accounts', { n: state.dataset.accounts.length })} />
        </Card>
        <Card>
          <Stat
            icon={<Landmark className="size-3.5" />}
            label={t('kpi.low_point')}
            tone={breach ? 'breach' : headroom < now.minCash * 0.15 ? 'watch' : 'safe'}
            value={<Money value={now.minClosing} />}
            sub={t('kpi.in_week', { week: f.week(now.minWeek) })}
          />
        </Card>
        <Card>
          <Stat icon={<Gauge className="size-3.5" />} label={t('kpi.headroom')} tone={headroom < 0 ? 'breach' : 'safe'} value={<Money value={headroom} sign />} sub={t('kpi.vs_buffer', { min: f.money(now.minCash, { compact: true }) })} />
        </Card>
        <Card>
          <Stat
            icon={<Clock className="size-3.5" />}
            label={t('kpi.runway')}
            value={base.ahead.runwayMonths === null ? t('kpi.runway_beyond') : t('kpi.months', { n: f.num(base.ahead.runwayMonths, 1) })}
            sub={t('kpi.ending_12m', { amount: f.money(base.ahead.endingCash, { compact: true }) })}
          />
        </Card>
        <Card className="col-span-2 lg:col-span-1">
          <Stat label={t('kpi.dso')} value={t('kpi.days', { n: base.ahead.dso })} sub={t('kpi.dpo', { n: base.ahead.dpo })} />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <Card>
          <CardHeader
            title={t('overview.runway_title')}
            subtitle={scenarioName ? t('overview.runway_vs', { name: scenarioName }) : t('overview.runway_sub')}
            actions={
              <Button to="/cash-now" size="xs" variant="ghost" iconEnd={<ArrowRight className="size-3 flip-rtl" />}>
                {t('common.details')}
              </Button>
            }
          />
          <RunwayChart now={now} compare={scen?.now} compareLabel={scenarioName ?? undefined} heightClass="h-72" />
        </Card>

        <Card>
          <CardHeader title={t('overview.loop_title')} subtitle={t('overview.loop_sub')} />
          <ol className="space-y-1">
            {loop.map((s, i) => (
              <li key={s.k} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                <span className="w-5 font-mono text-2xs text-ink-3 tnum">{String(i + 1).padStart(2, '0')}</span>
                <span className="flex-1 text-sm text-ink">{t(`loop.${s.k}`)}</span>
                <span className="text-xs text-ink-3">{t(`overview.loop_${s.k}`)}</span>
                <span className="min-w-8 text-end text-sm font-semibold text-ink tnum">{s.v}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Eyebrow>{t('overview.top_risks')}</Eyebrow>
            <Button to="/risks" size="xs" variant="ghost" iconEnd={<ArrowRight className="size-3 flip-rtl" />}>
              {t('common.all')}
            </Button>
          </div>
          {base.risks.slice(0, 3).map((r) => (
            <RiskCard key={r.id} risk={r} compact />
          ))}
        </div>
        <div className="space-y-4">
          <Eyebrow>{t('overview.pending')}</Eyebrow>
          <Card padded={false}>
            {openDecisions.length === 0 && pendingActions.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={t('overview.nothing_pending')}
                  body={t('overview.nothing_pending_body')}
                  action={
                    <Button to="/optimize" size="sm" variant="primary">
                      {t('overview.resolve')}
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {openDecisions.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-ink">{d.title}</p>
                      <p className="text-2xs text-ink-3">{t('nav.decisions')}</p>
                    </div>
                    <Badge tone={DECISION_TONE[d.status]}>{t(`decision.status.${d.status}`)}</Badge>
                  </li>
                ))}
                {pendingActions.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-ink">{leverText(a.lever, t, f)}</p>
                      <p className="text-2xs text-ink-3">
                        {t('nav.actions')} · <Money value={a.amount} />
                      </p>
                    </div>
                    <Badge tone={ACTION_TONE[a.status]}>{t(`action.status.${a.status}`)}</Badge>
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
