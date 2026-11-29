import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileUp, Upload } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useCommands } from '../app/commands'
import type { Invoice } from '../domain/types'
import { addDays } from '../engine'
import { useFmt } from '../i18n/format'
import { useDomain } from '../store'
import { Dialog } from '../ui/overlays'
import { Badge, Button, Card, Field, Input, Money, Mono, Table, Tabs, TBody, TD, TH, THead, TR, Text, Textarea } from '../ui/primitives'

type Tab = 'ar' | 'ap' | 'clients' | 'vendors' | 'payroll' | 'tax' | 'fx'

const SAMPLE = 'id,client_id,issue_date,terms_days,net_egp,memo\nP-1060,c-bunn,2026-01-10,30,140000,Seasonal menu campaign'

function parseCsv(text: string, clientIds: Set<string>): { invoices: Invoice[]; errors: number[] } {
  const lines = text.trim().split(/\r?\n/).filter(Boolean)
  const out: Invoice[] = []
  const errors: number[] = []
  lines.slice(1).forEach((line, i) => {
    const [id, clientId, issue, terms, net, memo] = line.split(',').map((s) => s.trim())
    const n = Number(net)
    if (!id || !clientIds.has(clientId) || !/^\d{4}-\d{2}-\d{2}$/.test(issue) || !Number.isFinite(n) || n <= 0) {
      errors.push(i + 2)
      return
    }
    out.push({
      id,
      clientId,
      issueDate: issue,
      dueDate: addDays(issue, Number(terms) || 30),
      net: Math.round(n * 100),
      vat: Math.round(n * 14),
      currency: 'EGP',
      status: 'open',
      memo,
    })
  })
  return { invoices: out, errors }
}

