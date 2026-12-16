import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Instagram, Play } from 'lucide-react'
import { useSite, useBrand } from './siteContent'
import { useCatalog } from './catalogStore'
import type { Key } from './i18n'
import { useLang } from './i18n'

/* Our story: four short chapters told in order, then Made in Palestine and the Instagram feed. */
const chapters: { t: Key; p: Key; img: string }[] = [
  { t: 'ch1t', p: 'ch1', img: 'amar' },
  { t: 'ch2t', p: 'ch2', img: 'cloud' },
  { t: 'ch3t', p: 'ch3', img: 'jawa' },
  { t: 'ch4t', p: 'ch4', img: 'shams' },
]

function FounderFilm() {
  const { pick } = useLang()
  const [playing, setPlaying] = useState(false)
  const title = pick('تيما تحكي قصة ذاتية', 'Tima tells the story of THETIA')
  return <section className="t-founder-film" id="founder-film" aria-labelledby="founder-film-title">
    <h2 id="founder-film-title">{title}</h2>
    {playing
      ? <video autoPlay playsInline controls preload="metadata" poster="/story/tima.webp"
          src="/story/tima.mp4" aria-label={title} ref={node => node?.focus()} />
      : <button type="button" className="t-founder-film-play" onClick={() => setPlaying(true)}
          aria-label={pick('شاهد فيديو قصة ذاتية', 'Watch the THETIA story')}>
          <img src="/story/tima.webp" width={960} height={540} alt="" />
          <span aria-hidden="true"><Play size={24} fill="currentColor" /></span>
        </button>}
  </section>
}

export default function Story() {
  const { getItem } = useCatalog()
  const { lang, t, to } = useLang()
  const copy = useSite()[lang]
  return <>
    <section className="t-story-hero">
      <p className="t-eyebrow">{t('story')}</p>
      <h1>{copy.storyHero || t('storyHero')}</h1>
      <p className="t-story-intro">{copy.storyIntro || t('storyIntro')}</p>
    </section>
    <FounderFilm />
    <ol className="t-chapters">{chapters.map((c, k) => <li key={c.t} className="t-chapter">
      <span className="t-chapter-num" aria-hidden="true">{String(k + 1).padStart(2, '0')}</span>
      <div className="t-chapter-text"><h2>{t(c.t)}</h2><p>{t(c.p)}</p></div>
      {getItem(c.img)?.image && <div className="t-chapter-img t-frame"><img src={getItem(c.img)?.image} alt="" loading="lazy" /></div>}
    </li>)}</ol>
    <MadeInPalestine />
    <InstagramStrip />
    <p className="t-center t-section"><Link to={to('/shop')} className="t-btn">{t('toShop')}</Link></p>
  </>
}

/* Right-to-left words set around an arc of the stamp. Each word is ordinary SVG text (so Arabic shaping
   is never broken), measured once rendered, then placed and turned to follow the circle.
   "top" reads along the top edge, "bottom" reads upright along the bottom edge. */
function ArcWords({ text, r, side }: { text: string; r: number; side: 'top' | 'bottom' }) {
  const words = text.split(' ')
  const refs = useRef<(SVGTextElement | null)[]>([])
  const [widths, setWidths] = useState<number[] | null>(null)
  useLayoutEffect(() => {
    const measure = () => setWidths(refs.current.map(el => el?.getComputedTextLength() ?? 0))
    measure()
    void document.fonts?.ready.then(measure)
  }, [text])
  const gap = 5
  const total = widths ? widths.reduce((a, w) => a + w, 0) + gap * (words.length - 1) : 0
  let used = 0
  return <g className="t-stamp-ring is-ar">{words.map((w, i) => {
    const width = widths?.[i] ?? 0
    // first word sits on the right; angle in radians from the top (or bottom) centre, positive = right
    const a = (total / 2 - used - width / 2) / r
    used += width + gap
    const x = 100 + r * Math.sin(a)
    const y = side === 'top' ? 100 - r * Math.cos(a) : 100 + r * Math.cos(a)
    const deg = (side === 'top' ? a : -a) * 180 / Math.PI
    return <text key={i} ref={el => { refs.current[i] = el }} x={x} y={y} textAnchor="middle" dominantBaseline={side === 'top' ? 'alphabetic' : 'hanging'}
      transform={`rotate(${deg} ${x} ${y})`} direction="rtl" opacity={widths ? 1 : 0}>{w}</text>
  })}</g>
}

export function MadeInPalestine() {
  const { t, lang } = useLang()
  const ar = lang === 'ar'
  const topLine = ar ? 'صنع في فلسطين' : 'MADE IN PALESTINE'
  const bottomLine = ar ? 'رام الله ✦ يُعبّأ باليد' : 'RAMALLAH ✦ FILLED BY HAND'
  return <section className="t-made" aria-labelledby="made-title">
    <div className="t-stamp" aria-hidden="true">
      <svg viewBox="0 0 200 200">
        <defs>
          {/* top arc runs left to right over the top; bottom arc runs left to right under the bottom, so both read upright */}
          <path id="stamp-top" d="M26 100 A74 74 0 0 1 174 100" />
          <path id="stamp-bottom" d="M16 100 A84 84 0 0 0 184 100" />
        </defs>
        <circle cx="100" cy="100" r="96" className="t-stamp-line" />
        <circle cx="100" cy="100" r="60" className="t-stamp-line" />
        {ar
          // Arabic: whole words placed around the circle, so letters stay joined in every browser.
          ? <><ArcWords text={topLine} r={76} side="top" /><ArcWords text={bottomLine} r={73} side="bottom" /></>
          : <>
            <text className="t-stamp-ring" direction="ltr"><textPath href="#stamp-top" startOffset="50%" textAnchor="middle">{topLine}</textPath></text>
            <text className="t-stamp-ring" direction="ltr"><textPath href="#stamp-bottom" startOffset="50%" textAnchor="middle">{bottomLine}</textPath></text>
          </>}
        <circle cx="21" cy="100" r="2" /><circle cx="179" cy="100" r="2" />
        <text x="100" y="96" textAnchor="middle" className="t-stamp-brand">THETIA</text>
        <text x="100" y="118" textAnchor="middle" className={`t-stamp-sub${ar ? ' is-ar' : ''}`}>{ar ? 'فلسطين' : 'PALESTINE'}</text>
      </svg>
    </div>
    <div>
      <h2 id="made-title" className="t-h2">{t('madeIn')}</h2>
      <p className="t-lead">{t('madeInText')}</p>
    </div>
  </section>
}

export function InstagramStrip() {
  const brand = useBrand()
  const { items } = useCatalog()
  const { t } = useLang()
  const tiles = items.filter(i => i.kind !== 'package').slice(0, 6)
  return <section className="t-section t-ig" aria-labelledby="ig-title">
    <h2 id="ig-title" className="t-h2">{t('followIg')}</h2>
    <p className="t-lead">{t('followIgText')}</p>
    <a className="t-ig-grid" href={brand.instagram.url} target="_blank" rel="noreferrer" aria-label={`${t('openIg')} ${brand.instagram.handle}`}>
      {tiles.map(i => <span key={i.slug} className="t-ig-tile"><img src={i.image} alt="" loading="lazy" /></span>)}
    </a>
    <p className="t-center"><a className="t-btn t-btn-line" href={brand.instagram.url} target="_blank" rel="noreferrer"><Instagram size={16} /> <bdi dir="ltr">{brand.instagram.handle}</bdi></a></p>
  </section>
}
