import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { items, type Item } from './catalog'
import { migrateSizes } from './variants'
import { activeQuestions, eligiblePerfumes, rankQuiz, sanitizeAnswers, scoreItem } from './experienceEngine'
import { experienceKey, experienceService, seedExperience, validateExperience, type QuizDefinition } from './experienceStore'
import type { InventorySnapshot } from './inventoryStore'

const perfumes: Item[] = items.filter(x => x.kind === 'perfume').map(x => ({ ...x, variants: migrateSizes(x) }))
const stock = (records: InventorySnapshot['records'] = []): InventorySnapshot => ({ records, movements: [], unreadable: false })
const oldScore = (item: Item, answers: { who: string; families: string[]; time: string; strength: number }) => {
  let result = 0
  if (answers.who !== 'any') result += item.for.includes(answers.who as Item['for'][number]) ? 3 : answers.who === 'unisex' || item.for.includes('unisex') ? 1 : -6
  result += answers.families.filter(f => item.families.includes(f as Item['families'][number])).length * 4
  if (answers.time === 'both' ? item.time.length === 2 : item.time.includes(answers.time as Item['time'][number])) result += 2
  result += 2 - Math.abs(item.strength! - answers.strength) * 1.5
  return result
}
describe('managed quiz', () => {
  it('migrates the four existing questions, IDs, order and weights without changing sampled ranking', () => {
    expect(seedExperience.questions.map(x => x.id)).toEqual(['who', 'families', 'time', 'strength'])
    expect(seedExperience.questions[1].options.map(x => x.id)).toEqual(['floral', 'citrus', 'sweet', 'vanilla', 'oud', 'spicy', 'fresh'])
    for (const a of [
      { who: 'women', families: ['floral', 'spicy'], time: 'night', strength: 3 },
      { who: 'unisex', families: ['citrus', 'fresh'], time: 'day', strength: 1 },
      { who: 'any', families: ['vanilla', 'sweet'], time: 'both', strength: 2 },
    ]) {
      const next = perfumes.map(i => scoreItem(i, seedExperience, { who: [a.who], families: a.families, time: [a.time], strength: [String(a.strength)] }))
      expect(next.map(x => x.score)).toEqual(perfumes.map(i => oldScore(i, a)))
      const previousOrder = [...perfumes].sort((x, y) => oldScore(y, a) - oldScore(x, a) || x.slug.localeCompare(y.slug, 'en')).slice(0, 3).map(x => x.slug)
      expect(rankQuiz(perfumes, stock(), seedExperience, { who: [a.who], families: a.families, time: [a.time], strength: [String(a.strength)] }).map(x => x.item.slug)).toEqual(previousOrder)
    }
  })
  it('uses actual matching rules and stable ties; changed answers remove old points', () => {
    const a = scoreItem(perfumes[0], seedExperience, { families: ['vanilla'] })
    expect(a.contributions.some(x => x.field === 'family' && x.value === 'vanilla' && x.reason && x.points === 4)).toBe(true)
    const b = scoreItem(perfumes[0], seedExperience, { families: ['citrus'] })
    expect(b.contributions.some(x => x.value === 'vanilla')).toBe(false)
    const neutral = structuredClone(seedExperience); neutral.questions = [neutral.questions[0]]; neutral.questions[0].options = [neutral.questions[0].options[3], neutral.questions[0].options[0]]
    expect(rankQuiz(perfumes, stock(), neutral, { who: ['any'] })).toEqual([])
    const scores = rankQuiz(perfumes, stock(), seedExperience, { families: ['vanilla'] })
    expect(scores.every(x => x.score > 0 && x.contributions.some(c => c.reason))).toBe(true)
    expect(scores.map(x => x.item.slug)).toEqual([...scores].sort((x, y) => y.score - x.score || x.item.slug.localeCompare(y.item.slug, 'en')).map(x => x.item.slug))
  })
  it('filters unpublished input by catalog source and excludes known out of stock without treating unknown stock as zero', () => {
    const one = perfumes[0]
    const variants = one.variants!
    const zero = stock(variants.map(v => ({ productId: one.slug, variantId: v.id, quantity: 0, threshold: null, lastMovementAt: null })))
    expect(eligiblePerfumes([one], zero)).toEqual([])
    expect(eligiblePerfumes([one], stock())).toHaveLength(1)
    expect(eligiblePerfumes([{ ...one, kind: 'oil' }], stock())).toEqual([])
    expect(eligiblePerfumes([{ ...one, variants: variants.map(v => ({ ...v, enabled: false })) }], stock())).toEqual([])
  })
  it('handles ordering, disabling and answer limits from the active definition', () => {
    const def = structuredClone(seedExperience)
    def.questions[0].enabled = false
    def.questions.reverse()
    def.questions.find(x => x.id === 'families')!.options.find(x => x.id === 'sweet')!.enabled = false
    expect(activeQuestions(def).map(x => x.id)).toEqual(['strength', 'time', 'families'])
    expect(sanitizeAnswers(def, { who: ['women'], families: ['sweet', 'citrus', 'vanilla', 'floral'], time: ['day'] })).toEqual({ strength: [], time: ['day'], families: ['citrus', 'vanilla'] })
  })
  it('rejects invalid approval, duplicate IDs and rules, and allows an incomplete draft', () => {
    const def: QuizDefinition = structuredClone(seedExperience)
    def.questions[0].options[0].rules.push({ ...def.questions[0].options[0].rules[0] })
    expect(validateExperience(def)).toContain('who/women:rules')
    def.questions[0].options[0].rules.pop()
    def.questions.push({ id: 'new-question', titleAr: '', titleEn: '', hintAr: '', hintEn: '', mode: 'single', maxSelections: 1, enabled: true, options: [] })
    expect(validateExperience(def)).toContain('new-question:question')
    expect(validateExperience(def, false)).toEqual([])
    def.questions[0].options[0].rules[0].weight = Infinity
    expect(validateExperience(def)).toContain('who/women:rules')
  })
})

