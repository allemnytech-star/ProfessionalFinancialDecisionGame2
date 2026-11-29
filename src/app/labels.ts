import type { TFunction } from 'i18next'
import type { ActionStatus, DecisionStatus, Lever } from '../domain/types'
import type { Fmt } from '../i18n/format'
import type { Tone } from '../ui/primitives'
import { SEED } from '../store'

const clientName = (id: string, f: Fmt) => {
  const c = SEED.clients.find((x) => x.id === id)
  return c ? (f.locale === 'ar' ? c.nameAr : c.name) : id
}
const hireRole = (id: string) => SEED.plannedHires.find((h) => h.id === id)?.role ?? id
const recurringName = (id: string, t: TFunction) => {
  const r = SEED.recurring.find((x) => x.id === id)
  return r ? t(r.labelKey) : id
}

/** Human description of a lever in the active language. */
export function leverText(l: Lever, t: TFunction, f: Fmt): string {
  switch (l.kind) {
    case 'price_change':
      return t('lever.price_change', { pct: f.num(l.pct, 1) })
    case 'new_client':
      return t('lever.new_client', { amount: f.money(l.monthlyFee, { compact: true, currency: l.currency }), date: f.date(l.startDate) })
    case 'churn':
      return t('lever.churn', { client: clientName(l.clientId, f), date: f.date(l.fromDate) })
    case 'hire':
      return t('lever.hire', { count: l.count, amount: f.money(l.monthlyGross, { compact: true }), date: f.date(l.startDate) })
    case 'defer_hire':
      return t('lever.defer_hire', { role: t(`hire.${l.hireId}`, { defaultValue: hireRole(l.hireId) }), months: l.months })
    case 'salary_increase':
      return t('lever.salary_increase', { pct: f.num(l.pct, 1), date: f.date(l.fromDate) })
    case 'dso_shift':
      return t(l.scope === 'new' ? 'lever.dso_shift_new' : 'lever.dso_shift', { days: f.num(Math.abs(l.days)), dir: t(l.days < 0 ? 'lever.faster' : 'lever.slower') })
    case 'dpo_shift':
      return t('lever.dpo_shift', { days: f.num(Math.abs(l.days)), dir: t(l.days > 0 ? 'lever.later' : 'lever.sooner') })
    case 'fx_shock':
      return t('lever.fx_shock', { pct: f.num(l.pct, 1) })
    case 'capex':
      return t('lever.capex', { amount: f.money(l.amount, { compact: true }), date: f.date(l.date) })
    case 'credit_line':
      return t('lever.credit_line', { amount: f.money(l.amount, { compact: true }), rate: f.num(l.ratePct, 1), months: l.termMonths })
    case 'collect_early':
      return t('lever.collect_early', { invoices: l.invoiceIds.join(', '), pct: f.num(l.discountPct, 1), date: f.date(l.date) })
    case 'factoring':
      return t('lever.factoring', { invoices: l.invoiceIds.join(', '), pct: f.num(l.advancePct), fee: f.num(l.feePct, 1) })
    case 'pause_vendor':
      return t('lever.pause_vendor', { vendor: recurringName(l.recurringId, t), months: l.months })
    case 'fx_hedge':
      return t('lever.fx_hedge', { pct: f.num(l.coverPct), rate: f.num(l.rate, 2) })
    case 'defer_bill':
      return t('lever.defer_bill', { count: l.billIds.length, days: l.days })
    case 'reduce_headcount':
      return t('lever.reduce_headcount', { count: l.count, date: f.date(l.fromDate) })
  }
}

export const ACTION_TONE: Record<ActionStatus, Tone> = {
  draft: 'neutral',
  pending_approval: 'watch',
  approved: 'info',
  dry_run_ok: 'accent',
  executed: 'accent',
  verified: 'safe',
  failed: 'breach',
  rolled_back: 'neutral',
}

export const DECISION_TONE: Record<DecisionStatus, Tone> = {
  proposed: 'watch',
  decided: 'info',
  in_action: 'accent',
  verified: 'safe',
  rejected: 'neutral',
}

export const severityTone = (s: 'watch' | 'breach'): Tone => (s === 'breach' ? 'breach' : 'watch')

export function personaName(id: string, f: Fmt): string {
  const p = SEED.personas.find((x) => x.id === id)
  return p ? (f.locale === 'ar' ? p.nameAr : p.name) : id
}

export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`
