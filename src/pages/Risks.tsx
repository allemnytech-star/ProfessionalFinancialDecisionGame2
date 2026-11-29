import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { RiskCard, useView } from '../app/widgets'
import { useFmt } from '../i18n/format'
import { Card, EmptyState, Money, Segmented, Stat, Table, TBody, TD, TH, THead, TR } from '../ui/primitives'
import { useDomain } from '../store'

export default function Risks() {
  const { t } = useTranslation()
  const f = useFmt()
  const { base } = useView()
  const ds = useDomain((d) => d.state.dataset)
  const [filter, setFilter] = useState<'all' | 'breach' | 'watch'>('all')
  const risks = base.risks.filter((r) => filter === 'all' || r.severity === filter)
  const exposure = base.risks.reduce((s, r) => s + r.impact * r.probability, 0)

  const reserves = ds.accounts
  const covenantRows = [
    {
      k: t('risks.cov.min_cash'),
      limit: f.money(ds.policy.minCash, { compact: true }),
      actual: f.money(base.now.minClosing, { compact: true }),
      ok: base.now.minClosing >= ds.policy.minCash,
    },
    {
      k: t('risks.cov.payroll'),
      limit: `${f.num(ds.policy.payrollCoverageTarget, 1)}×`,
      actual: (() => {
        const w = base.now.weeks.filter((x) => x.outflows.payroll > 0).map((x) => x.opening / x.outflows.payroll)
        return `${f.num(Math.min(...w), 2)}×`
      })(),
      ok: !base.risks.some((r) => r.kind === 'payroll_coverage'),
    },
    {
      k: t('risks.cov.concentration'),
      limit: f.pct(ds.policy.concentrationLimit),
      actual: base.risks.find((r) => r.kind === 'concentration') ? t('risks.cov.exceeded') : t('risks.cov.within'),
      ok: !base.risks.some((r) => r.kind === 'concentration'),
    },
  ]

  return (
    <div>
      <PageHeader
        stages={['understand']}
        title={t('risks.title')}
        subtitle={t('risks.subtitle')}
        actions={
          <Segmented
            label={t('risks.filter')}
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'all', label: t('common.all') },
              { value: 'breach', label: t('severity.breach') },
              { value: 'watch', label: t('severity.watch') },
            ]}
          />
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <Stat
            label={t('risks.open')}
            value={base.risks.length}
            sub={t('risks.breach_count', {
              n: base.risks.filter((r) => r.severity === 'breach').length,
            })}
            tone={base.risks.some((r) => r.severity === 'breach') ? 'breach' : 'safe'}
          />
        </Card>
        <Card>
          <Stat label={t('risks.expected_exposure')} value={<Money value={exposure} />} sub={t('risks.exposure_sub')} />
        </Card>
        <Card>
          <Stat label={t('risks.interventions_count')} value={base.risks.reduce((s, r) => s + r.interventions.length, 0)} sub={t('risks.interventions_sub')} />
        </Card>
        <Card>
          <Stat label={t('risks.best_single')} value={<Money value={Math.max(0, ...base.risks.flatMap((r) => r.interventions.map((i) => i.cashEffect)))} sign />} sub={t('risks.best_single_sub')} tone="safe" />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">{risks.length === 0 ? <EmptyState icon={<ShieldCheck className="size-6" />} title={t('risks.none')} body={t('risks.none_body')} /> : risks.map((r) => <RiskCard key={r.id} risk={r} />)}</div>
        <div className="space-y-4">
          <Card padded={false}>
            <div className="px-5 pt-4">
              <p className="text-sm font-semibold text-ink">{t('risks.covenants')}</p>
              <p className="text-xs text-ink-3">{t('risks.covenants_sub')}</p>
            </div>
            <Table className="mt-3">
              <THead>
                <tr>
                  <TH>{t('risks.cov.rule')}</TH>
                  <TH align="end">{t('risks.cov.limit')}</TH>
                  <TH align="end">{t('risks.cov.actual')}</TH>
                </tr>
              </THead>
              <TBody>
                {covenantRows.map((r) => (
                  <TR key={r.k}>
                    <TD className="text-xs text-ink-2">{r.k}</TD>
                    <TD align="end" className="text-xs">
                      {r.limit}
                    </TD>
                    <TD align="end" className={r.ok ? 'text-xs text-safe' : 'text-xs font-semibold text-breach'}>
                      {r.actual}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </Card>
          <Card padded={false}>
            <div className="px-5 pt-4">
              <p className="text-sm font-semibold text-ink">{t('risks.reserves')}</p>
              <p className="text-xs text-ink-3">{t('risks.reserves_sub')}</p>
            </div>
            <ul className="mt-2 divide-y divide-line px-5 pb-3">
              {reserves.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="truncate text-ink-2">{f.locale === 'ar' ? a.nameAr : a.name}</span>
                  <Money value={a.balance} currency={a.currency} className="font-medium text-ink" />
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
