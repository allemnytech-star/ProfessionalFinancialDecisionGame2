import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { usePrefs } from '../store'
import { ar } from './ar'
import { en } from './en'
import { makeFmt } from './format'

const fmt = () => {
  const p = usePrefs.getState()
  return makeFmt(p.locale, p.digits)
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: usePrefs.getState().locale,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
})

// {{value, money}} · {{value, moneyFull}} · {{value, date}} · {{value, num}} · {{value, week}}
i18n.services.formatter?.add('money', (v) => fmt().money(Number(v), { compact: true }))
i18n.services.formatter?.add('moneySigned', (v) => fmt().money(Number(v), { compact: true, sign: true }))
i18n.services.formatter?.add('moneyFull', (v) => fmt().money(Number(v)))
i18n.services.formatter?.add('usd', (v) => fmt().money(Number(v), { compact: true, currency: 'USD' }))
i18n.services.formatter?.add('date', (v) => fmt().date(String(v)))
i18n.services.formatter?.add('num', (v) => fmt().num(Number(v), Number.isInteger(Number(v)) ? 0 : 1))
i18n.services.formatter?.add('week', (v) => fmt().week(Number(v) - 1))

export default i18n
