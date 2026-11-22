import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useCatalog } from './catalogStore'
import { reconcileBag } from './bagRules'
import { canAddStandardLine } from './bagRules'
import { inventoryService, stockFor } from './inventoryStore'

/** A bag line. `title` and `detail` describe a custom blend or a refill. */
export interface Line { slug: string; size: string; price: number; qty: number; title?: string; detail?: string; productId?: string; variantId?: string; priceChanged?: boolean; unavailable?: boolean }
interface Bag { lines: Line[]; add: (l: Omit<Line, 'qty'>, qty?: number) => void; remove: (i: number) => void; updateQty: (i: number, qty: number) => void; open: boolean; setOpen: (v: boolean) => void }
const BagContext = createContext<Bag | null>(null)
export const useBag = () => useContext(BagContext)!

export function BagProvider({ children }: { children: ReactNode }) {
  const { items, status } = useCatalog()
  const [lines, setLines] = useState<Line[]>(() => { try { const value: unknown = JSON.parse(localStorage.getItem('thetia-bag') || '[]'); return Array.isArray(value) ? value.filter((x): x is Line => !!x && typeof x.slug === 'string' && typeof x.size === 'string' && typeof x.price === 'number' && Number.isFinite(x.price) && typeof x.qty === 'number' && x.qty > 0) : [] } catch { return [] } })
  const [open, setOpen] = useState(false)
  useEffect(() => { if (status === 'ready') setLines(previous => { const next = reconcileBag(previous, items); return JSON.stringify(next) === JSON.stringify(previous) ? previous : next }) }, [items, status])
  useEffect(() => { try { localStorage.setItem('thetia-bag', JSON.stringify(lines)) } catch { /* private mode */ } }, [lines])
  const add: Bag['add'] = (l, qty = 1) => setLines(ls => {
    if (!l.title && !l.detail && l.variantId && !canAddStandardLine(ls, inventoryService.getSnapshot(), l.productId ?? l.slug, l.variantId, qty)) return ls
    const i = ls.findIndex(x => x.slug === l.slug && x.variantId === l.variantId && x.size === l.size && x.title === l.title && x.detail === l.detail)
    if (i < 0) return [...ls, { ...l, qty, unavailable: false, priceChanged: false }]
    return ls.map((x, j) => j === i ? { ...x, ...l, qty: x.qty + qty, unavailable: false, priceChanged: false } : x)
  })
  const remove = (i: number) => setLines(ls => ls.filter((_, j) => j !== i))
  const updateQty = (i: number, qty: number) => setLines(ls => {
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 99 || !ls[i]) return ls
    const line = ls[i]
    if (!line.title && !line.detail && line.variantId && qty > line.qty) {
      const stock = stockFor(inventoryService.getSnapshot(), line.productId ?? line.slug, line.variantId).quantity
      const other = ls.filter((_, j) => j !== i).filter(x => !x.title && !x.detail && (x.productId ?? x.slug) === (line.productId ?? line.slug) && x.variantId === line.variantId).reduce((sum, x) => sum + x.qty, 0)
      if (stock !== null && other + qty > stock) return ls
    }
    return ls.map((x, j) => j === i ? { ...x, qty } : x)
  })
  return <BagContext.Provider value={{ lines, add, remove, updateQty, open, setOpen }}>{children}</BagContext.Provider>
}

/* Wishlist: product slugs kept in this browser. */
interface Wish { slugs: string[]; has: (s: string) => boolean; toggle: (s: string) => void }
const WishContext = createContext<Wish | null>(null)
export const useWish = () => useContext(WishContext)!

export function WishProvider({ children }: { children: ReactNode }) {
  const [slugs, setSlugs] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('thetia-wish') || '[]') } catch { return [] } })
  useEffect(() => { try { localStorage.setItem('thetia-wish', JSON.stringify(slugs)) } catch { /* private mode */ } }, [slugs])
  const toggle = (s: string) => setSlugs(l => l.includes(s) ? l.filter(x => x !== s) : [...l, s])
  return <WishContext.Provider value={{ slugs, has: s => slugs.includes(s), toggle }}>{children}</WishContext.Provider>
}
