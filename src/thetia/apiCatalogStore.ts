import { useEffect, useSyncExternalStore } from 'react'
import { allProducts, catalogSource, fromApi, type ApiProduct } from './catalogApi'
import type { ManagedProduct } from './catalogStore'

export type LoadStatus = 'loading' | 'ready' | 'error'
export interface ApiSnapshot { rows: ManagedProduct[]; status: LoadStatus; error: string | null; stale: boolean }
const initial = (): ApiSnapshot => ({ rows: [], status: 'loading', error: null, stale: false })

function makeStore(admin: boolean) {
  let snapshot = initial()
  let loaded = false
  let pending: Promise<void> | null = null
  const listeners = new Set<() => void>()
  const emit = (next: ApiSnapshot) => { snapshot = next; listeners.forEach(fn => fn()) }
  const refresh = async (): Promise<void> => {
    if (pending) return pending
    emit({ ...snapshot, status: snapshot.rows.length ? 'ready' : 'loading', error: null })
    pending = (async () => {
      try {
        const rows = (await allProducts(admin)).map(row => fromApi(row, admin))
        loaded = true
        emit({ rows, status: 'ready', error: null, stale: false })
      } catch (error) {
        loaded = true
        emit({ ...snapshot, status: 'error', error: error instanceof Error ? error.message : 'connection', stale: snapshot.rows.length > 0 })
      } finally { pending = null }
    })()
    return pending
  }
  const ensure = () => { if (!loaded) void refresh() }
  const upsert = (row: ApiProduct) => {
    const product = fromApi(row, admin)
    emit({ ...snapshot, rows: [...snapshot.rows.filter(x => x.id !== product.id), product], status: 'ready', error: null, stale: false })
  }
  return { getSnapshot: () => snapshot, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }, refresh, ensure, upsert }
}

export const publicCatalogStore = makeStore(false)
export const adminCatalogStore = makeStore(true)
export function useApiPublicCatalog(): ApiSnapshot {
  useEffect(() => { if (catalogSource === 'api') publicCatalogStore.ensure() }, [])
  return useSyncExternalStore(publicCatalogStore.subscribe, publicCatalogStore.getSnapshot, publicCatalogStore.getSnapshot)
}
export function useApiAdminCatalog(): ApiSnapshot {
  useEffect(() => { if (catalogSource === 'api') adminCatalogStore.ensure() }, [])
  return useSyncExternalStore(adminCatalogStore.subscribe, adminCatalogStore.getSnapshot, adminCatalogStore.getSnapshot)
}
