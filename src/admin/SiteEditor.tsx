import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Monitor, Smartphone, Eye, EyeOff } from 'lucide-react'
import { blocks, defaults, destinations, readSite, siteKey, validSite, type Site } from '../thetia/siteContent'
import { dict, useLang } from '../thetia/i18n'
import './studio.css'

function Preview({ site, url }: { site: Site; url: string }) {
  const { pick } = useLang()
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [mobile, setMobile] = useState(false)
  const [width, setWidth] = useState(0)
  const size = mobile ? 390 : 1366
  const scale = Math.min(1, width / size)
  useEffect(() => {
    const observer = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const send = () => {
      if (validSite(site)) frame.current?.contentWindow?.postMessage({ type: 'site-preview', site }, location.origin)
    }
    const ready = (e: MessageEvent) => {
      if (e.origin === location.origin && e.source === frame.current?.contentWindow && e.data === 'site-ready') send()
    }
    window.addEventListener('message', ready)
    send()
    return () => window.removeEventListener('message', ready)
  }, [site, url])
  return (
    <section className="st-preview">
      <div className="st-bar">
        <strong>{pick('معاينة مباشرة', 'Live preview')}</strong>
        <button aria-label={pick('حاسوب', 'Desktop')} aria-pressed={!mobile} onClick={() => setMobile(false)}>
          <Monitor size={17} />
        </button>
        <button aria-label={pick('هاتف', 'Mobile')} aria-pressed={mobile} onClick={() => setMobile(true)}>
          <Smartphone size={17} />
        </button>
      </div>
      <div className="st-screen" ref={box} dir="ltr" style={{ height: scale * (mobile ? 844 : 820) }}>
        <iframe
          key={url}
          ref={frame}
          title={pick('معاينة المتجر', 'Store preview')}
          src={url + '?site-preview'}
          style={{ width: size, height: mobile ? 844 : 820, transform: 'scale(' + scale + ')' }}
        />
      </div>
    </section>
  )
}

