import { useTranslation } from 'react-i18next'
import { BadgeCheck, CalendarClock } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useCommands } from '../app/commands'
import { leverText } from '../app/labels'
import { useFmt } from '../i18n/format'
import { useDomain } from '../store'
import { Badge, Button, Card, CardHeader, EmptyState, Money, Stat, Table, TBody, TD, TH, THead, Text, TR } from '../ui/primitives'

function Attribution({ a, total }: { a: { amount: number; timing: number; external: number }; total: number }) {
  const { t } = useTranslation()
  const parts = [
    { k: 'amount', v: a.amount, cls: 'bg-accent' },
    { k: 'timing', v: a.timing, cls: 'bg-watch' },
    { k: 'external', v: a.external, cls: 'bg-info' },
  ]
  const sum = parts.reduce((s, p) => s + Math.abs(p.v), 0) || 1
  return (
    <div className="min-w-40">
      <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        {parts.map((p) => (
          <span key={p.k} className={p.cls} style={{ width: `${(Math.abs(p.v) / sum) * 100}%` }} />
        ))}
      </div>
      <p className="mt-1 text-2xs text-ink-3">{total === 0 ? t('outcome.on_target') : parts.map((p) => `${t(`outcome.attr.${p.k}`)} ${Math.round((Math.abs(p.v) / sum) * 100)}%`).join(' · ')}</p>
    </div>
  )
}

export default function Outcomes() {
  const { t } = useTranslation()
  const f = useFmt()
  const cmd = useCommands()
  const state = useDomain((s) => s.state)
  const awaiting = state.actions.filter((a) => a.status === 'executed')
  const outs = [...state.outcomes].reverse()
  const expected = state.outcomes.reduce((s, o) => s + o.expectedCash, 0)
  const actual = state.outcomes.reduce((s, o) => s + o.actualCash, 0)
  return (
    <div>
      <PageHeader stages={['verify']} title={t('outcome.title')} subtitle={t('outcome.subtitle')} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <Stat label={t('outcome.verified')} value={state.outcomes.length} sub={t('outcome.awaiting', { n: awaiting.length })} />
        </Card>
        <Card>
          <Stat label={t('outcome.expected_total')} value={<Money value={expected} />} />
        </Card>
        <Card>
          <Stat label={t('outcome.actual_total')} value={<Money value={actual} />} tone={actual >= expected ? 'safe' : 'watch'} />
        </Card>
        <Card>
          <Stat label={t('outcome.realization')} value={expected ? f.pct(actual / expected) : '—'} sub={t('outcome.realization_sub')} />
        </Card>
      </div>

      {awaiting.length > 0 && (
        <Card className="mb-6">
          <CardHeader title={t('outcome.window')} subtitle={t('outcome.window_sub')} />
          <ul className="divide-y divide-line">
            {awaiting.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm text-ink">{leverText(a.lever, t, f)}</p>
                  <p className="text-2xs text-ink-3">
                    {t('outcome.expected_on', { date: f.date(a.expectedDate) })} · <Money value={a.expectedCash} sign />
                  </p>
                </div>
                <Button variant="primary" icon={<CalendarClock className="size-3.5" />} onClick={() => cmd.verify(a)}>
                  {t('action.advance_verify', { date: f.date(a.expectedDate) })}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {outs.length === 0 ? (
        <EmptyState icon={<BadgeCheck className="size-6" />} title={t('outcome.empty')} body={t('outcome.empty_body')} action={<Button to="/actions">{t('nav.actions')}</Button>} />
      ) : (
        <Card padded={false}>
          <Table>
            <THead>
              <tr>
                <TH>{t('outcome.col.action')}</TH>
                <TH align="end">{t('outcome.col.expected')}</TH>
                <TH align="end">{t('outcome.col.actual')}</TH>
                <TH align="end">{t('outcome.col.variance')}</TH>
                <TH align="end">{t('outcome.col.timing')}</TH>
                <TH>{t('outcome.col.attribution')}</TH>
              </tr>
            </THead>
            <TBody>
              {outs.map((o) => {
                const a = state.actions.find((x) => x.id === o.actionId)
                const v = o.actualCash - o.expectedCash
                const lesson = state.lessons.find((l) => l.outcomeId === o.id)
                return (
                  <TR key={o.id}>
                    <TD>
                      <p className="text-sm text-ink">{a ? leverText(a.lever, t, f) : o.actionId}</p>
                      {lesson && <p className="mt-0.5 text-2xs text-ink-3">{t(lesson.key, lesson.params)}</p>}
                    </TD>
                    <TD align="end">
                      <Money value={o.expectedCash} />
                    </TD>
                    <TD align="end">
                      <Money value={o.actualCash} className="font-semibold" />
                    </TD>
                    <TD align="end">
                      <Money value={v} sign tone="auto" />
                    </TD>
                    <TD align="end">
                      <Badge tone={o.timingVarianceDays > 2 ? 'watch' : 'neutral'}>{t('outcome.days', { n: o.timingVarianceDays })}</Badge>
                    </TD>
                    <TD>
                      <Attribution a={o.attribution} total={v} />
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
          <Text tone="faint" size="xs" className="px-4 py-3">
            {t('outcome.method')}
          </Text>
        </Card>
      )}
    </div>
  )
}
