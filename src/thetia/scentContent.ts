import type { Item } from './catalog'
import { legacyNoteEnglish } from './i18n'

export type NoteStage = 'top' | 'heart' | 'base' | 'general'
export interface ScentNote { id: string; ar: string; en: string; stage: NoteStage }
export interface NoteDefinition { id: string; ar: string; en: string }
export const stages: NoteStage[] = ['top', 'heart', 'base', 'general']
export const normalizeNoteName = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
const stableId = (name: string) => `legacy-${Array.from(normalizeNoteName(name)).map(c => c.codePointAt(0)!.toString(16)).join('-')}`

export function migrateScentNotes(item: Item): ScentNote[] {
  const result: ScentNote[] = []
  const add = (ar: string, stage: NoteStage) => result.push({ id: stableId(ar), ar, en: legacyNoteEnglish[ar] ?? '', stage })
  if (item.pyramid) {
    item.pyramid.top.forEach(ar => add(ar, 'top'))
    item.pyramid.heart.forEach(ar => add(ar, 'heart'))
    item.pyramid.base.forEach(ar => add(ar, 'base'))
  }
  const classified = new Set(result.map(n => normalizeNoteName(n.ar)))
  item.notes.forEach(ar => { if (!classified.has(normalizeNoteName(ar))) { add(ar, 'general'); classified.add(normalizeNoteName(ar)) } })
  return result
}

export function noteDefinitions(groups: ScentNote[][]): NoteDefinition[] {
  const definitions: NoteDefinition[] = []
  const seenAr = new Set<string>()
  const seenEn = new Set<string>()
  for (const note of groups.flat()) {
    const key = normalizeNoteName(note.ar)
    const en = normalizeNoteName(note.en)
    if (!key || seenAr.has(key) || (en && seenEn.has(en))) continue
    seenAr.add(key)
    if (en) seenEn.add(en)
    definitions.push({ id: note.id, ar: note.ar, en: note.en })
  }
  return definitions.sort((a, b) => a.ar.localeCompare(b.ar, 'ar'))
}

export function findDefinition(definitions: NoteDefinition[], ar: string, en: string): NoteDefinition | undefined {
  const arabic = normalizeNoteName(ar)
  const english = normalizeNoteName(en)
  return definitions.find(n => (arabic && normalizeNoteName(n.ar) === arabic) || (english && normalizeNoteName(n.en) === english))
}

export function addScentNote(notes: ScentNote[], definition: NoteDefinition, stage: NoteStage): ScentNote[] {
  if (notes.some(n => n.id === definition.id && n.stage === stage)) return notes
  return [...notes, { ...definition, stage }]
}

export function scentNotesToLegacy(notes: ScentNote[]) {
  const unique = new Map<string, string>()
  stages.flatMap(stage => notes.filter(n => n.stage === stage)).forEach(n => { if (!unique.has(n.id)) unique.set(n.id, n.ar) })
  const grouped = (stage: NoteStage) => notes.filter(n => n.stage === stage).map(n => n.ar)
  const top = grouped('top'); const heart = grouped('heart'); const base = grouped('base')
  return { notes: [...unique.values()], pyramid: top.length || heart.length || base.length ? { top, heart, base } : undefined }
}

export const localizedText = (lang: 'ar' | 'en', ar: string, en: string) => {
  const preferred = lang === 'ar' ? ar : en
  const alternate = lang === 'ar' ? en : ar
  return preferred.trim() ? { text: preferred, dir: lang === 'ar' ? 'rtl' as const : 'ltr' as const }
    : alternate.trim() ? { text: alternate, dir: lang === 'ar' ? 'ltr' as const : 'rtl' as const }
      : { text: '', dir: lang === 'ar' ? 'rtl' as const : 'ltr' as const }
}

export function validateScentNotes(notes: ScentNote[]): string | null {
  if (notes.some(n => !n.id || !n.ar.trim() || !stages.includes(n.stage))) return 'note-required'
  if (new Set(notes.map(n => `${n.id}:${n.stage}`)).size !== notes.length) return 'note-duplicate'
  return null
}
