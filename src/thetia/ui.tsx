import { useState, type CSSProperties } from 'react'
import { useMoney } from './currency'
import { Link } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { accordInfo, accords, english, story, familyEn, familyLabel, forEn, forLabel, kindEn, kinds, newArrivals } from './catalog'
import type { Accord, Family, For, Item, Kind } from './catalog'
import { useLang } from './i18n'
import { useWish } from './bag'
import { NoteIcon, noteKind, noteTint } from './NoteIcon'
import { notePhotos } from './notePhotos'
import { localizedText } from './scentContent'

/** Text for an item in the current language. */
export function useText() {
  const { lang, note } = useLang()
  const ar = lang === 'ar'
  return {
    name: (i: Item) => localizedText(lang, i.name, i.nameEn ?? english[i.slug]?.name ?? i.latin).text,
    desc: (i: Item) => localizedText(lang, i.description, i.descriptionEn ?? english[i.slug]?.description ?? '').text,
    descDir: (i: Item) => localizedText(lang, i.description, i.descriptionEn ?? english[i.slug]?.description ?? '').dir,
    tagline: (i: Item) => localizedText(lang, i.taglineAr ?? '', i.tagline ?? '').text,
    taglineDir: (i: Item) => localizedText(lang, i.taglineAr ?? '', i.tagline ?? '').dir,
    story: (i: Item) => localizedText(lang, i.storyAr ?? story[i.slug]?.ar ?? '', i.storyEn ?? story[i.slug]?.en ?? '').text,
    storyDir: (i: Item) => localizedText(lang, i.storyAr ?? story[i.slug]?.ar ?? '', i.storyEn ?? story[i.slug]?.en ?? '').dir,
    kind: (k: Kind) => ar ? kinds.find(x => x.id === k)!.label : kindEn[k],
    family: (f: Family) => ar ? familyLabel[f] : familyEn[f],
    who: (f: For) => ar ? forLabel[f] : forEn[f],
    note,
  }
}

/* Main accords: coloured bars, widest first, like perfume reference sites. */
export function AccordBars({ slug, list: given, title, compact = false }: { slug?: string; list?: [Accord, number][]; title?: string; compact?: boolean }) {
  const { lang, t } = useLang()
  const list = given ?? (slug ? accords[slug] : undefined)
  if (!list) return null
  return <div className={`t-accords${compact ? ' is-compact' : ''}`}>
    <h3>{title ?? t('mainAccords')}</h3>
    <ul>{list.map(([a, w], k) => {
      const info = accordInfo[a]
      return <li key={a} style={{ '--w': `${w}%`, '--c': info.color, '--ink': info.ink, '--i': k } as CSSProperties}><span>{lang === 'ar' ? info.ar : info.en}</span></li>
    })}</ul>
  </div>
}


export function NoteTile({ name, englishName, size = 'md' }: { name: string; englishName?: string; size?: 'sm' | 'md' }) {
  const { note, lang } = useLang()
  const kind = noteKind(name)
  const photo = notePhotos[name]
  const [failed, setFailed] = useState(false)
  const showPhoto = !!photo && !failed
  return <figure className={`t-note-tile is-${size}`}>
    <span className="t-note-pic" style={{ background: showPhoto ? '#fff' : noteTint[kind] }}>
      {showPhoto ? <img src={photo.src} alt="" loading="lazy" onError={() => setFailed(true)} /> : <NoteIcon kind={kind} size={size === 'sm' ? 26 : 38} />}
    </span>
    <figcaption dir={lang === 'en' && !englishName && note(name) === name ? 'rtl' : undefined}>{lang === 'en' && englishName?.trim() ? englishName : note(name)}</figcaption>
  </figure>
}

export function HeartButton({ slug, label }: { slug: string; label: string }) {
  const { has, toggle } = useWish()
  const { t } = useLang()
  const on = has(slug)
  return <button type="button" className={`t-heart${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={`${on ? t('removeWish') : t('addWish')}: ${label}`}
    onClick={e => { e.preventDefault(); e.stopPropagation(); toggle(slug) }}>
    <Heart size={18} strokeWidth={1.6} fill={on ? 'currentColor' : 'none'} />
  </button>
}

export function ProductCard({ item }: { item: Item }) {
  const { money, priceText } = useMoney()
  const { to, t } = useLang()
  const tx = useText()
  const isNew = newArrivals.includes(item.slug)
  const options = item.variants?.filter(v => v.enabled) ?? []
  const discounted = options.length === 1 && options[0].compareAt ? options[0] : null
  const sale = discounted ? Math.round((1 - discounted.price / discounted.compareAt!) * 100) : 0
  return <div className="t-card">
    <Link to={to(`/p/${item.slug}`)} className="t-card-link">
      <span className="t-card-img t-frame">
        {sale > 0 && <span className="t-badge" dir="ltr">-{sale}%</span>}
        {isNew && <span className="t-badge t-badge-new">{t('newIn')}</span>}
        <img src={item.image} alt="" loading="lazy" />
      </span>
      <span className="t-card-name">{tx.name(item)}</span>
      <span className="t-card-latin" dir="ltr">{item.latin}</span>
      <span className="t-card-price" dir="ltr">{discounted && <s>{money(discounted.compareAt!)}</s>} {priceText(item)}</span>
    </Link>
    <HeartButton slug={item.slug} label={tx.name(item)} />
  </div>
}
