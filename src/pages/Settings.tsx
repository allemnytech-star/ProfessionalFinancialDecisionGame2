import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound, Play, RotateCcw, Terminal } from 'lucide-react'
import { PageHeader } from '../app/loop'
import { useCommands } from '../app/commands'
import { MCP_TOOLS, callTool } from '../mcp'
import { useFmt } from '../i18n/format'
import { playCue } from '../sound'
import { useDomain, usePrefs } from '../store'
import { Dialog } from '../ui/overlays'
import { Badge, Button, Card, CardHeader, Field, Input, KV, Mono, Segmented, Select, Tabs, Text, Textarea, Toggle } from '../ui/primitives'

function General() {
  const { t } = useTranslation()
  const f = useFmt()
  const prefs = usePrefs()
  const state = useDomain((s) => s.state)
  const cmd = useCommands()
  const reset = useDomain((s) => s.resetToSeed)
  const [minCash, setMinCash] = useState(Math.round(state.dataset.policy.minCash / 100))
  const [confirm, setConfirm] = useState(false)
  const ent = state.dataset.entity
  const p = state.dataset.policy
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title={t('settings.entity')} />
        <KV
          items={[
            {
              k: t('settings.name'),
              v: f.locale === 'ar' ? ent.nameAr : ent.name,
            },
            {
              k: t('settings.city'),
              v: f.locale === 'ar' ? ent.cityAr : ent.city,
            },
            { k: t('settings.staff'), v: f.num(ent.staff) },
            { k: t('settings.currency'), v: ent.currency },
            { k: t('settings.as_of'), v: f.date(ent.asOf, 'long') },
            { k: t('settings.week'), v: t('settings.week_value') },
          ]}
        />
      </Card>
      <Card>
        <CardHeader title={t('settings.policies')} subtitle={t('settings.policies_sub')} />
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field label={t('settings.min_cash')} hint={t('settings.min_cash_hint')}>
              <Input type="number" value={minCash} step={50000} min={0} onChange={(e) => setMinCash(Number(e.target.value))} />
            </Field>
          </div>
          <Button variant="primary" size="md" disabled={minCash * 100 === p.minCash || minCash < 0} onClick={() => cmd.updateMinCash(Math.round(minCash * 100))}>
            {t('common.save')}
          </Button>
        </div>
        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-ink-2">{t('settings.approvals')}</p>
          <ul className="space-y-1.5 text-xs text-ink-2">
            <li>{t('action.rule1')}</li>
            <li>{t('action.rule2')}</li>
            <li>{t('action.rule3')}</li>
          </ul>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('settings.display')} />
        <div className="space-y-5">
          <Field label={t('settings.language')}>
            <Segmented
              label={t('settings.language')}
              value={prefs.locale}
              onChange={(v) => prefs.set({ locale: v })}
              items={[
                { value: 'en', label: 'English' },
                { value: 'ar', label: 'العربية' },
              ]}
            />
          </Field>
          <Field label={t('settings.digits')} hint={t('settings.digits_hint')}>
            <Segmented
              label={t('settings.digits')}
              value={prefs.digits}
              onChange={(v) => prefs.set({ digits: v })}
              items={[
                { value: 'latn', label: '0123' },
                { value: 'arab', label: '٠١٢٣' },
              ]}
            />
          </Field>
          <Field label={t('settings.theme')}>
            <Segmented
              label={t('settings.theme')}
              value={prefs.theme}
              onChange={(v) => prefs.set({ theme: v })}
              items={[
                { value: 'system', label: t('settings.theme_system') },
                { value: 'light', label: t('settings.theme_light') },
                { value: 'dark', label: t('settings.theme_dark') },
              ]}
            />
          </Field>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('settings.sound')} subtitle={t('settings.sound_sub')} />
        <Toggle checked={prefs.sound} onChange={(v) => prefs.set({ sound: v })} label={t('settings.sound_toggle')} description={t('settings.sound_desc')} />
        <div className="mt-4 flex flex-wrap gap-1.5">
          {(['worldEnter', 'simStart', 'simComplete', 'planSaved', 'actionVerified'] as const).map((c) => (
            <Button key={c} size="xs" variant="quiet" disabled={!prefs.sound} onClick={() => playCue(c)}>
              {t(`settings.cue.${c}`)}
            </Button>
          ))}
        </div>
      </Card>
      <Card className="lg:col-span-2" tone="breach">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-ink">{t('settings.reset')}</p>
            <Text tone="muted" size="xs">
              {t('settings.reset_sub')}
            </Text>
          </div>
          <Button variant="danger" icon={<RotateCcw className="size-3.5" />} onClick={() => setConfirm(true)}>
            {t('settings.reset')}
          </Button>
        </div>
      </Card>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('settings.reset_confirm')}
        footer={
          <>
            <Button onClick={() => setConfirm(false)}>{t('common.cancel')}</Button>
            <Button
              variant="danger"
              onClick={() => {
                reset()
                setConfirm(false)
              }}
            >
              {t('settings.reset')}
            </Button>
          </>
        }
      >
        <Text tone="muted">{t('settings.reset_body')}</Text>
      </Dialog>
    </div>
  )
}