class MemoryStorage {
  rows = new Map<string, string>()
  fail = false
  getItem(key: string) { return this.rows.get(key) ?? null }
  setItem(key: string, value: string) { if (this.fail) throw Error('quota'); this.rows.set(key, value) }
  removeItem(key: string) { this.rows.delete(key) }
}
describe('local draft and approval', () => {
  let storage: MemoryStorage
  beforeEach(() => { storage = new MemoryStorage(); vi.stubGlobal('localStorage', storage); experienceService.refresh() })
  afterEach(() => vi.unstubAllGlobals())
  it('keeps the approved version separate, reloads the draft and detects a stale editor', async () => {
    const edited = structuredClone(seedExperience); edited.questions[0].titleAr = 'سؤال معدل'
    expect(await experienceService.saveDraft(edited, 0)).toBeNull()
    expect(experienceService.getSnapshot().approved.questions[0].titleAr).toBe('لمن العطر؟')
    expect(experienceService.getSnapshot().draft.questions[0].titleAr).toBe('سؤال معدل')
    experienceService.refresh(); expect(experienceService.getSnapshot().draft.questions[0].titleAr).toBe('سؤال معدل')
    expect(await experienceService.approve(edited, 0)).toBe('conflict')
    expect(await experienceService.approve(edited, 1)).toBeNull()
    expect(experienceService.getSnapshot().approvedVersion).toBe(1)
    expect(JSON.parse(storage.getItem(experienceKey)!).approved.questions[0].titleAr).toBe('سؤال معدل')
  })
  it('does not partially approve when storage fails or replace corrupt raw data', async () => {
    storage.fail = true
    expect(await experienceService.approve(seedExperience, 0)).toBe('storage')
    expect(experienceService.getSnapshot().approvedVersion).toBe(0)
    storage.fail = false; storage.setItem(experienceKey, '{bad json')
    expect(experienceService.refresh()).toBe(false)
    expect(await experienceService.saveDraft(seedExperience, 0)).toBe('unreadable')
    expect(storage.getItem(experienceKey)).toBe('{bad json')
  })
})
