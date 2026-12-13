import { useEffect, useMemo, useRef, useState } from 'react'
import { useMoney } from './currency'
import { Link } from 'react-router-dom'
import { useCatalog } from './catalogStore'
import { useInventory } from './inventoryStore'
import { useLang } from './i18n'
import { AccordBars } from './ui'
import { activeQuestions, rankQuiz, sanitizeAnswers, type QuizAnswers, type QuizMatch } from './experienceEngine'
import { useExperience, validateExperience, type QuizDefinition, type QuizImage } from './experienceStore'
import { getImage } from './imageStore'

const attemptKey = 'thetia-quiz-attempt-v2'
type Attempt = { version: 2; approvedVersion: number; definition: QuizDefinition; answers: QuizAnswers; step: number }
const newAttempt = (definition: QuizDefinition, approvedVersion: number): Attempt => ({ version: 2, approvedVersion, definition: structuredClone(definition), answers: {}, step: 0 })
const restoreAttempt = (definition: QuizDefinition, approvedVersion: number): { attempt: Attempt; notice: boolean } => {
  try {
    const raw = localStorage.getItem(attemptKey)
    if (!raw) return { attempt: newAttempt(definition, approvedVersion), notice: false }
    const saved = JSON.parse(raw) as Attempt
    if (saved.version === 2 && saved.approvedVersion === approvedVersion && saved.definition?.id === definition.id && JSON.stringify(saved.definition) === JSON.stringify(definition) && !validateExperience(saved.definition).length && saved.answers && typeof saved.answers === 'object' && Number.isInteger(saved.step)) return { attempt: { ...saved, answers: sanitizeAnswers(saved.definition, saved.answers), step: Math.max(0, Math.min(activeQuestions(saved.definition).length, saved.step)) }, notice: false }
    return { attempt: newAttempt(definition, approvedVersion), notice: true }
  } catch { return { attempt: newAttempt(definition, approvedVersion), notice: true } }
}
function OptionImage({ image, language, previewUrl }: { image: QuizImage; language: 'ar' | 'en'; previewUrl?: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => { let active = true; let objectUrl = ''; getImage(image.id).then(blob => { if (active && blob) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl) } }).catch(() => {}); return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) } }, [image.id])
  return previewUrl || url ? <img className="t-quiz-option-image" src={previewUrl || url} alt={language === 'ar' ? image.altAr : image.altEn || image.altAr} /> : null
}
export default function Quiz({ definition: previewDefinition, preview = false, language, onResults, imagePreviews }: { definition?: QuizDefinition; preview?: boolean; language?: 'ar' | 'en'; onResults?: (results: QuizMatch[]) => void; imagePreviews?: Map<string, string> } = {}) {
  const { priceText } = useMoney()
  const experience = useExperience()
  const { perfumes } = useCatalog()
  const inventory = useInventory()
  const { to, lang } = useLang()
  const locale = language ?? lang
  const en = locale === 'en'
  const [initial] = useState(() => preview ? { attempt: newAttempt(previewDefinition ?? experience.draft, experience.approvedVersion), notice: false } : restoreAttempt(experience.approved, experience.approvedVersion))
  const [attempt, setAttempt] = useState(initial.attempt)
  const [notice, setNotice] = useState(initial.notice)
  const heading = useRef<HTMLHeadingElement>(null)
  const questions = useMemo(() => activeQuestions(attempt.definition), [attempt.definition])
  const done = attempt.step >= questions.length
  const current = questions[Math.min(attempt.step, questions.length - 1)]
  const results = useMemo(() => done ? rankQuiz(perfumes, inventory, attempt.definition, attempt.answers) : [], [done, perfumes, inventory, attempt.definition, attempt.answers])
  useEffect(() => { if (preview) return; try { localStorage.setItem(attemptKey, JSON.stringify(attempt)) } catch { /* quiz remains usable without storage */ } }, [attempt, preview])
  useEffect(() => { if (done) onResults?.(results) }, [done, onResults, results])
  useEffect(() => { if (attempt.step > 0 && !done) heading.current?.focus() }, [attempt.step, done])
  const pick = (ar: string, english: string) => en ? english || ar : ar || english
  const choose = (id: string) => {
    if (!current) return
    const old = attempt.answers[current.id] ?? []
    const values = current.mode === 'multiple' ? old.includes(id) ? old.filter(x => x !== id) : [...old, id].slice(-current.maxSelections) : [id]
    setAttempt(x => ({ ...x, answers: { ...x.answers, [current.id]: values }, step: current.mode === 'single' ? x.step + 1 : x.step }))
  }
  const restart = () => { setAttempt(newAttempt(preview ? previewDefinition ?? experience.draft : experience.approved, experience.approvedVersion)); setNotice(false); if (!preview) { try { localStorage.removeItem(attemptKey) } catch { /* keep working */ } } }
  if (experience.unreadable || inventory.unreadable || !current) return <section className="t-section t-quiz"><p>{en ? 'The quiz is unavailable until its local data can be read.' : 'الاختبار غير متاح حتى تُقرأ بياناته المحلية بصورة صحيحة.'}</p><Link to={to('/shop')}>{en ? 'Browse perfumes' : 'تصفّح العطور'}</Link></section>
  if (done) return <section className="t-section t-quiz" aria-live="polite">
    {preview && <p className="t-quiz-preview-label">{en ? 'Draft preview' : 'معاينة المسودة'}</p>}
    <p className="t-eyebrow">{en ? 'Based on your choices' : 'بناءً على اختياراتك'}</p><h1 className="t-h2">{en ? 'Scents closer to your taste' : 'روائح أقرب إلى ذوقك'}</h1>
    {!results.length && <p className="t-empty">{en ? 'No matching perfume has a positive reason right now. Change your answers or browse the shop.' : 'لا يوجد عطر مؤهل بسبب إيجابي من اختياراتك الآن. غيّر إجاباتك أو تصفّح المتجر.'} <Link to={to('/shop')}>{en ? 'Browse perfumes' : 'تصفّح العطور'}</Link></p>}
    <ol className="t-results">{results.map(({ item, contributions }, index) => <li key={item.slug}><span className="t-rank">{index + 1}</span><Link to={to(`/p/${item.slug}`)} className="t-result-img"><img src={item.image} alt="" /></Link><div><Link to={to(`/p/${item.slug}`)} className="t-result-name">{en ? item.latin : item.name} <span dir="ltr">{en ? item.name : item.latin}</span></Link><p className="t-result-why">{en ? 'Because you chose ' : 'لأنك اخترت '}{contributions.filter(c => c.reason).map(c => { const q = questions.find(x => x.id === c.questionId); const o = q?.options.find(x => x.id === c.optionId); return o ? pick(o.titleAr, o.titleEn) : '' }).filter(Boolean).join(en ? ', ' : '، ')}</p><AccordBars slug={item.slug} compact /><p dir="ltr" className="t-result-price">{priceText(item)}</p></div></li>)}</ol>
    <p className="t-muted">{en ? 'Suggestions based on your choices, not a scientific assessment.' : 'اقتراحات حسب اختياراتك، وليست تقييمًا علميًا.'}</p><p className="t-center"><button type="button" className="t-btn t-btn-line" onClick={restart}>{en ? 'Start again' : 'إعادة الاختبار'}</button></p>
  </section>
  return <section className="t-section t-quiz" aria-live="polite">
    {preview && <p className="t-quiz-preview-label">{en ? 'Draft preview' : 'معاينة المسودة'}</p>}
    {notice && <p className="t-quiz-notice" role="status">{en ? 'The quiz changed since your saved attempt. A new attempt was started.' : 'تغيّر الاختبار منذ محاولتك المحفوظة؛ بدأت محاولة جديدة.'}</p>}
    <p className="t-eyebrow">{en ? 'Find your scent' : 'اكتشف ذوقك'}</p><div className="t-quiz-bar" aria-hidden="true"><span style={{ width: `${(attempt.step / questions.length) * 100}%` }} /></div><p className="t-muted t-small">{en ? `Question ${attempt.step + 1} of ${questions.length}` : `السؤال ${attempt.step + 1} من ${questions.length}`}</p><h1 ref={heading} className="t-h2" tabIndex={-1} key={current.id}>{pick(current.titleAr, current.titleEn)}</h1>{(current.hintAr || current.hintEn) && <p className="t-muted">{pick(current.hintAr, current.hintEn)}</p>}
    <div className="t-options">{current.options.filter(o => o.enabled).map(o => <button type="button" key={o.id} aria-pressed={(attempt.answers[current.id] ?? []).includes(o.id)} onClick={() => choose(o.id)}>{o.image && <OptionImage image={o.image} language={locale} previewUrl={imagePreviews?.get(o.image.id)} />}{pick(o.titleAr, o.titleEn)}{(o.descriptionAr || o.descriptionEn) && <small>{pick(o.descriptionAr, o.descriptionEn)}</small>}</button>)}</div>
    <div className="t-quiz-nav">{attempt.step > 0 && <button type="button" className="t-link" onClick={() => setAttempt(x => ({ ...x, step: x.step - 1 }))}>{en ? 'Previous' : 'السابق'}</button>}{current.mode === 'multiple' && <button type="button" className="t-btn" disabled={!(attempt.answers[current.id] ?? []).length} onClick={() => setAttempt(x => ({ ...x, step: x.step + 1 }))}>{en ? 'Next' : 'التالي'}</button>}</div>
  </section>
}
