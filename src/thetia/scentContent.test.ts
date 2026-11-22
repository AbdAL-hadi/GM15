import { describe, expect, it } from 'vitest'
import { items } from './catalog'
import { addScentNote, findDefinition, localizedText, migrateScentNotes, noteDefinitions, scentNotesToLegacy } from './scentContent'
import { noteKind } from './NoteIcon'

describe('scent content migration and notes', () => {
  it('keeps known pyramid stages and stable note IDs', () => {
    const jawa = items.find(x => x.slug === 'jawa')!
    const notes = migrateScentNotes(jawa)
    expect(migrateScentNotes(jawa)).toEqual(notes)
    expect(notes.filter(n => n.stage === 'top').map(n => n.ar)).toEqual(jawa.pyramid?.top)
    expect(notes.filter(n => n.stage === 'heart').map(n => n.ar)).toEqual(jawa.pyramid?.heart)
    expect(notes.filter(n => n.stage === 'base').map(n => n.ar)).toEqual(jawa.pyramid?.base)
    expect(scentNotesToLegacy(notes).pyramid).toEqual(jawa.pyramid)
  })
  it('keeps general notes unclassified', () => {
    const shams = items.find(x => x.slug === 'shams')!
    const notes = migrateScentNotes(shams)
    expect(notes.every(n => n.stage === 'general')).toBe(true)
    expect(scentNotesToLegacy(notes).pyramid).toBeUndefined()
    expect(scentNotesToLegacy(notes).notes).toEqual(shams.notes)
  })
  it('reuses definitions across whitespace and English case without changing other stages', () => {
    const base = migrateScentNotes(items.find(x => x.slug === 'jawa')!)
    const definitions = noteDefinitions([base])
    const jasmine = findDefinition(definitions, '  ياسمين  ', 'JASMINE')!
    expect(jasmine.id).toBe(base.find(n => n.ar === 'ياسمين')?.id)
    const withHeart = addScentNote(base, jasmine, 'heart')
    expect(withHeart.filter(n => n.id === jasmine.id)).toHaveLength(2)
    expect(addScentNote(withHeart, jasmine, 'heart')).toBe(withHeart)
  })
  it('uses the requested language first and falls back with direction', () => {
    expect(localizedText('en', 'قصة', '').dir).toBe('rtl')
    expect(localizedText('ar', '', 'Story')).toEqual({ text: 'Story', dir: 'ltr' })
    expect(localizedText('en', 'قصة', 'Story').text).toBe('Story')
  })
  it('does not mistake an unrelated name containing جريب for grapefruit', () => {
    expect(noteKind('ورد تجريبي')).toBe('flower')
    expect(noteKind('جريب فروت')).toBe('citrus')
  })
})
