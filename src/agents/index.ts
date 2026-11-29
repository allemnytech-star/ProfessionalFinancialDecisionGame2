import type { AuditEvent, DomainState, Lever } from '../domain/types'
import type { EngineBundle } from '../engine'
import { verifyChain } from '../governance/audit'
import { isFullyApproved } from '../governance/policy'

export type AgentId = 'forecaster' | 'sentinel' | 'collections' | 'treasurer' | 'planner' | 'auditor'

export const AGENTS: AgentId[] = ['forecaster', 'sentinel', 'collections', 'treasurer', 'planner', 'auditor']

export type Params = Record<string, string | number>

export interface Msg {
  key: string
  params?: Params
}

export interface Proposal {
  id: string
  msg: Msg
  lever?: Lever
  effect: number
  cost: number
}

export interface AgentReport {
  agent: AgentId
  summary: Msg
  findings: Msg[]
  proposals: Proposal[]
  /** engine result paths backing the claims */
  citations: string[]
  confidence: number
  trace: Msg[]
}

export interface AgentContext {
  bundle: EngineBundle
  state: DomainState
  events: AuditEvent[]
}

/** Agents read engine output and return proposals. They never mutate state. */
export interface AgentRuntime {
  run(agent: AgentId, ctx: AgentContext): AgentReport
}

const forecaster = ({ bundle }: AgentContext): AgentReport => {
  const { now, ahead } = bundle
  const biggestOut = [...now.weeks].sort((a, b) => b.totalOut - a.totalOut)[0]
  const biggestIn = [...now.weeks].sort((a, b) => b.totalIn - a.totalIn)[0]
  const delta = now.endingCash - now.opening
  return {
    agent: 'forecaster',
    summary: { key: 'agent.forecaster.summary', params: { opening: now.opening, ending: now.endingCash, delta, min: now.minClosing, week: now.minWeek + 1 } },
    findings: [
      { key: 'agent.forecaster.f_out', params: { week: biggestOut.index + 1, amount: biggestOut.totalOut } },
      { key: 'agent.forecaster.f_in', params: { week: biggestIn.index + 1, amount: biggestIn.totalIn } },
      { key: 'agent.forecaster.f_ahead', params: { ending: ahead.endingCash, dso: ahead.dso } },
    ],
    proposals: [],
    citations: ['cashNow.opening', `cashNow.weeks[${biggestOut.index}].totalOut`, `cashNow.weeks[${biggestIn.index}].totalIn`, 'cashAhead.endingCash'],
    confidence: 0.82,
    trace: [{ key: 'trace.read_cashnow' }, { key: 'trace.rank_weeks' }, { key: 'trace.read_cashahead' }],
  }
}

const sentinel = ({ bundle }: AgentContext): AgentReport => {
  const top = bundle.risks.slice(0, 3)
  return {
    agent: 'sentinel',
    summary: { key: 'agent.sentinel.summary', params: { count: bundle.risks.length, breaches: bundle.risks.filter((r) => r.severity === 'breach').length } },
    findings: top.map((r) => ({ key: `risk.${r.kind}.title`, params: r.params })),
    proposals: top.flatMap((r) => r.interventions.slice(0, 1)).map((iv) => ({ id: iv.id, msg: { key: `iv.${iv.kind}`, params: iv.params }, lever: iv.lever, effect: iv.cashEffect, cost: iv.cost })),
    citations: top.map((r) => `risks.${r.id}`),
    confidence: 0.88,
    trace: [{ key: 'trace.rules', params: { n: 6 } }, { key: 'trace.score' }, { key: 'trace.interventions' }],
  }
}

const collections = ({ bundle, state }: AgentContext): AgentReport => {
  const ds = state.dataset
  const overdue = ds.invoices.filter((i) => i.status === 'open' && i.dueDate < ds.entity.asOf)
  const minRisk = bundle.risks.find((r) => r.kind === 'min_cash')
  const ivs = (minRisk?.interventions ?? []).filter((i) => i.kind === 'collect_early' || i.kind === 'factoring')
  return {
    agent: 'collections',
    summary: { key: 'agent.collections.summary', params: { overdue: overdue.length, proposals: ivs.length } },
    findings: overdue.slice(0, 4).map((i) => ({ key: 'agent.collections.f_overdue', params: { invoice: i.id, client: ds.clients.find((c) => c.id === i.clientId)?.name ?? '', due: i.dueDate } })),
    proposals: ivs.map((iv) => ({ id: iv.id, msg: { key: `iv.${iv.kind}`, params: iv.params }, lever: iv.lever, effect: iv.cashEffect, cost: iv.cost })),
    citations: ['dataset.invoices[status=open]', ...(minRisk ? [`risks.${minRisk.id}.interventions`] : [])],
    confidence: 0.76,
    trace: [{ key: 'trace.scan_ar' }, { key: 'trace.match_low_week' }],
  }
}

