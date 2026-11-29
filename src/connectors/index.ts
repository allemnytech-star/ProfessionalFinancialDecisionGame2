import type { Action, ConnectorKind } from '../domain/types'

export interface DryRunResult {
  ok: boolean
  /** i18n keys with params, rendered by the UI */
  preview: string[]
}

export interface ExecuteResult {
  ok: boolean
  ref?: string
  error?: string
}

export interface Connector {
  kind: ConnectorKind
  name: string
  validate(a: Action): Promise<DryRunResult>
  execute(a: Action): Promise<ExecuteResult>
  rollback(a: Action): Promise<{ ok: boolean }>
}

export interface ConnectorOptions {
  failNext: () => boolean
  latencyMs?: number
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function previewFor(a: Action): string[] {
  const l = a.lever
  switch (l.kind) {
    case 'collect_early':
      return [`dry.collect_early|${l.invoiceIds.join(', ')}|${l.discountPct}`, `dry.notify_client`, `dry.ledger_update`]
    case 'factoring':
      return [`dry.factoring|${l.invoiceIds.join(', ')}|${l.advancePct}`, `dry.bank_kyc`, `dry.ledger_update`]
    case 'credit_line':
      return [`dry.credit|${l.ratePct}|${l.termMonths}`, `dry.bank_kyc`, `dry.covenant_ok`]
    case 'defer_hire':
      return [`dry.defer_hire|${l.months}`, `dry.hr_notify`]
    case 'pause_vendor':
      return [`dry.pause_vendor|${l.months}`, `dry.vendor_notice`]
    case 'fx_hedge':
      return [`dry.fx_hedge|${l.coverPct}|${l.rate}`, `dry.bank_kyc`]
    case 'defer_bill':
      return [`dry.defer_bill|${l.billIds.length}|${l.days}`, `dry.vendor_notice`]
    default:
      return [`dry.generic`, `dry.ledger_update`]
  }
}

function make(kind: ConnectorKind, name: string, prefix: string, opts: ConnectorOptions): Connector {
  const latency = opts.latencyMs ?? 700
  let counter = 4100
  return {
    kind,
    name,
    async validate(a) {
      await wait(latency)
      return { ok: true, preview: previewFor(a) }
    },
    async execute(a) {
      await wait(latency * 1.4)
      if (opts.failNext()) return { ok: false, error: kind === 'bank' ? 'err.bank_timeout' : kind === 'erp' ? 'err.erp_lock' : 'err.gateway_declined' }
      return { ok: true, ref: `${prefix}-${a.id.slice(-4).toUpperCase()}-${counter++}` }
    },
    async rollback() {
      await wait(latency)
      return { ok: true }
    },
  }
}

export function makeConnectors(opts: ConnectorOptions): Record<ConnectorKind, Connector> {
  return {
    bank: make('bank', 'CIB Business API (mock)', 'CIB', opts),
    erp: make('erp', 'Odoo ERP (mock)', 'ODOO', opts),
    payments: make('payments', 'Paymob Collections (mock)', 'PMB', opts),
  }
}
