import { useSyncExternalStore } from 'react'

export type MovementType = 'opening' | 'add' | 'damage' | 'adjust'
export type StockState = 'undefined' | 'out' | 'low' | 'available'
export interface StockRecord { productId: string; variantId: string; quantity: number | null; threshold: number | null; lastMovementAt: string | null }
export interface StockMovement { id: string; productId: string; variantId: string; productName: string; variantLabel: string; sku: string; type: MovementType; previousQuantity: number | null; change: number; newQuantity: number; reason: string; createdAt: string; localDemo: true }
export interface InventorySnapshot { records: StockRecord[]; movements: StockMovement[]; unreadable: boolean }
export interface MovementInput { id: string; productId: string; variantId: string; productName: string; variantLabel: string; sku: string; type: MovementType; amount: number; reason: string; expectedQuantity: number | null }
export type InventoryError = 'storage' | 'migration' | 'stale' | 'duplicate' | 'invalid' | 'opening-required' | 'already-opened' | 'insufficient' | 'unchanged' | null
const key = 'thetia-admin-inventory-v1'
const empty = (): InventorySnapshot => ({ records: [], movements: [], unreadable: false })
export const isUnitCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
export const stockState = (quantity: number | null, threshold: number | null): StockState => quantity === null ? 'undefined' : quantity === 0 ? 'out' : threshold !== null && quantity <= threshold ? 'low' : 'available'
export const stockFor = (state: InventorySnapshot, productId: string, variantId: string): StockRecord => state.records.find(x => x.productId === productId && x.variantId === variantId) ?? { productId, variantId, quantity: null, threshold: null, lastMovementAt: null }
const validRecord = (x: StockRecord) => x && typeof x.productId === 'string' && typeof x.variantId === 'string' && (x.quantity === null || isUnitCount(x.quantity)) && (x.threshold === null || isUnitCount(x.threshold)) && (x.lastMovementAt === null || typeof x.lastMovementAt === 'string')
const validMovement = (x: StockMovement) => x && typeof x.id === 'string' && typeof x.productId === 'string' && typeof x.variantId === 'string' && typeof x.productName === 'string' && typeof x.variantLabel === 'string' && typeof x.sku === 'string' && ['opening', 'add', 'damage', 'adjust'].includes(x.type) && (x.previousQuantity === null || isUnitCount(x.previousQuantity)) && Number.isSafeInteger(x.change) && isUnitCount(x.newQuantity) && typeof x.reason === 'string' && typeof x.createdAt === 'string' && x.localDemo === true
export function parseInventory(raw: string | null): InventorySnapshot {
  if (raw === null) return empty()
  try {
    const data = JSON.parse(raw)
    if (data?.version === 1 && Array.isArray(data.records) && Array.isArray(data.movements) && data.records.every(validRecord) && data.movements.every(validMovement)) return { records: data.records, movements: data.movements, unreadable: false }
  } catch { /* preserve raw data */ }
  return { ...empty(), unreadable: true }
}
export function calculateMovement(previous: number | null, type: MovementType, amount: number, reason: string): { change: number; next: number } | InventoryError {
  if (!isUnitCount(amount) || !reason.trim() || (type !== 'opening' && type !== 'adjust' && amount === 0)) return 'invalid'
  if (type === 'opening') return previous === null ? { change: amount, next: amount } : 'already-opened'
  if (previous === null) return 'opening-required'
  const next = type === 'add' ? previous + amount : type === 'damage' ? previous - amount : amount
  if (type === 'damage' && next < 0) return 'insufficient'
  if (!isUnitCount(next)) return 'invalid'
  if (type === 'adjust' && next === previous) return 'unchanged'
  return { change: next - previous, next }
}
export function createInventoryService(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  const read = () => { try { return parseInventory(storage.getItem(key)) } catch { return { ...empty(), unreadable: true } } }
  let snapshot = read()
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach(fn => fn())
  const refresh = () => { snapshot = read(); emit() }
  const write = (next: InventorySnapshot): InventoryError => {
    try { storage.setItem(key, JSON.stringify({ version: 1, records: next.records, movements: next.movements })) } catch { return 'storage' }
    snapshot = next; emit(); return null
  }
  const setThreshold = (productId: string, variantId: string, threshold: number | null): InventoryError => {
    if (threshold !== null && !isUnitCount(threshold)) return 'invalid'
    const latest = read(); if (latest.unreadable) return 'migration'
    const prior = stockFor(latest, productId, variantId)
    const record = { ...prior, threshold }
    return write({ ...latest, records: [...latest.records.filter(x => x.productId !== productId || x.variantId !== variantId), record] })
  }
  const recordMovement = (input: MovementInput): InventoryError => {
    const latest = read(); if (latest.unreadable) return 'migration'
    if (latest.movements.some(x => x.id === input.id)) return 'duplicate'
    if (!input.id || !input.productId || !input.variantId) return 'invalid'
    const prior = stockFor(latest, input.productId, input.variantId)
    if (prior.quantity !== input.expectedQuantity) { snapshot = latest; emit(); return 'stale' }
    const result = calculateMovement(prior.quantity, input.type, input.amount, input.reason)
    if (!result || typeof result === 'string') return result
    const createdAt = new Date().toISOString()
    const movement: StockMovement = { id: input.id, productId: input.productId, variantId: input.variantId, productName: input.productName, variantLabel: input.variantLabel, sku: input.sku, type: input.type, previousQuantity: prior.quantity, change: result.change, newQuantity: result.next, reason: input.reason.trim(), createdAt, localDemo: true }
    return write({ records: [...latest.records.filter(x => x.productId !== input.productId || x.variantId !== input.variantId), { ...prior, quantity: result.next, lastMovementAt: createdAt }], movements: [...latest.movements, movement], unreadable: false })
  }
  return { getSnapshot: () => snapshot, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }, refresh, setThreshold, recordMovement }
}
const unavailableStorage: Pick<Storage, 'getItem' | 'setItem'> = { getItem: () => null, setItem: () => { throw Error('storage unavailable') } }
export const inventoryService = createInventoryService(typeof localStorage === 'undefined' ? unavailableStorage : localStorage)
if (typeof window !== 'undefined') window.addEventListener('storage', event => { if (event.key === key) inventoryService.refresh() })
export const useInventory = () => useSyncExternalStore(inventoryService.subscribe, inventoryService.getSnapshot, inventoryService.getSnapshot)
