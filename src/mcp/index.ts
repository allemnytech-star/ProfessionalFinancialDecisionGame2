import type { DomainState, Lever } from '../domain/types'
import { computeBundle, runScenario } from '../engine'
import { committedLevers } from '../governance/policy'

export interface McpTool {
  name: string
  access: 'read' | 'propose'
  scope: string
  descriptionKey: string
  input: Record<string, { type: string; required?: boolean; description: string }>
  example: Record<string, unknown>
}

/** Typed manifest; mirrors the future server's tools/list response. */
export const MCP_TOOLS: McpTool[] = [
  { name: 'get_cash_position', access: 'read', scope: 'cash:read', descriptionKey: 'mcp.get_cash_position', input: {}, example: {} },
  {
    name: 'get_forecast',
    access: 'read',
    scope: 'forecast:read',
    descriptionKey: 'mcp.get_forecast',
    input: { horizon: { type: "'13w' | '12m'", required: true, description: 'Forecast horizon' } },
    example: { horizon: '13w' },
  },
  { name: 'list_risks', access: 'read', scope: 'risks:read', descriptionKey: 'mcp.list_risks', input: { severity: { type: "'watch' | 'breach'", description: 'Filter' } }, example: {} },
  {
    name: 'run_scenario',
    access: 'read',
    scope: 'scenarios:run',
    descriptionKey: 'mcp.run_scenario',
    input: { levers: { type: 'Lever[]', required: true, description: 'Levers to apply on top of the committed plan' } },
    example: { levers: [{ id: 'x', kind: 'dso_shift', days: -10 }] },
  },
  { name: 'list_decisions', access: 'read', scope: 'decisions:read', descriptionKey: 'mcp.list_decisions', input: {}, example: {} },
  {
    name: 'propose_action',
    access: 'propose',
    scope: 'actions:propose',
    descriptionKey: 'mcp.propose_action',
    input: { lever: { type: 'Lever', required: true, description: 'Proposed lever; lands as a draft requiring approval' }, rationale: { type: 'string', required: true, description: 'Why' } },
    example: { lever: { id: 'x', kind: 'defer_hire', hireId: 'h-motion', months: 2 }, rationale: 'Protect week 7 buffer' },
  },
]

const egp = (minor: number) => Math.round(minor) / 100

/** In-app mock client against the same engine. Write tools never mutate state. */
export function callTool(name: string, args: Record<string, unknown>, state: DomainState): unknown {
  const ds = state.dataset
  const base = committedLevers(state)
  const b = computeBundle(ds, base)
  switch (name) {
    case 'get_cash_position':
      return {
        as_of: ds.entity.asOf,
        currency: 'EGP',
        total: egp(b.now.opening),
        accounts: ds.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, balance: egp(a.balance) })),
        min_cash_policy: egp(ds.policy.minCash),
      }
    case 'get_forecast':
      return args.horizon === '12m'
        ? { horizon: '12m', months: b.ahead.months.map((m) => ({ month: m.month.slice(0, 7), revenue: egp(m.totalRevenue), ebitda: egp(m.ebitda), closing: egp(m.closing) })), runway_months: b.ahead.runwayMonths }
        : { horizon: '13w', weeks: b.now.weeks.map((w) => ({ week: w.index + 1, start: w.start, inflow: egp(w.totalIn), outflow: egp(w.totalOut), closing: egp(w.closing), breach: w.breach })) }
    case 'list_risks':
      return b.risks
        .filter((r) => !args.severity || r.severity === args.severity)
        .map((r) => ({
          id: r.id,
          kind: r.kind,
          severity: r.severity,
          probability: r.probability,
          impact: egp(r.impact),
          week: r.week === null ? null : r.week + 1,
          interventions: r.interventions.map((i) => ({ id: i.id, kind: i.kind, cash_effect: egp(i.cashEffect), cost: egp(i.cost) })),
        }))
    case 'run_scenario': {
      const levers = (args.levers as Lever[] | undefined) ?? []
      const r = runScenario(ds, [...base, ...levers])
      return { min_closing: egp(r.now.minClosing), min_week: r.now.minWeek + 1, breach_weeks: r.now.breachWeeks.map((w) => w + 1), ending_cash_12m: egp(r.ahead.endingCash), warnings: r.warnings }
    }
    case 'list_decisions':
      return state.decisions.map((d) => ({ id: d.id, title: d.title, status: d.status, owner: d.owner, expected_min_cash_delta: egp(d.expectedMinCashDelta) }))
    case 'propose_action':
      return { status: 'proposal_recorded', requires_approval: true, note: 'Proposals never execute directly. A human must create, approve and dry-run the action.', lever: args.lever ?? null }
    default:
      return { error: 'unknown_tool' }
  }
}
