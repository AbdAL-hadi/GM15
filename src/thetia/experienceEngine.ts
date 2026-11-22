import type { Item } from './catalog'
import type { InventorySnapshot } from './inventoryStore'
import { stockFor } from './inventoryStore'
import type { QuizDefinition, QuizOption, QuizRule } from './experienceStore'

export type QuizAnswers = Record<string, string[]>
export type RuleContribution = { questionId: string; optionId: string; field: QuizRule['field']; value: string; points: number; reason: boolean }
export type QuizMatch = { item: Item; score: number; contributions: RuleContribution[] }
export const activeQuestions = (definition: QuizDefinition) => definition.questions.filter(q => q.enabled && q.options.some(o => o.enabled))
export function sanitizeAnswers(definition: QuizDefinition, raw: QuizAnswers): QuizAnswers {
  const clean: QuizAnswers = {}
  for (const q of activeQuestions(definition)) {
    const allowed = new Set(q.options.filter(o => o.enabled).map(o => o.id))
    const values = Array.isArray(raw[q.id]) ? raw[q.id].filter(x => typeof x === 'string' && allowed.has(x)) : []
    clean[q.id] = [...new Set(values)].slice(0, q.mode === 'single' ? 1 : q.maxSelections)
  }
  return clean
}
function matches(item: Item, rule: QuizRule): number | null {
  if (rule.field === 'family') return item.families.includes(rule.value as Item['families'][number]) ? rule.weight : null
  if (rule.field === 'for') return item.for.includes(rule.value as Item['for'][number]) ? rule.weight : null
  if (rule.field === 'time') return rule.value === 'both' ? item.time.length === 2 ? rule.weight : null : item.time.includes(rule.value as Item['time'][number]) ? rule.weight : null
  if (item.strength === null) return null
  const distance = Math.abs(item.strength - Number(rule.value))
  return rule.weight - distance * (rule.distancePenalty ?? 0)
}
function optionContribution(item: Item, option: QuizOption, questionId: string): RuleContribution[] {
  // Rules within one choice use the first matching rule, preserving the legacy audience fallback.
  // Separate selected choices add their scores, as the existing family question did.
  const match = option.rules.map(rule => ({ rule, points: matches(item, rule) })).find(x => x.points !== null)
  if (match) return [{ questionId, optionId: option.id, field: match.rule.field, value: match.rule.value, points: match.points!, reason: match.points! > 0 && (match.rule.field !== 'strength' || item.strength === Number(match.rule.value)) }]
  return option.noMatch ? [{ questionId, optionId: option.id, field: option.rules[0]?.field ?? 'for', value: '', points: option.noMatch, reason: false }] : []
}
export function scoreItem(item: Item, definition: QuizDefinition, answers: QuizAnswers): QuizMatch {
  const clean = sanitizeAnswers(definition, answers)
  const contributions = activeQuestions(definition).flatMap(q => (clean[q.id] ?? []).flatMap(id => {
    const option = q.options.find(o => o.id === id)
    return option ? optionContribution(item, option, q.id) : []
  }))
  return { item, score: contributions.reduce((sum, x) => sum + x.points, 0), contributions }
}
export function eligiblePerfumes(items: Item[], inventory: InventorySnapshot): Item[] {
  return items.filter(item => item.kind === 'perfume' && item.notes.length > 0 && item.variants?.some(v => v.enabled && Number.isFinite(v.price) && v.price > 0 && stockFor(inventory, item.slug, v.id).quantity !== 0))
}
export function rankQuiz(items: Item[], inventory: InventorySnapshot, definition: QuizDefinition, answers: QuizAnswers): QuizMatch[] {
  return eligiblePerfumes(items, inventory).map(item => scoreItem(item, definition, answers))
    .filter(result => result.score > 0 && result.contributions.some(x => x.reason))
    .sort((a, b) => b.score - a.score || a.item.slug.localeCompare(b.item.slug, 'en'))
    .slice(0, definition.resultLimit)
}
