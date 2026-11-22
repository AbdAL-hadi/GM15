import { useState } from 'react'
import type { ManagedProduct } from '../thetia/catalogStore'
import { addScentNote, findDefinition, noteDefinitions, stages, type NoteStage, type ScentNote } from '../thetia/scentContent'

type Props = { form: ManagedProduct; rows: ManagedProduct[]; change: (next: ManagedProduct) => void; en: boolean; serverIssue?: string }
const stageLabels: Record<NoteStage, [string, string]> = { top: ['المقدمة', 'Top notes'], heart: ['القلب', 'Heart notes'], base: ['القاعدة', 'Base notes'], general: ['نوتات عامة غير مصنفة', 'Unclassified notes'] }

export default function AdminScentContent({ form, rows, change, en, serverIssue }: Props) {
  const [language, setLanguage] = useState<'ar' | 'en'>(en ? 'en' : 'ar')
  const [selected, setSelected] = useState<Record<NoteStage, string>>({ top: '', heart: '', base: '', general: '' })
  const [newStage, setNewStage] = useState<NoteStage>('general')
  const [newAr, setNewAr] = useState('')
  const [newEn, setNewEn] = useState('')
  const [error, setError] = useState('')
  const definitions = noteDefinitions([...rows.map(row => row.scentNotes), form.scentNotes])
  const canEditNotes = form.kind === 'perfume' || form.kind === 'oil' || form.kind === 'cream'
  const visibleStages: NoteStage[] = form.kind === 'perfume' || form.scentNotes.some(n => n.stage !== 'general') ? stages : ['general']
  const setNotes = (scentNotes: ScentNote[]) => { change({ ...form, scentNotes }); setError('') }
  const addExisting = (stage: NoteStage) => {
    const definition = definitions.find(n => n.id === selected[stage])
    if (!definition) return
    const next = addScentNote(form.scentNotes, definition, stage)
    if (next === form.scentNotes) { setError(en ? 'This note is already in this stage.' : 'هذه النوتة موجودة بالفعل في هذه المرحلة.'); return }
    setNotes(next)
    setSelected(value => ({ ...value, [stage]: '' }))
  }
  const addNew = () => {
    if (!newAr.trim() || !newEn.trim()) { setError(en ? 'Enter both Arabic and English note names.' : 'أدخل اسم النوتة بالعربية والإنجليزية.'); return }
    const existing = findDefinition(definitions, newAr, newEn)
    const definition = existing ?? { id: crypto.randomUUID(), ar: newAr.trim().replace(/\s+/g, ' '), en: newEn.trim().replace(/\s+/g, ' ') }
    const next = addScentNote(form.scentNotes, definition, newStage)
    if (next === form.scentNotes) { setError(en ? 'This note is already in this stage.' : 'هذه النوتة موجودة بالفعل في هذه المرحلة.'); return }
    setNotes(next); setNewAr(''); setNewEn('')
  }
  const stageRows = (stage: NoteStage) => form.scentNotes.filter(n => n.stage === stage)
  const reorder = (stage: NoteStage, index: number, direction: number) => {
    const group = [...stageRows(stage)]
    const target = index + direction
    if (target < 0 || target >= group.length) return
    ;[group[index], group[target]] = [group[target], group[index]]
    setNotes([...form.scentNotes.filter(n => n.stage !== stage), ...group])
  }
  const moveStage = (note: ScentNote, destination: NoteStage) => {
    if (form.scentNotes.some(n => n.id === note.id && n.stage === destination)) { setError(en ? 'This note is already in that stage.' : 'هذه النوتة موجودة بالفعل في تلك المرحلة.'); return }
    setNotes(form.scentNotes.map(n => n === note ? { ...n, stage: destination } : n))
  }
  const content = language === 'ar'
    ? { description: 'description' as const, tagline: 'taglineAr' as const, story: 'storyAr' as const }
    : { description: 'descriptionEn' as const, tagline: 'taglineEn' as const, story: 'storyEn' as const }
  const missingAr = [form.description, form.taglineAr, form.storyAr].filter(x => !x.trim()).length
  const missingEn = [form.descriptionEn, form.taglineEn, form.storyEn].filter(x => !x.trim()).length
  return <>
    <section className="admin-editor-section" aria-labelledby="admin-copy-heading">
      <div className="admin-section-heading"><div><h3 id="admin-copy-heading">{en ? 'Product copy and story' : 'نصوص المنتج وقصته'}</h3><p>{en ? 'Plain text only. Tagline and story are optional.' : 'نص عادي فقط. العبارة القصيرة والقصة اختياريتان.'}</p></div></div>
      <div className="admin-language-tabs" role="tablist" aria-label={en ? 'Content language' : 'لغة المحتوى'}>
        <button type="button" role="tab" aria-selected={language === 'ar'} onClick={() => setLanguage('ar')}>العربية <small>{missingAr ? `${missingAr} ${en ? 'empty' : 'فارغ'}` : '✓'}</small></button>
        <button type="button" role="tab" aria-selected={language === 'en'} onClick={() => setLanguage('en')}>English <small>{missingEn ? `${missingEn} ${en ? 'empty' : 'فارغ'}` : '✓'}</small></button>
      </div>
      <div className="admin-content-fields" role="tabpanel" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <label>{language === 'ar' ? 'وصف المنتج' : 'Product description'}<textarea rows={4} aria-invalid={serverIssue === 'required' || !!serverIssue?.includes(content.description === 'description' ? 'descriptionAr' : 'descriptionEn')} value={form[content.description]} onChange={e => change({ ...form, [content.description]: e.target.value })} /><small>{!form[content.description].trim() ? (en ? 'Missing in this language; the storefront can use the other language.' : 'غير متوفر بهذه اللغة؛ يمكن للمتجر عرض اللغة الأخرى.') : ''}</small></label>
        <label>{language === 'ar' ? 'العبارة القصيرة (اختيارية)' : 'Tagline (optional)'}<textarea rows={2} value={form[content.tagline]} onChange={e => change({ ...form, [content.tagline]: e.target.value })} /><small>{!form[content.tagline].trim() ? (en ? 'No tagline in this language.' : 'لا توجد عبارة قصيرة بهذه اللغة.') : ''}</small></label>
        <label>{language === 'ar' ? 'قصة العطر (اختيارية)' : 'Scent story (optional)'}<textarea rows={5} value={form[content.story]} onChange={e => change({ ...form, [content.story]: e.target.value })} /><small>{!form[content.story].trim() ? (en ? 'No story in this language.' : 'لا توجد قصة بهذه اللغة.') : ''}</small></label>
      </div>
      <p className="admin-form-note">{en ? 'No automatic translation. Missing optional copy does not change publication status.' : 'لا توجد ترجمة تلقائية. نقص النصوص الاختيارية لا يغيّر حالة النشر.'}</p>
    </section>
    {canEditNotes && <section className="admin-editor-section" aria-labelledby="admin-notes-heading"><div className="admin-section-heading"><div><h3 id="admin-notes-heading">{en ? 'Scent notes' : 'النوتات العطرية'}</h3><p>{en ? 'A note can appear in more than one stage only when you place it there. General notes remain unclassified.' : 'تظهر النوتة في أكثر من مرحلة فقط إذا أضفتها هناك. تبقى النوتات العامة غير مصنفة.'}</p></div></div>
      {(error || serverIssue?.includes('scentNote')) && <p className="admin-error" role="alert">{error || serverIssue}</p>}
      <div className="admin-note-stages">{visibleStages.map(stage => <section className="admin-note-stage" key={stage} aria-label={stageLabels[stage][en ? 1 : 0]}><h4>{stageLabels[stage][en ? 1 : 0]}</h4><ol>{stageRows(stage).map((note, index) => <li key={`${note.id}-${stage}`}><span><b dir="rtl">{note.ar}</b><small dir="ltr">{note.en || (en ? 'English name missing' : 'الاسم الإنجليزي غير متوفر')}</small></span><div className="admin-note-actions">{form.kind === 'perfume' && <select aria-label={`${en ? 'Stage for' : 'مرحلة'} ${note.ar}`} value={stage} onChange={e => moveStage(note, e.target.value as NoteStage)}><option value="general">{stageLabels.general[en ? 1 : 0]}</option><option value="top">{stageLabels.top[en ? 1 : 0]}</option><option value="heart">{stageLabels.heart[en ? 1 : 0]}</option><option value="base">{stageLabels.base[en ? 1 : 0]}</option></select>}<button type="button" aria-label={`${en ? 'Move up' : 'رفع'} ${note.ar}`} disabled={index === 0} onClick={() => reorder(stage, index, -1)}>↑</button><button type="button" aria-label={`${en ? 'Move down' : 'خفض'} ${note.ar}`} disabled={index === stageRows(stage).length - 1} onClick={() => reorder(stage, index, 1)}>↓</button><button type="button" aria-label={`${en ? 'Remove' : 'إزالة'} ${note.ar}`} onClick={() => setNotes(form.scentNotes.filter(n => n !== note))}>×</button></div></li>)}</ol>
        {stageRows(stage).length === 0 && <p className="admin-form-note">{en ? 'No notes in this stage.' : 'لا توجد نوتات في هذه المرحلة.'}</p>}
        <div className="admin-note-add"><select aria-label={`${en ? 'Existing note for' : 'نوتة موجودة لمرحلة'} ${stageLabels[stage][en ? 1 : 0]}`} value={selected[stage]} onChange={e => setSelected(value => ({ ...value, [stage]: e.target.value }))}><option value="">{en ? 'Choose an existing note' : 'اختر نوتة موجودة'}</option>{definitions.map(n => <option key={n.id} value={n.id}>{n.ar}{n.en ? ` / ${n.en}` : ''}</option>)}</select><button type="button" disabled={!selected[stage]} onClick={() => addExisting(stage)}>{en ? 'Add note' : 'إضافة النوتة'}</button></div>
      </section>)}</div>
      <div className="admin-new-note"><h4>{en ? 'New note definition' : 'تعريف نوتة جديدة'}</h4><p>{en ? 'Names are saved for this product. Existing matching definitions are reused; editing a shared name is not enabled here.' : 'تُحفظ الأسماء لهذا المنتج. يُعاد استخدام التعريف المطابق؛ تعديل اسم نوتة مشتركة غير متاح هنا.'}</p><div><label>{en ? 'Arabic name' : 'الاسم بالعربية'}<input dir="rtl" value={newAr} onChange={e => setNewAr(e.target.value)} /></label><label>{en ? 'English name' : 'الاسم بالإنجليزية'}<input dir="ltr" value={newEn} onChange={e => setNewEn(e.target.value)} /></label><label>{en ? 'Stage' : 'المرحلة'}<select value={newStage} onChange={e => setNewStage(e.target.value as NoteStage)}>{visibleStages.map(stage => <option key={stage} value={stage}>{stageLabels[stage][en ? 1 : 0]}</option>)}</select></label><button type="button" onClick={addNew}>{en ? 'Create and add' : 'إنشاء وإضافة'}</button></div></div>
      <p className="admin-form-note">{en ? 'Scent notes describe fragrance; they are not a manufacturing ingredient list or allergy claim.' : 'النوتات وصف للرائحة، وليست قائمة مكونات تصنيع أو إثباتًا للحساسية.'}</p>
    </section>}
  </>
}
