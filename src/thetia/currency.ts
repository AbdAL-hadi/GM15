import { useSyncExternalStore } from 'react'
import type { Item } from './catalog'
import { useLang } from './i18n'

/* Display currency for the storefront. Prices are stored and charged in shekels;
   other currencies are converted for display only. */
export type Currency = 'ILS' | 'USD' | 'EGP'
export const currencies: Currency[] = ['ILS', 'USD', 'EGP']

/** Placeholder rates, 1 ILS in each currency. Replace with live rates from the backend. */
export const RATES: Record<Currency, number> = { ILS: 1, USD: 0.28, EGP: 13.8 }

export const currencyLabel: Record<Currency, { ar: string; en: string; symbol: string }> = {
  ILS: { ar: 'شيكل', en: 'Shekel', symbol: '₪' },
  USD: { ar: 'دولار أمريكي', en: 'US dollar', symbol: '$' },
  EGP: { ar: 'جنيه مصري', en: 'Egyptian pound', symbol: 'E£' },
}

const KEY = 'thetia-currency'
let current: Currency = (() => { try { const v = localStorage.getItem(KEY) as Currency | null; return v && currencies.includes(v) ? v : 'ILS' } catch { return 'ILS' } })()
const listeners = new Set<() => void>()
export function setCurrency(c: Currency) {
  current = c
  try { localStorage.setItem(KEY, c) } catch { /* private mode */ }
  listeners.forEach(l => l())
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export function formatPrice(ils: number, c: Currency, lang: 'ar' | 'en') {
  const v = ils * RATES[c]
  if (c === 'ILS') return `₪${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(v) ? 0 : 2 }).format(v)}`
  if (c === 'USD') return `$${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`
  const n = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(v))
  // Arabic amount is isolated so "1,104 ج.م" keeps its order inside left-to-right price ranges.
  return lang === 'ar' ? `\u2068${n} ج.م\u2069` : `E£${n}`
}

/** Price formatting in the shopper's chosen currency. Re-renders when they switch. */
export function useMoney() {
  const currency = useSyncExternalStore(subscribe, () => current, () => 'ILS' as Currency)
  const { lang } = useLang()
  const money = (ils: number) => formatPrice(ils, currency, lang)
  const priceText = (i: Item) => {
    const p = i.sizes.map(s => s.price).sort((a, b) => a - b)
    if (!p.length) return '—'
    return p[0] === p[p.length - 1] ? money(p[0]) : `${money(p[0])} – ${money(p[p.length - 1])}`
  }
  return { currency, money, priceText, setCurrency }
}
