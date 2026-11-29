import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Building2, CalendarClock, CreditCard, Play, RotateCcw, Send, ShieldCheck, Undo2, UserCheck, Zap } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useCommands } from '../app/commands'
import { ACTION_TONE, leverText, personaName } from '../app/labels'
import { StatusPipeline } from '../app/widgets'
import type { Action, ConnectorKind } from '../domain/types'
import { canApprove } from '../governance/policy'
import { useFmt } from '../i18n/format'
import { useDomain, usePersona, usePrefs } from '../store'
import { Badge, Button, Card, CardHeader, cn, EmptyState, Eyebrow, Money, Mono, Segmented, Table, TBody, TD, TH, THead, Text, Toggle, TR } from '../ui/primitives'

const STEPS = ['draft', 'pending_approval', 'approved', 'dry_run_ok', 'executed', 'verified'] as const
const ICON: Record<ConnectorKind, typeof Building2> = {
  bank: Building2,
  erp: CalendarClock,
  payments: CreditCard,
}

function stepIndex(a: Action) {
  if (a.status === 'failed') return 4
  if (a.status === 'rolled_back') return 4
  return STEPS.indexOf(a.status as (typeof STEPS)[number])
}

function ActionCard({ a }: { a: Action }) {
  const { t } = useTranslation()
  const f = useFmt()
  const cmd = useCommands()
  const persona = usePersona()
  const decision = useDomain((s) => s.state.decisions.find((d) => d.id === a.decisionId))
  const [busy, setBusy] = useState(false)
  const wrap = (fn: () => Promise<void> | void) => async () => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }
  const check = canApprove(a, persona)
  const Icon = ICON[a.connector]
  return (
    <Card padded={false} tone={a.status === 'failed' ? 'breach' : a.status === 'verified' ? 'safe' : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <Badge tone={ACTION_TONE[a.status]} dot>
              {t(`action.status.${a.status}`)}
            </Badge>
            <Badge tone="neutral">
              <Icon className="size-3" /> {t(`connector.${a.connector}`)}
            </Badge>
            <Mono className="text-2xs text-ink-3">{a.id}</Mono>
          </div>
          <p className="text-sm font-semibold text-ink">{leverText(a.lever, t, f)}</p>
          {decision && <p className="mt-0.5 text-2xs text-ink-3">{t('action.from_decision', { title: decision.title })}</p>}
        </div>
        <div className="flex gap-5 text-end">
          <div>
            <p className="text-2xs text-ink-3">{t('action.amount')}</p>
            <Money value={a.amount} className="text-sm font-semibold" />
          </div>
          <div>
            <p className="text-2xs text-ink-3">{t('action.expected')}</p>
            <Money value={a.expectedCash} sign tone="auto" className="text-sm font-semibold" />
            <p className="text-2xs text-ink-3">{f.date(a.expectedDate)}</p>
          </div>
        </div>
      </div>
      <div className="px-5 py-3">
        <StatusPipeline steps={STEPS.map((s) => t(`action.step.${s}`))} current={stepIndex(a)} failed={a.status === 'failed'} />
      </div>
      <div className="grid gap-4 border-t border-line px-5 py-4 md:grid-cols-2">
        <div>
          <Eyebrow>{t('action.approvals')}</Eyebrow>
          <p className="mt-1.5 text-xs text-ink-2">
            {a.requiredRoles.length
              ? t('action.requires', {
                  roles: a.requiredRoles.map((r) => t(`role.${r}`)).join(' + '),
                })
              : t('action.requires_any')}
          </p>
          <ul className="mt-2 space-y-1">
            {a.approvals.map((ap) => (
              <li key={ap.personaId} className="flex items-center gap-2 text-xs text-ink">
                <UserCheck className="size-3.5 text-safe" />
                {personaName(ap.personaId, f)} · {t(`role.${ap.role}`)}
                <span className="text-2xs text-ink-3">{f.time(ap.at)}</span>
              </li>
            ))}
            {a.approvals.length === 0 && <li className="text-2xs text-ink-3">{t('action.no_approvals')}</li>}
          </ul>
          <p className="mt-2 text-2xs text-ink-3">{t('action.created_by', { name: personaName(a.createdBy, f) })}</p>
        </div>
        <div>
          <Eyebrow>{t('action.execution')}</Eyebrow>
          {a.dryRun ? (
            <ul className="mt-1.5 space-y-1">
              {a.dryRun.preview.map((p, i) => {
                const [k, x, y] = p.split('|')
                return (
                  <li key={i} className="flex gap-2 text-xs text-ink-2">
                    <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-accent" />
                    {t(k, { a: x, b: y })}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-1.5 text-2xs text-ink-3">{t('action.no_dry_run')}</p>
          )}
          {a.execution?.ref && (
            <p className="mt-2 text-xs text-ink">
              {t('action.ref')} <Mono className="text-accent">{a.execution.ref}</Mono>
            </p>
          )}
          {a.execution?.error && <p className="mt-2 text-xs text-breach">{t(a.execution.error)}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/40 px-5 py-3">
        {a.status === 'draft' && (
          <Button variant="primary" icon={<Send className="size-3.5" />} onClick={() => cmd.submit(a)}>
            {t('action.submit')}
          </Button>
        )}
        {a.status === 'pending_approval' && (
          <>
            {!check.ok && <span className="text-2xs text-ink-3">{t(`action.cannot.${check.reason}`, { name: persona.name })}</span>}
            <Button variant="primary" icon={<UserCheck className="size-3.5" />} disabled={!check.ok} onClick={() => cmd.approve(a)}>
              {t('action.approve_as', {
                name: f.locale === 'ar' ? persona.nameAr : persona.name,
              })}
            </Button>
          </>
        )}
        {a.status === 'approved' && (
          <Button variant="primary" icon={<ShieldCheck className="size-3.5" />} loading={busy} onClick={wrap(() => cmd.dryRun(a))}>
            {t('action.dry_run')}
          </Button>
        )}
        {a.status === 'dry_run_ok' && (
          <Button variant="primary" icon={<Play className="size-3.5" />} loading={busy} onClick={wrap(() => cmd.execute(a))}>
            {t('action.execute')}
          </Button>
        )}
        {a.status === 'failed' && (
          <>
            <Button icon={<Undo2 className="size-3.5" />} loading={busy} onClick={wrap(() => cmd.rollback(a))}>
              {t('action.rollback')}
            </Button>
            <Button variant="primary" icon={<RotateCcw className="size-3.5" />} onClick={() => cmd.retry(a)}>
              {t('action.retry')}
            </Button>
          </>
        )}
        {a.status === 'executed' && (
          <Button variant="primary" icon={<CalendarClock className="size-3.5" />} onClick={() => cmd.verify(a)}>
            {t('action.advance_verify', { date: f.date(a.expectedDate) })}
          </Button>
        )}
        {a.status === 'verified' && (
          <Text tone="safe" size="xs">
            {t('action.verified_note')}
          </Text>
        )}
        {a.status === 'rolled_back' && (
          <Text tone="faint" size="xs">
            {t('action.rolled_back_note')}
          </Text>
        )}
      </div>
    </Card>
  )
}

function Playbook() {
  const { t } = useTranslation()
  const f = useFmt()
  const ds = useDomain((s) => s.state.dataset)
  const open = ds.invoices
    .filter((i) => i.status === 'open' && i.issueDate <= ds.entity.asOf)
    .map((i) => ({ i, c: ds.clients.find((c) => c.id === i.clientId)! }))
    .sort((a, b) => b.c.avgDaysLate - a.c.avgDaysLate)
  const step = (late: number) => (late >= 30 ? 'escalate' : late >= 15 ? 'call' : late >= 7 ? 'reminder' : 'courtesy')
  return (
    <Card padded={false}>
      <div className="px-5 pt-4">
        <p className="text-sm font-semibold text-ink">{t('action.playbook')}</p>
        <p className="text-xs text-ink-3">{t('action.playbook_sub')}</p>
      </div>
      <Table className="mt-3">
        <THead>
          <tr>
            <TH>{t('data.col.invoice')}</TH>
            <TH>{t('data.col.client')}</TH>
            <TH align="end">{t('data.col.gross')}</TH>
            <TH align="end">{t('data.col.late')}</TH>
            <TH>{t('action.next_step')}</TH>
          </tr>
        </THead>
        <TBody>
          {open.map(({ i, c }) => (
            <TR key={i.id}>
              <TD>
                <Mono>{i.id}</Mono>
              </TD>
              <TD className="text-ink-2">{f.locale === 'ar' ? c.nameAr : c.name}</TD>
              <TD align="end">
                <Money value={i.net + i.vat} currency={i.currency} />
              </TD>
              <TD align="end" className={cn(c.avgDaysLate >= 20 && 'text-breach')}>
                {t('kpi.days', { n: c.avgDaysLate })}
              </TD>
              <TD>
                <Badge tone={step(c.avgDaysLate) === 'escalate' ? 'breach' : step(c.avgDaysLate) === 'call' ? 'watch' : 'neutral'}>{t(`action.pb.${step(c.avgDaysLate)}`)}</Badge>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </Card>
  )
}

export default function Actions() {
  const { t } = useTranslation()
  const actions = useDomain((s) => s.state.actions)
  const prefs = usePrefs()
  const [tab, setTab] = useState<'queue' | 'playbook'>('queue')
  const list = [...actions].reverse()
  const pending = actions.filter((a) => a.status === 'pending_approval').length
  return (
    <div>
      <PageHeader
        stages={['act']}
        title={t('action.title')}
        subtitle={t('action.subtitle')}
        actions={
          <Segmented
            label={t('action.view')}
            value={tab}
            onChange={setTab}
            items={[
              {
                value: 'queue',
                label: t('action.queue', { n: actions.length }),
              },
              { value: 'playbook', label: t('action.playbook') },
            ]}
          />
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {tab === 'playbook' ? (
            <Playbook />
          ) : list.length === 0 ? (
            <EmptyState
              icon={<Zap className="size-6" />}
              title={t('action.empty')}
              body={t('action.empty_body')}
              action={
                <Button to="/decisions" variant="primary">
                  {t('nav.decisions')}
                </Button>
              }
            />
          ) : (
            list.map((a) => <ActionCard key={a.id} a={a} />)
          )}
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title={t('action.policy')} subtitle={pending ? t('action.pending_n', { n: pending }) : undefined} />
            <ul className="space-y-2 text-xs text-ink-2">
              <li>{t('action.rule1')}</li>
              <li>{t('action.rule2')}</li>
              <li>{t('action.rule3')}</li>
              <li className="text-ink-3">{t('action.sod')}</li>
            </ul>
            <Text tone="faint" size="xs" className="mt-3">
              {t('action.persona_hint')}
            </Text>
          </Card>
          <Card>
            <CardHeader title={t('action.connectors')} subtitle={t('action.connectors_sub')} />
            <ul className="space-y-2.5">
              {(['bank', 'erp', 'payments'] as ConnectorKind[]).map((k) => {
                const Icon = ICON[k]
                return (
                  <li key={k} className="flex items-center gap-3">
                    <span className="grid size-8 place-items-center rounded-lg bg-surface-2 text-ink-2">
                      <Icon className="size-4" />
                    </span>
                    <span className="flex-1 text-sm text-ink">{t(`connector.${k}`)}</span>
                    <Badge tone="safe" dot>
                      {t('action.mock_online')}
                    </Badge>
                  </li>
                )
              })}
            </ul>
            <div className="mt-4 border-t border-line pt-4">
              <Toggle checked={prefs.failNextExecution} onChange={(v) => prefs.set({ failNextExecution: v })} label={t('action.fail_next')} description={t('action.fail_next_hint')} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