export default function Data() {
  const { t } = useTranslation()
  const f = useFmt()
  const cmd = useCommands()
  const ds = useDomain((d) => d.state.dataset)
  const [tab, setTab] = useState<Tab>('ar')
  const [importOpen, setImportOpen] = useState(false)
  const [csv, setCsv] = useState(SAMPLE)
  const fileRef = useRef<HTMLInputElement>(null)
  const clientName = (id: string) => {
    const c = ds.clients.find((x) => x.id === id)
    return c ? (f.locale === 'ar' ? c.nameAr : c.name) : id
  }
  const vendorName = (id: string) => {
    const v = ds.vendors.find((x) => x.id === id)
    return v ? (f.locale === 'ar' ? v.nameAr : v.name) : id
  }
  const parsed = parseCsv(csv, new Set(ds.clients.map((c) => c.id)))
  const payrollTotal = ds.employees.reduce((s, e) => s + e.monthlyGross, 0)

  return (
    <div>
      <PageHeader
        title={t('data.title')}
        subtitle={t('data.subtitle')}
        actions={
          <Button variant="primary" icon={<Upload className="size-3.5" />} onClick={() => setImportOpen(true)}>
            {t('data.import')}
          </Button>
        }
      />
      <Card padded={false}>
        <Tabs
          className="px-3"
          value={tab}
          onChange={setTab}
          items={[
            {
              value: 'ar',
              label: t('data.tab.ar'),
              count: ds.invoices.filter((i) => i.status === 'open').length,
            },
            {
              value: 'ap',
              label: t('data.tab.ap'),
              count: ds.bills.filter((b) => b.status === 'open').length,
            },
            {
              value: 'clients',
              label: t('data.tab.clients'),
              count: ds.clients.length,
            },
            {
              value: 'vendors',
              label: t('data.tab.vendors'),
              count: ds.vendors.length,
            },
            {
              value: 'payroll',
              label: t('data.tab.payroll'),
              count: ds.employees.length,
            },
            { value: 'tax', label: t('data.tab.tax') },
            { value: 'fx', label: t('data.tab.fx') },
          ]}
        />
        <div className="max-h-[70vh] overflow-y-auto">
          {tab === 'ar' && (
            <Table>
              <THead>
                <tr>
                  <TH>{t('data.col.invoice')}</TH>
                  <TH>{t('data.col.client')}</TH>
                  <TH>{t('data.col.issued')}</TH>
                  <TH>{t('data.col.due')}</TH>
                  <TH align="end">{t('data.col.gross')}</TH>
                  <TH>{t('data.col.status')}</TH>
                </tr>
              </THead>
              <TBody>
                {[...ds.invoices]
                  .sort((a, b) => b.issueDate.localeCompare(a.issueDate))
                  .map((i) => (
                    <TR key={i.id}>
                      <TD>
                        <Mono className="text-ink">{i.id}</Mono>
                        {i.memo && i.memo !== 'retainer' && <p className="text-2xs text-ink-3">{i.memo}</p>}
                      </TD>
                      <TD className="text-ink-2">{clientName(i.clientId)}</TD>
                      <TD className="text-xs text-ink-2">{f.date(i.issueDate)}</TD>
                      <TD className="text-xs text-ink-2">{f.date(i.dueDate)}</TD>
                      <TD align="end">
                        <Money value={i.net + i.vat} currency={i.currency} compact={false} />
                      </TD>
                      <TD>
                        <Badge tone={i.status === 'paid' ? 'safe' : i.issueDate > ds.entity.asOf ? 'info' : 'watch'}>{i.status === 'paid' ? t('data.paid') : i.issueDate > ds.entity.asOf ? t('data.scheduled') : t('data.open')}</Badge>
                      </TD>
                    </TR>
                  ))}
              </TBody>
            </Table>
          )}
          {tab === 'ap' && (
            <Table>
              <THead>
                <tr>
                  <TH>{t('data.col.bill')}</TH>
                  <TH>{t('data.col.vendor')}</TH>
                  <TH>{t('data.col.due')}</TH>
                  <TH align="end">{t('data.col.gross')}</TH>
                  <TH>{t('data.col.status')}</TH>
                </tr>
              </THead>
              <TBody>
                {ds.bills.map((b) => (
                  <TR key={b.id}>
                    <TD>
                      <Mono className="text-ink">{b.id}</Mono>
                    </TD>
                    <TD className="text-ink-2">{vendorName(b.vendorId)}</TD>
                    <TD className="text-xs text-ink-2">{f.date(b.dueDate)}</TD>
                    <TD align="end">
                      <Money value={b.net + b.vat} compact={false} />
                    </TD>
                    <TD>
                      <Badge tone={b.status === 'paid' ? 'safe' : 'watch'}>{b.status === 'paid' ? t('data.paid') : t('data.open')}</Badge>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          {tab === 'clients' && (
            <Table>
              <THead>
                <tr>
                  <TH>{t('data.col.client')}</TH>
                  <TH>{t('data.col.type')}</TH>
                  <TH align="end">{t('data.col.fee')}</TH>
                  <TH align="end">{t('data.col.terms')}</TH>
                  <TH align="end">{t('data.col.late')}</TH>
                </tr>
              </THead>
              <TBody>
                {ds.clients.map((c) => (
                  <TR key={c.id}>
                    <TD>
                      <p className="text-ink">{f.locale === 'ar' ? c.nameAr : c.name}</p>
                      <p className="text-2xs text-ink-3">{c.sector}</p>
                    </TD>
                    <TD>
                      <Badge tone={c.kind === 'retainer' ? 'accent' : 'neutral'}>{t(`data.kind.${c.kind}`)}</Badge>
                    </TD>
                    <TD align="end">{c.monthlyFee ? <Money value={c.monthlyFee} currency={c.currency} /> : <span className="text-ink-3">—</span>}</TD>
                    <TD align="end" className="text-xs">
                      {t('kpi.days', { n: c.termsDays })}
                    </TD>
                    <TD align="end">
                      <Input
                        type="number"
                        aria-label={t('data.col.late')}
                        className="ms-auto h-7 w-20 text-end text-xs tnum"
                        defaultValue={c.avgDaysLate}
                        min={0}
                        max={120}
                        onBlur={(e) => {
                          const v = Math.max(0, Math.min(120, Math.round(Number(e.target.value))))
                          if (v !== c.avgDaysLate) cmd.updateClientLateness(c.id, v)
                        }}
                      />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          {tab === 'vendors' && (
            <Table>
              <THead>
                <tr>
                  <TH>{t('data.col.vendor')}</TH>
                  <TH>{t('data.col.category')}</TH>
                  <TH>{t('data.col.currency')}</TH>
                  <TH align="end">{t('data.col.criticality')}</TH>
                </tr>
              </THead>
              <TBody>
                {ds.vendors.map((v) => (
                  <TR key={v.id}>
                    <TD className="text-ink">{f.locale === 'ar' ? v.nameAr : v.name}</TD>
                    <TD className="text-ink-2">{t(`data.vcat.${v.category}`)}</TD>
                    <TD>
                      <Mono>{v.currency}</Mono>
                    </TD>
                    <TD align="end">{f.pct(v.serviceCriticality)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          {tab === 'payroll' && (
            <>
              <div className="flex flex-wrap gap-6 px-5 py-4">
                <div>
                  <p className="text-2xs text-ink-3">{t('data.payroll_total')}</p>
                  <Money value={payrollTotal} className="text-lg font-semibold" />
                </div>
                <div>
                  <p className="text-2xs text-ink-3">{t('data.planned_hires')}</p>
                  <p className="text-sm text-ink">{ds.plannedHires.map((h) => `${t(`hire.${h.id}`, { defaultValue: h.role })} · ${f.date(h.startDate)}`).join(' — ')}</p>
                </div>
              </div>
              <Table>
                <THead>
                  <tr>
                    <TH>{t('data.col.name')}</TH>
                    <TH>{t('data.col.role')}</TH>
                    <TH>{t('data.col.dept')}</TH>
                    <TH align="end">{t('data.col.gross_month')}</TH>
                  </tr>
                </THead>
                <TBody>
                  {ds.employees.map((e) => (
                    <TR key={e.id}>
                      <TD className="text-ink">{f.locale === 'ar' ? e.nameAr : e.name}</TD>
                      <TD className="text-ink-2">{e.role}</TD>
                      <TD>
                        <Badge>{t(`data.dept.${e.dept}`)}</Badge>
                      </TD>
                      <TD align="end">
                        <Money value={e.monthlyGross} compact={false} />
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </>
          )}
          {tab === 'tax' && (
            <div className="grid gap-4 p-5 md:grid-cols-2">
              <Card>
                <p className="text-sm font-semibold text-ink">{t('data.tax.rules')}</p>
                <ul className="mt-3 space-y-2 text-sm text-ink-2">
                  <li>{t('data.tax.vat', { pct: f.pct(ds.policy.vatRate) })}</li>
                  <li>
                    {t('data.tax.si', {
                      day: ds.policy.siDueDay,
                      emp: f.pct(ds.policy.employerSiRate),
                      wh: f.pct(ds.policy.withholdingRate),
                    })}
                  </li>
                  <li>{t('data.tax.payroll', { day: ds.policy.payrollDay })}</li>
                  <li>{t('data.tax.weekend')}</li>
                </ul>
              </Card>
              <Card padded={false}>
                <Table>
                  <THead>
                    <tr>
                      <TH>{t('data.col.obligation')}</TH>
                      <TH>{t('data.col.due')}</TH>
                      <TH align="end">{t('data.col.amount')}</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {ds.taxes.map((x) => (
                      <TR key={x.id}>
                        <TD className="text-ink">{t(`data.tax.kind.${x.kind}`, { period: x.period })}</TD>
                        <TD className="text-xs text-ink-2">{f.date(x.dueDate)}</TD>
                        <TD align="end">
                          <Money value={x.amount} compact={false} />
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
                <Text tone="faint" size="xs" className="px-4 py-3">
                  {t('data.tax.generated')}
                </Text>
              </Card>
            </div>
          )}
          {tab === 'fx' && (
            <Table>
              <THead>
                <tr>
                  <TH>{t('data.col.date')}</TH>
                  <TH align="end">{t('data.col.rate')}</TH>
                </tr>
              </THead>
              <TBody>
                {ds.fx.map((r) => (
                  <TR key={r.date}>
                    <TD className="text-ink-2">{f.date(r.date, 'long')}</TD>
                    <TD align="end">{f.num(r.usdEgp, 2)}</TD>
                  </TR>
                ))}
                <TR>
                  <TD colSpan={2} className="text-2xs text-ink-3">
                    {t('data.fx_note', { vol: f.pct(ds.fxVol) })}
                  </TD>
                </TR>
              </TBody>
            </Table>
          )}
        </div>
      </Card>

      <Dialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={t('data.import_title')}
        footer={
          <>
            <Button onClick={() => setImportOpen(false)}>{t('common.cancel')}</Button>
            <Button
              variant="primary"
              disabled={!parsed.invoices.length}
              onClick={() => {
                cmd.importInvoices(parsed.invoices)
                setImportOpen(false)
              }}
            >
              {t('data.import_n', { count: parsed.invoices.length })}
            </Button>
          </>
        }
      >
        <Text tone="muted" size="xs" className="mb-3">
          {t('data.import_help')}
        </Text>
        <Field label={t('data.csv')}>
          <Textarea value={csv} onChange={(e) => setCsv(e.target.value)} className="min-h-36 font-mono text-xs" dir="ltr" spellCheck={false} />
        </Field>
        <div className="mt-3 flex items-center justify-between gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) setCsv(await file.text())
            }}
          />
          <Button size="xs" variant="ghost" icon={<FileUp className="size-3" />} onClick={() => fileRef.current?.click()}>
            {t('data.choose_file')}
          </Button>
          <span className="text-2xs text-ink-3">
            {t('data.parsed', { ok: parsed.invoices.length })}
            {parsed.errors.length > 0 && <span className="text-breach"> · {t('data.parse_errors', { rows: parsed.errors.join(', ') })}</span>}
          </span>
        </div>
      </Dialog>
    </div>
  )
}