function ExternalAccess() {
  const { t } = useTranslation()
  const state = useDomain((s) => s.state)
  const [tool, setTool] = useState(MCP_TOOLS[0].name)
  const def = MCP_TOOLS.find((x) => x.name === tool)!
  const [args, setArgs] = useState(JSON.stringify(def.example, null, 2))
  const [out, setOut] = useState<string | null>(null)
  const token = useMemo(() => 'thv_demo_' + 'x'.repeat(8) + '…' + 'mock', [])
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card padded={false}>
        <div className="px-5 pt-4">
          <p className="text-sm font-semibold text-ink">{t('mcp.manifest')}</p>
          <p className="text-xs text-ink-3">{t('mcp.manifest_sub')}</p>
        </div>
        <ul className="mt-3 divide-y divide-line">
          {MCP_TOOLS.map((m) => (
            <li key={m.name} className="px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Mono className="text-sm text-ink">{m.name}</Mono>
                <Badge tone={m.access === 'read' ? 'neutral' : 'watch'}>{t(`mcp.access.${m.access}`)}</Badge>
                <Mono className="text-2xs text-ink-3">{m.scope}</Mono>
              </div>
              <p className="mt-1 text-xs text-ink-2">{t(m.descriptionKey)}</p>
              {Object.keys(m.input).length > 0 && (
                <p className="mt-1 font-mono text-2xs text-ink-3" dir="ltr">
                  {Object.entries(m.input)
                    .map(([k, v]) => `${k}${v.required ? '' : '?'}: ${v.type}`)
                    .join(', ')}
                </p>
              )}
            </li>
          ))}
        </ul>
        <div className="border-t border-line px-5 py-4">
          <div className="flex items-center gap-2 text-xs text-ink-2">
            <KeyRound className="size-3.5" />
            {t('mcp.token')}
            <Mono className="text-ink-3">{token}</Mono>
            <Badge tone="info">{t('mcp.preview')}</Badge>
          </div>
          <Text tone="faint" size="xs" className="mt-2">
            {t('mcp.write_note')}
          </Text>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('mcp.console')} subtitle={t('mcp.console_sub')} />
        <div className="space-y-3">
          <Field label={t('mcp.tool')}>
            <Select
              value={tool}
              onChange={(e) => {
                setTool(e.target.value)
                setArgs(JSON.stringify(MCP_TOOLS.find((x) => x.name === e.target.value)!.example, null, 2))
                setOut(null)
              }}
            >
              {MCP_TOOLS.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('mcp.args')}>
            <Textarea value={args} onChange={(e) => setArgs(e.target.value)} className="min-h-24 font-mono text-xs" dir="ltr" spellCheck={false} />
          </Field>
          <Button
            variant="primary"
            icon={<Play className="size-3.5" />}
            onClick={() => {
              try {
                setOut(JSON.stringify(callTool(tool, JSON.parse(args || '{}'), state), null, 2))
              } catch (e) {
                setOut(JSON.stringify({ error: String(e) }, null, 2))
              }
            }}
          >
            {t('mcp.call')}
          </Button>
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-3">
              <Terminal className="size-3.5" />
              {t('mcp.response')}
            </div>
            <pre className="max-h-96 overflow-auto rounded-lg border border-line bg-surface-2 p-3 font-mono text-2xs text-ink-2" dir="ltr">
              {out ?? t('mcp.no_response')}
            </pre>
          </div>
        </div>
      </Card>
    </div>
  )
}

export default function Settings() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'general' | 'mcp'>('general')
  return (
    <div>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <Tabs
        className="mb-6"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'general', label: t('settings.tab_general') },
          { value: 'mcp', label: t('settings.tab_mcp') },
        ]}
      />
      {tab === 'general' ? <General /> : <ExternalAccess />}
    </div>
  )
}