const treasurer = ({ bundle }: AgentContext): AgentReport => {
  const fx = bundle.risks.find((r) => r.kind === 'fx_exposure')
  const min = bundle.risks.find((r) => r.kind === 'min_cash')
  const ivs = [...(min?.interventions ?? []).filter((i) => i.kind === 'credit_line'), ...(fx?.interventions ?? [])]
  return {
    agent: 'treasurer',
    summary: { key: 'agent.treasurer.summary', params: { min: bundle.now.minClosing, buffer: bundle.now.minCash, runway: bundle.ahead.runwayMonths ?? 12 } },
    findings: [{ key: 'agent.treasurer.f_buffer', params: { headroom: bundle.now.minClosing - bundle.now.minCash } }, ...(fx ? [{ key: 'agent.treasurer.f_fx', params: fx.params }] : [])],
    proposals: ivs.map((iv) => ({ id: iv.id, msg: { key: `iv.${iv.kind}`, params: iv.params }, lever: iv.lever, effect: iv.cashEffect, cost: iv.cost })),
    citations: ['cashNow.minClosing', 'policy.minCash', ...(fx ? [`risks.${fx.id}`] : [])],
    confidence: 0.8,
    trace: [{ key: 'trace.liquidity' }, { key: 'trace.fx' }],
  }
}

const planner = ({ bundle }: AgentContext): AgentReport => {
  const all = bundle.risks.flatMap((r) => r.interventions)
  const uniq = [...new Map(all.map((i) => [i.id, i])).values()].filter((i) => i.cashEffect > 0)
  const ranked = uniq.sort((a, b) => b.cashEffect / (b.cost + 1_000_000) - a.cashEffect / (a.cost + 1_000_000)).slice(0, 3)
  return {
    agent: 'planner',
    summary: { key: 'agent.planner.summary', params: { n: ranked.length } },
    findings: ranked.map((iv) => ({ key: 'agent.planner.f_iv', params: { effect: iv.cashEffect, cost: iv.cost } })),
    proposals: ranked.map((iv) => ({ id: iv.id, msg: { key: `iv.${iv.kind}`, params: iv.params }, lever: iv.lever, effect: iv.cashEffect, cost: iv.cost })),
    citations: ranked.map((iv) => `interventions.${iv.id}`),
    confidence: 0.74,
    trace: [{ key: 'trace.collect_iv' }, { key: 'trace.efficiency' }, { key: 'trace.handoff_optimizer' }],
  }
}

const auditor = ({ state, events }: AgentContext): AgentReport => {
  const chain = verifyChain(events)
  const violations = state.actions.filter((a) => (a.status === 'executed' || a.status === 'verified') && !isFullyApproved(a))
  const sod = state.actions.filter((a) => a.approvals.some((ap) => ap.personaId === a.createdBy))
  return {
    agent: 'auditor',
    summary: { key: chain.ok ? 'agent.auditor.summary_ok' : 'agent.auditor.summary_bad', params: { events: events.length, broken: chain.brokenAt ?? 0 } },
    findings: [
      { key: 'agent.auditor.f_policy', params: { n: violations.length } },
      { key: 'agent.auditor.f_sod', params: { n: sod.length } },
    ],
    proposals: [],
    citations: ['audit.chain', 'actions[*].approvals'],
    confidence: 0.97,
    trace: [{ key: 'trace.verify_chain' }, { key: 'trace.check_policy' }],
  }
}

const IMPL: Record<AgentId, (ctx: AgentContext) => AgentReport> = { forecaster, sentinel, collections, treasurer, planner, auditor }

export const deterministicRuntime: AgentRuntime = {
  run: (agent, ctx) => IMPL[agent](ctx),
}

const INTENTS: [AgentId, RegExp][] = [
  ['collections', /(collect|invoice|overdue|receivabl|late|تحصيل|فاتور|متأخر|مستحق)/i],
  ['treasurer', /(fx|dollar|usd|credit|loan|hedge|bank|buffer|دولار|صرف|قرض|ائتمان|تحوط|بنك)/i],
  ['planner', /(plan|fix|what should|recommend|optimi|خطة|حل|ماذا|أوصي|توصي|تحسين)/i],
  ['auditor', /(audit|approv|log|chain|complian|تدقيق|موافق|سجل|امتثال)/i],
  ['sentinel', /(risk|breach|danger|threat|خطر|مخاطر|عجز|تجاوز)/i],
  ['forecaster', /(forecast|cash|week|month|why|توقع|نقد|أسبوع|شهر|لماذا)/i],
]

export function routeIntent(q: string): AgentId {
  for (const [a, re] of INTENTS) if (re.test(q)) return a
  return 'forecaster'
}