export default function AdminContent() {
  const { pick, lang, t } = useLang()
  const [saved, setSaved] = useState(readSite)
  const [site, setSite] = useState(saved)
  const [locale, setLocale] = useState(lang)
  const [tab, setTab] = useState(0)
  const [message, setMessage] = useState('')
  const dirty = JSON.stringify(saved) !== JSON.stringify(site)
  const valid = validSite(site)
  const change = (patch: Partial<Site>) => {
    setSite({ ...site, ...patch })
    setMessage('')
  }
  const copy = (key: keyof Site['ar'], label: string, hint = '') => (
    <label>
      {label}
      <textarea
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        lang={locale}
        maxLength={500}
        placeholder={hint}
        value={site[locale][key]}
        onChange={(e) => change({ [locale]: { ...site[locale], [key]: e.target.value } })}
      />
    </label>
  )
  const field = (key: 'video' | 'image' | 'phone' | 'email' | 'instagram', label: string) => (
    <label>
      {label}
      <input dir="ltr" value={site[key]} onChange={(e) => change({ [key]: e.target.value })} />
    </label>
  )
  const move = (i: number, j: number) => {
    const order = [...site.order]
    order.splice(j, 0, ...order.splice(i, 1))
    change({ order })
  }
  const save = () => {
    try {
      localStorage.setItem(siteKey, JSON.stringify(site))
      setSaved(site)
      setMessage(pick('تم التطبيق في هذا المتصفح', 'Applied in this browser'))
    } catch {
      setMessage(pick('تعذّر الحفظ المحلي', 'Browser storage unavailable'))
    }
  }
  const download = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(site, null, 2)], { type: 'application/json' }))
    link.download = 'thetia-content.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <div className="studio">
      <div className="st-bar">
        <span>{pick('التعديلات خاصة بهذا المتصفح فقط.', 'Changes are local to this browser.')}</span>
        <button disabled={!dirty} onClick={() => change(saved)}>
          {pick('تراجع', 'Discard')}
        </button>
        <button className="st-dark" disabled={!valid || !dirty} onClick={save}>
          {pick('تطبيق محلي', 'Apply locally')}
        </button>
      </div>
      <div role="status">
        {!valid
          ? pick(
              'تحقق من روابط الوسائط ورقم الهاتف والبريد واسم إنستغرام (@).',
              'Check media paths, phone, email and Instagram handle (@).',
            )
          : message || (dirty && pick('مسودة غير محفوظة', 'Unsaved draft'))}
      </div>
      <div className="st-grid">
        <section className="st-panel">
          <div className="st-tabs">
            {[pick('الواجهة', 'Hero'), pick('الأقسام', 'Sections'), t('story'), t('contact')].map((name, i) => (
              <button key={i} aria-pressed={i === tab} onClick={() => setTab(i)}>
                {name}
              </button>
            ))}
          </div>
          <div className="st-bar">
            <strong>{pick('لغة المحتوى', 'Content language')}</strong>
            {(['ar', 'en'] as const).map((l) => (
              <button key={l} aria-pressed={locale === l} onClick={() => setLocale(l)}>
                {l === 'ar' ? 'العربية' : 'English'}
              </button>
            ))}
          </div>
          {tab === 0 && (
            <>
              {copy('announcement', pick('شريط الإعلان', 'Announcement'))}
              {copy('headline', pick('العنوان', 'Headline'))}
              {copy('button', pick('نص الزر', 'Button text'))}
              <label>
                {pick('وجهة الزر', 'Button destination')}
                <select value={site.target} onChange={(e) => change({ target: e.target.value })}>
                  {destinations.map((d, i) => (
                    <option key={d} value={d}>
                      {[t('shop'), t('choose'), t('refillBar'), t('story'), t('contact')][i]}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                {pick(
                  'استخدم رابط HTTPS أو مسارًا يبدأ بـ / . تظهر الصورة بعد الفيديو أو عند الضغط على النقطة الثانية.',
                  'Use HTTPS or a path starting with /. Select the second dot to preview the image after the video.',
                )}
              </small>
              {field('video', pick('رابط الفيديو', 'Video URL'))}
              {field('image', pick('رابط الصورة', 'Image URL'))}
            </>
          )}
          {tab === 1 &&
            site.order.map((id, i) => {
              const off = site.hidden.includes(id)
              const name = pick(blocks[id][0], blocks[id][1])
              return (
                <div className="st-row" key={id}>
                  <span>{name}</span>
                  <button aria-label={pick('رفع ', 'Move up ') + name} disabled={!i} onClick={() => move(i, i - 1)}>
                    <ArrowUp size={16} />
                  </button>
                  <button
                    aria-label={pick('خفض ', 'Move down ') + name}
                    disabled={i === site.order.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    disabled={!off && site.hidden.length === site.order.length - 1}
                    aria-label={(off ? pick('إظهار ', 'Show ') : pick('إخفاء ', 'Hide ')) + name}
                    onClick={() => change({ hidden: off ? site.hidden.filter((x) => x !== id) : [...site.hidden, id] })}
                  >
                    {off ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              )
            })}
          {tab === 2 && (
            <>
              {copy('storyHero', pick('العنوان', 'Headline'), dict.storyHero[locale === 'ar' ? 0 : 1])}
              {copy('storyIntro', pick('المقدمة', 'Introduction'), dict.storyIntro[locale === 'ar' ? 0 : 1])}
            </>
          )}
          {tab === 3 && (
            <>
              {copy('contactText', pick('نص التواصل', 'Contact text'), dict.contactText[locale === 'ar' ? 0 : 1])}
              {field('email', t('email'))}
              {field('phone', t('phones'))}
              {field('instagram', 'Instagram @')}
            </>
          )}
        </section>
        <Preview
          site={site}
          url={(locale === 'en' ? '/en' : '') + (tab === 2 ? '/story' : tab === 3 ? '/contact' : '/')}
        />
      </div>
      <div className="st-tools">
        <button onClick={() => change(defaults)}>{pick('استعادة الأصل كمسودة', 'Load defaults')}</button>
        <button disabled={!valid} onClick={download}>
          {pick('تصدير JSON', 'Export JSON')}
        </button>
        <label className="st-file">
          {pick('استيراد JSON', 'Import JSON')}
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                if (file.size > 64000) throw Error()
                const data = JSON.parse(await file.text())
                if (!validSite(data)) throw Error()
                change(data)
                setMessage(pick('تم الاستيراد كمسودة', 'Imported as draft'))
              } catch {
                setMessage(pick('ملف إعدادات غير صالح', 'Invalid settings file'))
              }
            }}
          />
        </label>
      </div>
    </div>
  )
}
