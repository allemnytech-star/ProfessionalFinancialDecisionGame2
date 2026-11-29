import { useTranslation } from 'react-i18next'
import { usePrefs, type Locale } from '../store'

export function intlLocale(locale: Locale, digits: 'latn' | 'arab'): string {
  if (locale === 'ar') return digits === 'arab' ? 'ar-EG-u-nu-arab' : 'ar-EG-u-nu-latn'
  return 'en-US'
}

export interface Fmt {
  locale: Locale
  rtl: boolean
  money: (minor: number, opts?: { compact?: boolean; currency?: 'EGP' | 'USD'; sign?: boolean; bare?: boolean }) => string
  num: (n: number, digits?: number) => string
  pct: (ratio: number, digits?: number) => string
  date: (iso: string, style?: 'short' | 'long' | 'day') => string
  month: (iso: string) => string
  week: (index: number) => string
  time: (ts: number) => string
}

const cache = new Map<string, Fmt>()

export function makeFmt(locale: Locale, digits: 'latn' | 'arab'): Fmt {
  const key = `${locale}-${digits}`
  const hit = cache.get(key)
  if (hit) return hit
  const loc = intlLocale(locale, digits)
  const compactF = new Intl.NumberFormat(loc, { notation: 'compact', maximumFractionDigits: 2, minimumFractionDigits: 0 })
  const fullF = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 })
  const centsF = new Intl.NumberFormat(loc, { maximumFractionDigits: 2, minimumFractionDigits: 0 })
  const label = (c: 'EGP' | 'USD') => (locale === 'ar' ? (c === 'EGP' ? 'ج.م' : 'دولار') : c)
  const fmt: Fmt = {
    locale,
    rtl: locale === 'ar',
    money(minor, o = {}) {
      const c = o.currency ?? 'EGP'
      const v = minor / 100
      const abs = Math.abs(v)
      let body: string
      if (o.compact && abs >= 10_000) body = compactF.format(abs)
      else body = (c === 'USD' ? centsF : fullF).format(abs)
      const sign = v < 0 ? '−' : o.sign && v > 0 ? '+' : ''
      if (o.bare) return `${sign}${body}`
      return locale === 'ar' ? `${sign}${body} ${label(c)}` : `${sign}${label(c)} ${body}`
    },
    num: (n, d = 0) => new Intl.NumberFormat(loc, { maximumFractionDigits: d, minimumFractionDigits: d }).format(n),
    pct: (r, d = 0) => new Intl.NumberFormat(loc, { style: 'percent', maximumFractionDigits: d, minimumFractionDigits: d }).format(r),
    date(iso, style = 'short') {
      const dt = new Date(`${iso}T00:00:00Z`)
      const opts: Intl.DateTimeFormatOptions =
        style === 'long' ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : style === 'day' ? { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }
      return new Intl.DateTimeFormat(loc, opts).format(dt)
    },
    month: (iso) => new Intl.DateTimeFormat(loc, { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`)),
    week: (i) => (locale === 'ar' ? `أ${new Intl.NumberFormat(loc).format(i + 1)}` : `W${i + 1}`),
    time: (ts) => new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', second: '2-digit', day: 'numeric', month: 'short' }).format(new Date(ts)),
  }
  cache.set(key, fmt)
  return fmt
}

export function useFmt(): Fmt {
  useTranslation() // re-render on language change
  const locale = usePrefs((p) => p.locale)
  const digits = usePrefs((p) => p.digits)
  return makeFmt(locale, digits)
}
