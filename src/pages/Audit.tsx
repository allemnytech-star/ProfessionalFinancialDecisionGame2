import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, History, Link2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { personaName } from '../app/labels'
import { replay, verifyChain, type ReplayResult } from '../governance/audit'
import { useFmt } from '../i18n/format'
import { SEED, useDomain } from '../store'
import { Badge, Button, Card, CardHeader, cn, EmptyState, Eyebrow, KV, Mono, Text } from '../ui/primitives'

const short = (h: string) => `${h.slice(0, 8)}…${h.slice(-4)}`

export default function Audit() {
  const { t } = useTranslation()
  const f = useFmt()
  const { events, tamper } = useDomain()
  const chain = useMemo(() => verifyChain(events), [events])
  const [sel, setSel] = useState<number | null>(events.length ? events[events.length - 1].seq : null)
  const [rep, setRep] = useState<ReplayResult | null>(null)
  const [all, setAll] = useState<{ seq: number; match: boolean }[] | null>(null)
  const ev = events.find((e) => e.seq === sel)
  const actorLabel = (a: (typeof events)[number]['actor']) => (a.type === 'user' ? personaName(a.id, f) : a.type === 'agent' ? t(`agent.${a.id}.name`) : t('audit.system', { id: a.id }))

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), chain, events }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'thirvive-audit.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        actions={
          <>
            <Button
              icon={<History className="size-3.5" />}
              disabled={!events.length}
              onClick={() =>
                setAll(
                  events.map((e) => ({
                    seq: e.seq,
                    match: replay(SEED, events, e.seq).match,
                  })),
                )
              }
            >
              {t('audit.replay_all')}
            </Button>
            <Button icon={<Download className="size-3.5" />} disabled={!events.length} onClick={exportJson}>
              {t('audit.export')}
            </Button>
          </>
        }
      />
      <Card tone={chain.ok ? 'safe' : 'breach'} className="mb-6" padded={false}>
        <div className="flex flex-wrap items-center gap-4 px-5 py-4">
          <span className={cn('grid size-10 place-items-center rounded-xl', chain.ok ? 'bg-safe-soft text-safe' : 'bg-breach-soft text-breach')}>{chain.ok ? <ShieldCheck className="size-5" /> : <ShieldAlert className="size-5" />}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{chain.ok ? t('audit.chain_ok', { n: events.length }) : t('audit.chain_broken', { seq: chain.brokenAt ?? 0 })}</p>
            <Text tone="muted" size="xs">
              {t('audit.chain_how')}
            </Text>
          </div>
          {all && (
            <Badge tone={all.every((x) => x.match) ? 'safe' : 'breach'} dot>
              {all.every((x) => x.match)
                ? t('audit.replay_all_ok', { n: all.length })
                : t('audit.replay_all_drift', {
                    n: all.filter((x) => !x.match).length,
                  })}
            </Badge>
          )}
          <Button size="xs" variant="ghost" disabled={!events.length} onClick={tamper}>
            {t('audit.tamper')}
          </Button>
        </div>
      </Card>

      {events.length === 0 ? (
        <EmptyState icon={<Link2 className="size-6" />} title={t('audit.empty')} body={t('audit.empty_body')} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
          <Card padded={false}>
            <ol className="divide-y divide-line">
              {[...events].reverse().map((e) => {
                const drift = all?.find((x) => x.seq === e.seq)?.match === false
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSel(e.seq)
                        setRep(null)
                      }}
                      className={cn('flex w-full items-center gap-4 px-5 py-3 text-start transition-colors hover:bg-surface-2', sel === e.seq && 'bg-accent-soft/50')}
                    >
                      <Mono className="w-8 text-ink-3">#{e.seq}</Mono>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{t(`event.${e.type}`)}</span>
                        <span className="block text-2xs text-ink-3">
                          {actorLabel(e.actor)} · {f.time(e.ts)}
                        </span>
                      </span>
                      {drift && <Badge tone="breach">{t('audit.drift')}</Badge>}
                      {chain.brokenAt !== null && e.seq - 1 >= chain.brokenAt && <Badge tone="breach">{t('audit.untrusted')}</Badge>}
                      <Mono className="hidden text-2xs text-ink-3 sm:inline">
                        <span dir="ltr">{short(e.hash)}</span>
                      </Mono>
                    </button>
                  </li>
                )
              })}
            </ol>
          </Card>
          {ev && (
            <Card className="h-fit xl:sticky xl:top-20">
              <CardHeader eyebrow={`#${ev.seq}`} title={t(`event.${ev.type}`)} subtitle={`${actorLabel(ev.actor)} · ${f.time(ev.ts)}`} />
              <KV
                items={[
                  {
                    k: t('audit.hash'),
                    v: (
                      <Mono className="text-2xs">
                        <span dir="ltr">{short(ev.hash)}</span>
                      </Mono>
                    ),
                  },
                  {
                    k: t('audit.prev'),
                    v: (
                      <Mono className="text-2xs">
                        <span dir="ltr">{short(ev.prevHash)}</span>
                      </Mono>
                    ),
                  },
                  {
                    k: t('audit.payload_hash'),
                    v: (
                      <Mono className="text-2xs">
                        <span dir="ltr">{short(ev.payloadHash)}</span>
                      </Mono>
                    ),
                  },
                  {
                    k: t('audit.result_hash'),
                    v: (
                      <Mono className="text-2xs">
                        <span dir="ltr">{short(ev.resultHash)}</span>
                      </Mono>
                    ),
                  },
                ]}
              />
              <div className="mt-4">
                <Eyebrow>{t('audit.payload')}</Eyebrow>
                <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-2xs text-ink-2" dir="ltr">
                  {JSON.stringify(ev.payload, null, 2)}
                </pre>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3">
                <Button variant="primary" icon={<History className="size-3.5" />} onClick={() => setRep(replay(SEED, events, ev.seq))}>
                  {t('audit.replay_to', { seq: ev.seq })}
                </Button>
                {rep && (
                  <Badge tone={rep.match ? 'safe' : 'breach'} dot>
                    {rep.match ? t('audit.match') : t('audit.drift')}
                  </Badge>
                )}
              </div>
              {rep && (
                <Text tone="faint" size="xs" className="mt-2">
                  {t('audit.replay_detail', {
                    recorded: short(rep.recorded),
                    replayed: short(rep.replayed),
                    decisions: rep.state.decisions.length,
                    actions: rep.state.actions.length,
                  })}
                </Text>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
