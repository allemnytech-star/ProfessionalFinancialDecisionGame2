import { Bot, Quote, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AgentReport, Msg } from '../agents'
import { useFmt } from '../i18n/format'
import { useSim } from '../store'
import { Badge, Button, cn, Eyebrow, Money, Text } from '../ui/primitives'
import { leverText } from './labels'

export function M({ msg, className }: { msg: Msg; className?: string }) {
  const { t } = useTranslation()
  return <span className={className}>{t(msg.key, msg.params)}</span>
}

export function AgentReportView({ report, compact }: { report: AgentReport; compact?: boolean }) {
  const { t } = useTranslation()
  const f = useFmt()
  const addLever = useSim((s) => s.addLever)
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <Bot className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-ink">{t(`agent.${report.agent}.name`)}</span>
            <Badge tone="neutral">{t('agents.confidence', { pct: Math.round(report.confidence * 100) })}</Badge>
          </div>
          <Text tone="muted" className="mt-1">
            <M msg={report.summary} />
          </Text>
        </div>
      </div>

      {report.findings.length > 0 && (
        <div>
          <Eyebrow>{t('agents.findings')}</Eyebrow>
          <ul className="mt-2 space-y-1.5">
            {report.findings.map((fd, i) => (
              <li key={i} className="flex gap-2 text-sm text-ink-2">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-ink-3" />
                <M msg={fd} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {report.proposals.length > 0 && (
        <div>
          <Eyebrow>{t('agents.proposals')}</Eyebrow>
          <div className="mt-2 space-y-2">
            {report.proposals.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/50 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{p.lever ? leverText(p.lever, t, f) : <M msg={p.msg} />}</p>
                  <p className="text-2xs text-ink-3">
                    {t('agents.effect')} <Money value={p.effect} sign className={p.effect >= 0 ? 'text-safe' : 'text-breach'} /> · {t('agents.cost')} <Money value={p.cost} />
                  </p>
                </div>
                {p.lever && (
                  <Button size="xs" variant="ghost" icon={<Sparkles className="size-3" />} onClick={() => addLever(p.lever!)}>
                    {t('agents.to_sim')}
                  </Button>
                )}
              </div>
            ))}
          </div>
          <p className="mt-2 text-2xs text-ink-3">{t('agents.no_write')}</p>
        </div>
      )}

      <div className={cn('grid gap-3', compact ? '' : 'sm:grid-cols-2')}>
        <div>
          <Eyebrow>{t('agents.citations')}</Eyebrow>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {report.citations.map((c) => (
              <span key={c} className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-ink-2" dir="ltr">
                <Quote className="size-2.5" />
                {c}
              </span>
            ))}
          </div>
        </div>
        <div>
          <Eyebrow>{t('agents.trace')}</Eyebrow>
          <ol className="mt-2 space-y-1">
            {report.trace.map((s, i) => (
              <li key={i} className="flex gap-2 text-xs text-ink-3">
                <span className="font-mono tnum">{String(i + 1).padStart(2, '0')}</span>
                <M msg={s} />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}
