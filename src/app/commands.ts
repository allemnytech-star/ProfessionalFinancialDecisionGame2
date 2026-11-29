import { useTranslation } from 'react-i18next'
import { makeConnectors } from '../connectors'
import type { Action, Decision, DecisionOption, Lever, Scenario } from '../domain/types'
import { cashNow, verifyAction, weekIndex } from '../engine'
import { committedLevers, connectorFor, expectedDateFor, requiredRolesFor } from '../governance/policy'
import { playCue } from '../sound'
import { actorOf, useDomain, usePrefs, useUi } from '../store'
import { uid } from './labels'

const connectors = makeConnectors({
  failNext: () => {
    const p = usePrefs.getState()
    if (p.failNextExecution) {
      p.set({ failNextExecution: false })
      return true
    }
    return false
  },
})

export { connectors }

/** Expected cash effect of a lever at its own expected date's week (engine-measured). */
export function expectedCashFor(lever: Lever): { cash: number; date: string } {
  const { state } = useDomain.getState()
  const ds = state.dataset
  const base = committedLevers(state)
  const date = expectedDateFor(lever, ds)
  const a = cashNow(ds, base)
  const b = cashNow(ds, [...base, lever])
  const w = Math.max(0, Math.min(12, weekIndex(ds.entity.asOf, date)))
  const atWeek = b.weeks[w].closing - a.weeks[w].closing
  const cash = atWeek !== 0 ? atWeek : b.minClosing - a.minClosing
  return { cash, date }
}

export function useCommands() {
  const { t } = useTranslation()
  const dispatch = useDomain((d) => d.dispatch)
  const toast = useUi((u) => u.toast)
  const persona = () => usePrefs.getState().personaId
  const actor = () => actorOf(persona())

  return {
    saveScenario(name: string, levers: Lever[], seed: number, id?: string): Scenario {
      const scenario: Scenario = { id: id ?? uid('sc'), name, levers, createdAt: Date.now(), seed }
      dispatch({ type: 'scenario.saved', scenario }, actor())
      playCue('planSaved')
      toast({ tone: 'safe', title: t('toast.scenario_saved'), body: name })
      return scenario
    },
    deleteScenario(id: string) {
      dispatch({ type: 'scenario.deleted', id }, actor())
    },
    createDecision(input: { title: string; rationale: string; riskId?: string; options: DecisionOption[]; chosenOptionId?: string | null }): Decision {
      const decision: Decision = {
        id: uid('dec'),
        title: input.title,
        rationale: input.rationale,
        owner: persona(),
        riskId: input.riskId,
        options: input.options,
        chosenOptionId: null,
        status: 'proposed',
        createdAt: Date.now(),
        expectedMinCashDelta: input.options[0]?.expectedMinCashDelta ?? 0,
      }
      dispatch({ type: 'decision.created', decision }, actor())
      if (input.chosenOptionId) dispatch({ type: 'decision.chosen', id: decision.id, optionId: input.chosenOptionId }, actor())
      playCue('planSaved')
      toast({ tone: 'safe', title: t('toast.decision_saved'), body: input.title })
      return decision
    },
    chooseOption(id: string, optionId: string) {
      dispatch({ type: 'decision.chosen', id, optionId }, actor())
    },
    rejectDecision(id: string) {
      dispatch({ type: 'decision.rejected', id }, actor())
    },
    createActions(decision: Decision): Action[] {
      const opt = decision.options.find((o) => o.id === decision.chosenOptionId)
      if (!opt) return []
      const ds = useDomain.getState().state.dataset
      const created: Action[] = []
      for (const lever of opt.levers) {
        const exp = expectedCashFor(lever)
        const amount = lever.kind === 'credit_line' ? lever.amount : Math.abs(exp.cash)
        const action: Action = {
          id: uid('act'),
          decisionId: decision.id,
          lever,
          connector: connectorFor(lever),
          amount,
          expectedCash: exp.cash,
          expectedDate: exp.date,
          createdBy: persona(),
          approvals: [],
          requiredRoles: requiredRolesFor(amount, ds),
          status: 'draft',
          createdAt: Date.now(),
        }
        dispatch({ type: 'action.created', action }, actor())
        created.push(action)
      }
      toast({ tone: 'neutral', title: t('toast.actions_created', { count: created.length }) })
      return created
    },
    submit(a: Action) {
      dispatch({ type: 'action.submitted', id: a.id }, actor())
    },
    approve(a: Action) {
      const p = useDomain.getState().state.dataset.personas.find((x) => x.id === persona())!
      dispatch({ type: 'action.approved', id: a.id, approval: { personaId: p.id, role: p.role, at: Date.now() } }, actor())
      toast({ tone: 'safe', title: t('toast.approved') })
    },
    async dryRun(a: Action) {
      const res = await connectors[a.connector].validate(a)
      dispatch({ type: 'action.dry_run', id: a.id, ok: res.ok, preview: res.preview }, { type: 'system', id: a.connector })
    },
    async execute(a: Action) {
      const res = await connectors[a.connector].execute(a)
      if (res.ok) {
        dispatch({ type: 'action.executed', id: a.id, ref: res.ref!, at: Date.now() }, { type: 'system', id: a.connector })
        toast({ tone: 'safe', title: t('toast.executed'), body: res.ref })
      } else {
        dispatch({ type: 'action.failed', id: a.id, error: res.error!, at: Date.now() }, { type: 'system', id: a.connector })
        toast({ tone: 'breach', title: t('toast.failed'), body: t(res.error!) })
      }
    },
    retry(a: Action) {
      dispatch({ type: 'action.retry', id: a.id }, actor())
    },
    async rollback(a: Action) {
      await connectors[a.connector].rollback(a)
      dispatch({ type: 'action.rolled_back', id: a.id }, actor())
      toast({ tone: 'neutral', title: t('toast.rolled_back') })
    },
    verify(a: Action) {
      const { outcome, lesson } = verifyAction(a, Date.now())
      dispatch({ type: 'outcome.verified', outcome, lesson }, { type: 'system', id: 'ledger' })
      playCue('actionVerified')
      toast({ tone: 'safe', title: t('toast.verified'), body: t(lesson.key, { pct: lesson.params.pct }) })
    },
    updateMinCash(minCash: number) {
      dispatch({ type: 'policy.updated', minCash }, actor())
      toast({ tone: 'neutral', title: t('toast.policy_updated') })
    },
    updateClientLateness(id: string, avgDaysLate: number) {
      dispatch({ type: 'client.updated', id, avgDaysLate }, actor())
    },
    importInvoices(invoices: import('../domain/types').Invoice[]) {
      dispatch({ type: 'data.imported', invoices }, actor())
      toast({ tone: 'safe', title: t('toast.imported', { count: invoices.length }) })
    },
  }
}
