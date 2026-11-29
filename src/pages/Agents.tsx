import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bot, ChartLine, Landmark, ScrollText, ShieldAlert, Target, Wallet } from 'lucide-react'
import { AGENTS, deterministicRuntime, type AgentId } from '../agents'
import { AgentReportView } from '../app/AgentReport'
import { PageHeader } from '../app/loop'
import { getBaseline, useDomain } from '../store'
import { Badge, Card, cn, Text } from '../ui/primitives'

const ICONS: Record<AgentId, typeof Bot> = {
  forecaster: ChartLine,
  sentinel: ShieldAlert,
  collections: Wallet,
  treasurer: Landmark,
  planner: Target,
  auditor: ScrollText,
}

export default function Agents() {
  const { t } = useTranslation()
  const { state, events } = useDomain()
  const [sel, setSel] = useState<AgentId>('sentinel')
  const reports = useMemo(() => {
    const ctx = { bundle: getBaseline(state), state, events }
    return Object.fromEntries(AGENTS.map((a) => [a, deterministicRuntime.run(a, ctx)])) as Record<AgentId, ReturnType<typeof deterministicRuntime.run>>
  }, [state, events])
  return (
    <div>
      <PageHeader title={t('agents.title')} subtitle={t('agents.subtitle')} />
      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <ul className="space-y-2">
          {AGENTS.map((a) => {
            const Icon = ICONS[a]
            const r = reports[a]
            return (
              <li key={a}>
                <button
                  type="button"
                  onClick={() => setSel(a)}
                  aria-pressed={sel === a}
                  className={cn('flex w-full items-start gap-3 rounded-card border p-3.5 text-start transition-colors', sel === a ? 'border-accent bg-surface shadow-card' : 'border-line bg-surface/60 hover:border-line-strong')}
                >
                  <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', sel === a ? 'bg-accent text-on-accent' : 'bg-surface-2 text-ink-2')}>
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">{t(`agent.${a}.name`)}</span>
                      {r.proposals.length > 0 && (
                        <Badge tone="accent">
                          {t('agents.n_proposals', {
                            count: r.proposals.length,
                          })}
                        </Badge>
                      )}
                    </span>
                    <span className="mt-0.5 block text-2xs text-ink-3">{t(`agent.${a}.role`)}</span>
                  </span>
                </button>
              </li>
            )
          })}
          <li>
            <Text tone="faint" size="xs" className="px-1 pt-2">
              {t('agents.governance')}
            </Text>
          </li>
        </ul>
        <Card>
          <AgentReportView report={reports[sel]} />
        </Card>
      </div>
    </div>
  )
}
