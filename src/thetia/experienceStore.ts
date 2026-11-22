import { useSyncExternalStore } from 'react'
import { deleteImages, getImage, putImages } from './imageStore'
import { getLocalProducts } from './catalogStore'

export type QuizField = 'for' | 'family' | 'time' | 'strength'
export type QuizMode = 'single' | 'multiple'
export type QuizRule = { field: QuizField; value: string; weight: number; distancePenalty?: number }
export type QuizImage = { id: string; source: 'local'; altAr: string; altEn: string }
export type QuizOption = { id: string; titleAr: string; titleEn: string; descriptionAr: string; descriptionEn: string; enabled: boolean; image: QuizImage | null; rules: QuizRule[]; noMatch: number }
export type QuizQuestion = { id: string; titleAr: string; titleEn: string; hintAr: string; hintEn: string; mode: QuizMode; maxSelections: number; enabled: boolean; options: QuizOption[] }
export type QuizDefinition = { id: string; questions: QuizQuestion[]; resultLimit: number }
export type ExperienceSnapshot = { version: 1; revision: number; approvedVersion: number; approved: QuizDefinition; draft: QuizDefinition; savedAt: string | null; approvedAt: string | null; unreadable: boolean }
export const experienceKey = 'thetia-admin-experience-v1'
export const ruleValues: Record<QuizField, readonly string[]> = { for: ['women', 'men', 'unisex'], family: ['floral', 'citrus', 'sweet', 'vanilla', 'oud', 'spicy', 'fresh'], time: ['day', 'night', 'both'], strength: ['1', '2', '3'] }
const option = (id: string, titleAr: string, titleEn: string, rules: QuizRule[], noMatch = 0): QuizOption => ({ id, titleAr, titleEn, descriptionAr: '', descriptionEn: '', enabled: true, image: null, rules, noMatch })
const rule = (field: QuizField, value: string, weight: number, distancePenalty?: number): QuizRule => ({ field, value, weight, ...(distancePenalty === undefined ? {} : { distancePenalty }) })
export const seedExperience: QuizDefinition = { id: 'legacy-quiz-v1', resultLimit: 3, questions: [
  { id: 'who', titleAr: 'لمن العطر؟', titleEn: 'Who is the perfume for?', hintAr: '', hintEn: '', mode: 'single', maxSelections: 1, enabled: true, options: [option('women', 'للمرأة', 'For her', [rule('for', 'women', 3), rule('for', 'unisex', 1)], -6), option('men', 'للرجل', 'For him', [rule('for', 'men', 3), rule('for', 'unisex', 1)], -6), option('unisex', 'للجنسين', 'For anyone', [rule('for', 'unisex', 3)], 1), option('any', 'لا فرق', 'It doesn’t matter', [])] },
  { id: 'families', titleAr: 'أي رائحة تشدّك أكثر؟', titleEn: 'Which kind of scent draws you in?', hintAr: 'اختر حتى اثنتين.', hintEn: 'Pick up to two.', mode: 'multiple', maxSelections: 2, enabled: true, options: [option('floral', 'زهرية: ورد وياسمين', 'Floral: rose and jasmine', [rule('family', 'floral', 4)]), option('citrus', 'حمضية ومنعشة', 'Citrus and fresh', [rule('family', 'citrus', 4)]), option('sweet', 'حلوة', 'Sweet', [rule('family', 'sweet', 4)]), option('vanilla', 'فانيليا دافئة', 'Warm vanilla', [rule('family', 'vanilla', 4)]), option('oud', 'عود وأخشاب', 'Oud and woods', [rule('family', 'oud', 4)]), option('spicy', 'توابل', 'Spicy', [rule('family', 'spicy', 4)]), option('fresh', 'نظيفة ومسكية', 'Clean and musky', [rule('family', 'fresh', 4)])] },
  { id: 'time', titleAr: 'متى ستضعه غالبا؟', titleEn: 'When will you wear it most?', hintAr: '', hintEn: '', mode: 'single', maxSelections: 1, enabled: true, options: [option('day', 'في النهار', 'During the day', [rule('time', 'day', 2)]), option('night', 'في المساء', 'In the evening', [rule('time', 'night', 2)]), option('both', 'الاثنين', 'Both', [rule('time', 'both', 2)])] },
  { id: 'strength', titleAr: 'كم تحب أن تكون الرائحة قوية؟', titleEn: 'How strong do you like a scent?', hintAr: '', hintEn: '', mode: 'single', maxSelections: 1, enabled: true, options: [option('1', 'ناعمة وقريبة', 'Soft and close to the skin', [rule('strength', '1', 2, 1.5)]), option('2', 'متوسطة', 'In between', [rule('strength', '2', 2, 1.5)]), option('3', 'قوية وتُلاحظ', 'Strong and noticed', [rule('strength', '3', 2, 1.5)])] },
] }
const clone = <T,>(value: T): T => structuredClone(value)
const fresh = (): ExperienceSnapshot => ({ version: 1, revision: 0, approvedVersion: 0, approved: clone(seedExperience), draft: clone(seedExperience), savedAt: null, approvedAt: null, unreadable: false })
const ids = (values: string[]) => new Set(values).size === values.length
const idPattern = /^[a-z0-9][a-z0-9-]{0,79}$/
const validRule = (r: QuizRule) => r && ruleValues[r.field]?.includes(r.value) && Number.isFinite(r.weight) && r.weight >= -10 && r.weight <= 10 && (r.distancePenalty === undefined || (r.field === 'strength' && Number.isFinite(r.distancePenalty) && r.distancePenalty >= 0 && r.distancePenalty <= 10))
export function validateExperience(def: QuizDefinition, publish = true): string[] {
  const errors: string[] = []
  if (!def || !idPattern.test(def.id) || !Array.isArray(def.questions) || !Number.isInteger(def.resultLimit) || def.resultLimit < 1 || def.resultLimit > 3) return ['definition']
  if (!ids(def.questions.map(q => q.id)) || !def.questions.every(q => idPattern.test(q.id))) errors.push('question-ids')
  if (publish && !def.questions.some(q => q.enabled)) errors.push('no-questions')
  for (const q of def.questions) {
    if (typeof q.titleAr !== 'string' || typeof q.titleEn !== 'string' || typeof q.hintAr !== 'string' || typeof q.hintEn !== 'string' || typeof q.enabled !== 'boolean') { errors.push(`${q.id}:fields`); continue }
    if (!Array.isArray(q.options) || !['single', 'multiple'].includes(q.mode) || !Number.isInteger(q.maxSelections) || (q.mode === 'single' && q.maxSelections !== 1) || (q.mode === 'multiple' && (q.maxSelections < 2 || (publish && q.maxSelections > q.options.filter(o => o.enabled).length)))) { errors.push(`${q.id}:mode`); continue }
    if (!ids(q.options.map(o => o.id)) || !q.options.every(o => idPattern.test(o.id))) errors.push(`${q.id}:option-ids`)
    if (publish && q.enabled && (!q.titleAr.trim() || q.options.filter(o => o.enabled).length < 2)) errors.push(`${q.id}:question`)
    for (const o of q.options) {
      if (typeof o.titleAr !== 'string' || typeof o.titleEn !== 'string' || typeof o.descriptionAr !== 'string' || typeof o.descriptionEn !== 'string' || typeof o.enabled !== 'boolean') { errors.push(`${q.id}/${o.id}:fields`); continue }
      if (publish && q.enabled && o.enabled && !o.titleAr.trim()) errors.push(`${q.id}/${o.id}:title`)
      if (!Number.isFinite(o.noMatch) || o.noMatch < -10 || o.noMatch > 10 || !Array.isArray(o.rules) || o.rules.some(r => !validRule(r)) || !ids(o.rules.map(r => `${r.field}:${r.value}`))) errors.push(`${q.id}/${o.id}:rules`)
      if (o.image && (o.image.source !== 'local' || !idPattern.test(o.image.id) || !o.image.altAr.trim())) errors.push(`${q.id}/${o.id}:image`)
    }
  }
  return errors
}
const parse = (raw: string | null): ExperienceSnapshot | null => {
  if (raw === null) return fresh()
  try { const x = JSON.parse(raw) as ExperienceSnapshot; if (x.version === 1 && Number.isSafeInteger(x.revision) && x.revision >= 0 && (x.approvedVersion === undefined || (Number.isSafeInteger(x.approvedVersion) && x.approvedVersion >= 0)) && Array.isArray(x.approved?.questions) && Array.isArray(x.draft?.questions) && !validateExperience(x.approved).length && !validateExperience(x.draft, false).length && (x.savedAt === null || typeof x.savedAt === 'string') && (x.approvedAt === null || typeof x.approvedAt === 'string')) return { ...x, approvedVersion: x.approvedVersion ?? 0, unreadable: false } } catch { /* preserve raw data */ }
  return null
}
let state: ExperienceSnapshot = (() => { try { if (typeof localStorage === 'undefined') return fresh(); return parse(localStorage.getItem(experienceKey)) ?? { ...fresh(), unreadable: true } } catch { return { ...fresh(), unreadable: true } } })()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(f => f())
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useExperience = () => useSyncExternalStore(subscribe, () => state, () => state)
export const experienceService = {
  getSnapshot: () => state,
  refresh: () => { try { const next = parse(localStorage.getItem(experienceKey)); if (!next) { state = { ...state, unreadable: true }; emit(); return false } state = next; emit(); return true } catch { state = { ...state, unreadable: true }; emit(); return false } },
  saveDraft: async (draft: QuizDefinition, expectedRevision: number, files = new Map<string, File>()) => commit(draft, expectedRevision, 'draft', files),
  approve: async (draft: QuizDefinition, expectedRevision: number, files = new Map<string, File>()) => commit(draft, expectedRevision, 'approve', files),
}
async function commit(def: QuizDefinition, expectedRevision: number, action: 'draft' | 'approve', files: Map<string, File>): Promise<string | null> {
  const errors = validateExperience(def, action === 'approve')
  if (errors.length) return errors.join(', ')
  if (state.unreadable) return 'unreadable'
  let latest: ExperienceSnapshot | null
  try { latest = parse(localStorage.getItem(experienceKey)) } catch { return 'storage' }
  if (!latest || latest.revision !== expectedRevision) { experienceService.refresh(); return 'conflict' }
  const imageIds = new Set(def.questions.flatMap(q => q.options.map(o => o.image?.id).filter((x): x is string => !!x)))
  for (const id of imageIds) if (!files.has(id)) { try { if (!await getImage(id)) return 'image-missing' } catch { return 'image-missing' } }
  const now = new Date().toISOString()
  const next: ExperienceSnapshot = { ...latest, revision: latest.revision + 1, approvedVersion: latest.approvedVersion + (action === 'approve' ? 1 : 0), draft: clone(def), approved: action === 'approve' ? clone(def) : latest.approved, savedAt: now, approvedAt: action === 'approve' ? now : latest.approvedAt, unreadable: false }
  try { await putImages(files); localStorage.setItem(experienceKey, JSON.stringify(next)) } catch { await deleteImages([...files.keys()]).catch(() => {}); return 'storage' }
  state = next; emit()
  const used = new Set([...next.approved.questions, ...next.draft.questions].flatMap(q => q.options.map(o => o.image?.id).filter((x): x is string => !!x)))
  const productImages = new Set(getLocalProducts().flatMap(p => p.gallery.filter(x => x.source === 'local').map(x => x.id)))
  const removed = [...latest.approved.questions, ...latest.draft.questions].flatMap(q => q.options.map(o => o.image?.id).filter((x): x is string => !!x)).filter(id => !used.has(id) && !productImages.has(id))
  await deleteImages([...new Set(removed)]).catch(() => {})
  return null
}
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === experienceKey) experienceService.refresh() })
