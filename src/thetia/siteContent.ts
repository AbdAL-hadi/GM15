import { createContext, useContext, useEffect, useState } from 'react'
import { brand } from './catalog'

export const blocks = {
  hero: ['الواجهة الرئيسية', 'Hero'],
  categories: ['الفئات', 'Categories'],
  best: ['الأكثر مبيعًا', 'Best sellers'],
  winter: ['مجموعة الشتاء', 'Winter collection'],
  wheel: ['عجلة النوتات', 'Notes wheel'],
  refill: ['بار التعبئة', 'Refill bar'],
  advent: ['هدية التقويم', 'Advent gift'],
  origin: ['صنع في فلسطين', 'Made in Palestine'],
  instagram: ['إنستغرام', 'Instagram'],
  quiz: ['اختبار العطر', 'Scent quiz'],
}
export type Block = keyof typeof blocks
export const destinations = ['/shop', '/choose', '/refill', '/story', '/contact']
const copy = { announcement: '', headline: '', button: '', storyHero: '', storyIntro: '', contactText: '' }
export const defaults = {
  ar: { ...copy },
  en: { ...copy },
  video: '/brand/frontv.mp4',
  image: '/brand/hero-wide.png',
  target: '/shop',
  phone: brand.phone,
  email: brand.emails[0],
  instagram: brand.instagram.handle,
  order: Object.keys(blocks) as Block[],
  hidden: [] as Block[],
}
export type Site = typeof defaults
export const siteKey = 'thetia.storefront.v1'

function validMedia(value: string) {
  try {
    const url = new URL(value, 'https://local.invalid')
    return (
      !/[\s\\]/.test(value) &&
      (value.startsWith('https://') || /^\/(?!\/)/.test(value)) &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

export function validSite(data: Site): boolean {
  const ids = Object.keys(blocks)
  const list = (v: unknown): v is Block[] =>
    Array.isArray(v) && new Set(v).size === v.length && v.every((x) => ids.includes(x))
  return (
    !!data &&
    Object.keys(data).length === Object.keys(defaults).length &&
    Object.keys(defaults).every((k) => {
      const value = data[k as keyof Site]
      return typeof defaults[k as keyof Site] !== 'string' || (typeof value === 'string' && value.length <= 1000)
    }) &&
    list(data.order) &&
    data.order.length === ids.length &&
    list(data.hidden) &&
    data.hidden.length < ids.length &&
    [data.en, data.ar].every(
      (row) =>
        row &&
        Object.keys(row).length === Object.keys(copy).length &&
        Object.keys(copy).every((key) => {
          const v = row[key as keyof typeof copy]
          return typeof v === 'string' && v.length <= 500
        }),
    ) &&
    validMedia(data.image) &&
    validMedia(data.video) &&
    destinations.includes(data.target) &&
    /^\+?[\d ()-]{6,25}$/.test(data.phone) &&
    /^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(data.email) &&
    /^@[\w.]{1,30}$/.test(data.instagram)
  )
}

export function readSite(): Site {
  try {
    const data = JSON.parse(localStorage.getItem(siteKey) || 'null')
    if (validSite(data)) return data
  } catch {
    /* Storage may be unavailable. */
  }
  return defaults
}

export const SiteContext = createContext(defaults)
export const useSite = () => useContext(SiteContext)
export function useBrand() {
  const { email, phone, instagram } = useSite()
  return {
    ...brand,
    phone,
    emails: [...new Set([email, ...brand.emails.slice(1)])],
    instagram:
      instagram === brand.instagram.handle
        ? brand.instagram
        : { handle: instagram, url: 'https://www.instagram.com/' + instagram.slice(1) + '/' },
  }
}

export function useStorefront() {
  const [site, setSite] = useState(readSite)
  useEffect(() => {
    if (window.parent !== window && location.search === '?site-preview') {
      const receive = (e: MessageEvent) => {
        if (
          e.origin === location.origin &&
          e.source === window.parent &&
          e.data?.type === 'site-preview' &&
          validSite(e.data.site)
        )
          setSite(e.data.site)
      }
      window.addEventListener('message', receive)
      window.parent.postMessage('site-ready', location.origin)
      return () => window.removeEventListener('message', receive)
    }
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === siteKey) setSite(readSite())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  return site
}
