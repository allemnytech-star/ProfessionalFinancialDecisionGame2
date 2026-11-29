import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Check, Gavel, X, Zap } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useCommands } from '../app/commands'
import { DECISION_TONE, leverText, personaName } from '../app/labels'
import type { Decision } from '../domain/types'
import { useFmt } from '../i18n/format'
import { useDomain } from '../store'
import { Badge, Button, Card, cn, EmptyState, Eyebrow, Money, Segmented, Text } from '../ui/primitives'

function DecisionCard({ d }: { d: Decision }) {
  const { t } = useTranslation()
  const f = useFmt()
  const nav = useNavigate()
  const cmd = useCommands()
  const allActions = useDomain((s) => s.state.actions)
  const actions = allActions.filter((a) => a.decisionId === d.id)
  const [pick, setPick] = useState(d.chosenOptionId ?? d.options[0]?.id)
  const editable = d.status === 'proposed'
  const chosen = d.options.find((o) => o.id === d.chosenOptionId)
  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Badge tone={DECISION_TONE[d.status]} dot>
              {t(`decision.status.${d.status}`)}
            </Badge>
            <span className="text-2xs text-ink-3">
              {t('decision.owner', { name: personaName(d.owner, f) })} · {f.time(d.createdAt)}
            </span>
          </div>
          <p className="text-base font-semibold text-ink">{d.title}</p>
          <Text tone="muted" size="xs" className="mt-1 max-w-3xl">
            {d.rationale}
          </Text>
        </div>
        <div className="text-end">
          <p className="text-2xs text-ink-3">{t('decision.expected')}</p>
          <Money value={chosen?.expectedMinCashDelta ?? d.expectedMinCashDelta} sign tone="auto" className="text-lg font-semibold" />
        </div>
      </div>
      <div className="mt-4 border-t border-line px-5 py-4">
        <Eyebrow>{t('decision.options')}</Eyebrow>
        <div className="mt-2 space-y-2" role="radiogroup" aria-label={t('decision.options')}>
          {d.options.map((o) => {
            const selected = editable ? pick === o.id : d.chosenOptionId === o.id
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={!editable}
                onClick={() => setPick(o.id)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-start transition-colors',
                  selected ? 'border-accent bg-accent-soft/50' : 'border-line',
                  editable && !selected && 'hover:border-line-strong',
                  !editable && !selected && 'opacity-60',
                )}
              >
                <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border', selected ? 'border-accent bg-accent text-on-accent' : 'border-line-strong')}>{selected && <Check className="size-2.5" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{t(o.labelKey)}</span>
                  {o.levers.length > 0 ? <span className="mt-0.5 block text-2xs text-ink-3">{o.levers.map((l) => leverText(l, t, f)).join(' · ')}</span> : <span className="mt-0.5 block text-2xs text-ink-3">{t('decision.no_change')}</span>}
                </span>
                <span className="text-end text-xs">
                  <Money value={o.expectedMinCashDelta} sign tone="auto" className="block font-semibold" />
                  {o.cost > 0 && (
                    <span className="text-2xs text-ink-3">
                      {t('decision.cost', {
                        amount: f.money(o.cost, { compact: true }),
                      })}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {editable && (
            <>
              <Button icon={<X className="size-3.5" />} onClick={() => cmd.rejectDecision(d.id)}>
                {t('decision.reject')}
              </Button>
              <Button variant="primary" icon={<Gavel className="size-3.5" />} disabled={!pick} onClick={() => pick && cmd.chooseOption(d.id, pick)}>
                {t('decision.decide')}
              </Button>
            </>
          )}
          {d.status === 'decided' &&
            chosen &&
            actions.length === 0 &&
            (chosen.levers.length ? (
              <Button
                variant="primary"
                icon={<Zap className="size-3.5" />}
                onClick={() => {
                  cmd.createActions(d)
                  nav('/actions')
                }}
              >
                {t('decision.create_actions', { count: chosen.levers.length })}
              </Button>
            ) : (
              <Text tone="faint" size="xs">
                {t('decision.nothing_to_do')}
              </Text>
            ))}
          {actions.length > 0 && (
            <Button to="/actions" variant="ghost" icon={<Zap className="size-3.5" />}>
              {t('decision.view_actions', { count: actions.length })}
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

export default function Decisions() {
  const { t } = useTranslation()
  const decisions = useDomain((s) => s.state.decisions)
  const [filter, setFilter] = useState<'open' | 'all'>('open')
  const list = [...decisions].reverse().filter((d) => filter === 'all' || d.status === 'proposed' || d.status === 'decided' || d.status === 'in_action')
  return (
    <div>
      <PageHeader
        stages={['decide']}
        title={t('decision.title')}
        subtitle={t('decision.subtitle')}
        actions={
          <Segmented
            label={t('decision.filter')}
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'open', label: t('decision.open') },
              { value: 'all', label: t('common.all') },
            ]}
          />
        }
      />
      {list.length === 0 ? (
        <EmptyState
          icon={<Gavel className="size-6" />}
          title={t('decision.empty')}
          body={t('decision.empty_body')}
          action={
            <div className="flex gap-2">
              <Button to="/risks">{t('overview.see_risks')}</Button>
              <Button to="/optimize" variant="primary">
                {t('overview.resolve')}
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-4">
          {list.map((d) => (
            <DecisionCard key={d.id} d={d} />
          ))}
        </div>
      )}
    </div>
  )
}
