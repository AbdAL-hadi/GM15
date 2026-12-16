import { Component, lazy, Suspense, useRef, useState } from 'react'
import { useMoney } from './currency'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Minus, Plus, RotateCw, SprayCan, Box, PackageOpen, Droplet, Hand, Image as ImageIcon, Video, Play, Pause } from 'lucide-react'
import { useCatalog } from './catalogStore'
import type { Item } from './catalog'
import { useBag } from './bag'
import { useLang } from './i18n'
import type { Key } from './i18n'
import { AccordBars, HeartButton, NoteTile, ProductCard, useText } from './ui'
import { notePhotos } from './notePhotos'
import { noteKind, noteTint } from './NoteIcon'
import { enabledVariants, migrateSizes } from './variants'
import { useInventory, stockFor } from './inventoryStore'
import { canAddStandardLine } from './bagRules'
import { localizedText, migrateScentNotes, type ScentNote } from './scentContent'
import { scentSequences } from './scentSequenceConfig'

const ScentPhoto = lazy(() => import('./ScentPhoto'))

const Bottle3D = lazy(() => import('./Bottle3D'))

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export default function Product() {
  const { getItem, status, retry } = useCatalog()
  const { slug = '' } = useParams()
  const { t, to, lang } = useLang()
  const item = getItem(slug)
  if (!item && status === 'loading') return <section className="t-section t-center" role="status"><p>{t('loading')}</p></section>
  if (!item && status === 'error') return <section className="t-section t-center" role="alert"><p>{lang === 'en' ? 'Could not load this product.' : 'تعذّر تحميل المنتج.'}</p><button className="t-btn" onClick={() => void retry()}>{lang === 'en' ? 'Retry' : 'إعادة المحاولة'}</button></section>
  if (!item) return <section className="t-section t-center"><h1 className="t-h2">{t('notFound')}</h1><Link to={to('/shop')} className="t-btn">{t('toShop')}</Link></section>
  return <ProductView key={item.slug} item={item} />
}

function ProductView({ item }: { item: Item }) {
  const { money } = useMoney()
  const { items } = useCatalog()
  const { add, setOpen, lines } = useBag()
  const inventory = useInventory()
  const { t, to, lang, pick } = useLang()
  const tx = useText()
  const variants = enabledVariants(item.variants ?? migrateSizes(item))
  const [variantId, setVariantId] = useState(() => variants.find(v => v.default)?.id ?? variants[0]?.id ?? '')
  const variant = variants.find(v => v.id === variantId) ?? variants.find(v => v.default) ?? variants[0]
  const [photoIndex, setPhotoIndex] = useState(0)
  const photos = item.gallery?.filter(p => p.url) ?? []
  const activePhoto = photos[photoIndex] ?? photos[0]
  const [qty, setQty] = useState(1)
  const [view, setView] = useState<'photo' | '3d' | 'video'>('photo')
  const productVideo = useRef<HTMLVideoElement>(null)
  const [videoPlayback, setVideoPlayback] = useState<'paused' | 'playing' | 'ended'>('paused')
  const [videoFailed, setVideoFailed] = useState(false)
  const [open, setOpenCap] = useState(false)
  const [spray, setSpray] = useState(0)
  const [spin, setSpin] = useState(false)
  // The brand's scent transition plays on the product photo for the perfumes that have one (being tested on two).
  const seqConfig = item.kind === 'perfume' ? scentSequences[item.slug] : undefined
  const [seqRun, setSeqRun] = useState(0)
  const [refill, setRefill] = useState(false)
  // Creams always get the 3D tube so shoppers can open it and squeeze some out, even without listed notes.
  const has3d = (item.notes.length > 0 || item.kind === 'cream') && item.shape !== null && item.liquid !== null && item.kind !== 'package' && item.kind !== 'hoodie'
  const hasVideo = item.slug === 'shams'
  const isPerfume = item.kind === 'perfume'
  const related = items.filter(i => i.slug !== item.slug && i.kind === item.kind && i.families.some(f => item.families.includes(f))).slice(0, 4)
  const name = tx.name(item)
  const playbackLabel = t(videoPlayback === 'playing' ? 'heroVideoPause' : videoPlayback === 'ended' ? 'heroVideoReplay' : 'heroVideoPlay')
  const showMedia = (next: typeof view) => {
    const player = productVideo.current
    if (next === 'video') {
      if (!videoFailed && player && (player.paused || player.ended)) {
        // Calling play on an ended video restarts it, while a paused video resumes.
        void player.play().catch(() => { /* Keep manual playback available. */ })
      }
    } else {
      player?.pause()
    }
    setView(next)
  }
  const to3d = () => showMedia('3d')
  const viewPerfume = () => {
    if (view !== 'photo') { setSpin(false); showMedia('photo'); return }
    if (hasVideo) {
      const player = productVideo.current
      if (player) { player.muted = false; player.currentTime = 0 }
      showMedia('video')
    } else { setOpenCap(false); setSpin(true); to3d() }
  }
  const price = variant ? (refill ? Math.round(variant.price * .7) : variant.price) : 0
  const knownStock = variant && !refill ? stockFor(inventory, item.slug, variant.id).quantity : null
  const canAdd = !!variant && (refill || canAddStandardLine(lines, inventory, item.slug, variant.id, qty))
  const scentNotes = item.scentNotes ?? migrateScentNotes(item)
  const tierDefs: [Key, ScentNote[]][] = [['top', scentNotes.filter(n => n.stage === 'top')], ['middle', scentNotes.filter(n => n.stage === 'heart')], ['base', scentNotes.filter(n => n.stage === 'base')], ['notes', scentNotes.filter(n => n.stage === 'general')]]
  const tiers = tierDefs.filter(([, list]) => list.length > 0)
  const hasStages = tiers.some(([stage]) => stage !== 'notes')
  const burstNotes = scentNotes.filter((n, index) => scentNotes.findIndex(x => x.id === n.id) === index)
  const photoSrc = activePhoto?.url || item.image
  const photoAlt = (item.nameEn && document.documentElement.lang === 'en' ? activePhoto?.altEn : activePhoto?.altAr) || name
  const plainPhoto = <img src={photoSrc} alt={photoAlt} className="t-pdp-photo" />
  // On the main photo of a perfume with a scent transition, the real bottle opens and its notes rise out of it.
  const photo = seqConfig && photoIndex === 0 && photoSrc === item.image
    ? <Suspense fallback={plainPhoto}><ScentPhoto item={item} config={seqConfig} alt={photoAlt} run={seqRun} /></Suspense>
    : plainPhoto

  return <>
    <nav className="t-crumbs" aria-label={t('crumbs')}><Link to={to('/')}>{t('home')}</Link> / <Link to={to('/shop')}>{t('shop')}</Link> / <span>{name}</span></nav>
    <section className="t-pdp">
      <div className="t-pdp-media">
        <div className="t-pdp-stage t-frame">
          {(view === 'photo' || view === 'video' && videoFailed) && photo}
          {hasVideo && <video
            ref={productVideo}
            className="t-pdp-video"
            src="/products/shams-video.mp4"
            poster={photoSrc}
            preload="none"
            playsInline
            hidden={view !== 'video' || videoFailed}
            aria-label={t('productVideoLabel', { name })}
            onPlaying={event => { if (!event.currentTarget.paused) setVideoPlayback('playing') }}
            onPause={event => { if (!event.currentTarget.ended) setVideoPlayback('paused') }}
            onEnded={() => { setVideoPlayback('ended'); setView('photo') }}
            onError={() => setVideoFailed(true)}
          />}
          {view === 'video' && !videoFailed && <button
            className="t-pdp-playback"
            type="button"
            aria-label={playbackLabel}
            title={playbackLabel}
            onClick={() => {
              if (videoPlayback !== 'playing') showMedia('video')
              else productVideo.current?.pause()
            }}
          >
            {videoPlayback === 'playing' ? <Pause size={17} aria-hidden="true" /> : videoPlayback === 'ended' ? <RotateCw size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
          </button>}
          {view === '3d' && has3d && <Boundary fallback={photo}>
            <Suspense fallback={<p className="t-muted t-pdp-loading">{t('loading')}</p>}>
              <Bottle3D kind={item.kind} shape={item.shape!} liquid={item.liquid!} open={open} actionKey={spray} spin={spin} notes={burstNotes.map(n => ({ label: localizedText(lang, n.ar, n.en).text, src: notePhotos[n.ar]?.src, tint: noteTint[noteKind(n.ar)] }))} />
            </Suspense>
          </Boundary>}
          {view === '3d' && <p className="t-pdp-hint">{t('dragHint')}</p>}
        </div>
        {seqConfig ? <div className="t-pdp-tools">
          <button type="button" className="t-pdp-play-scent" onClick={() => { setPhotoIndex(0); showMedia('photo'); setSeqRun(n => n + 1) }}><Play size={16} aria-hidden="true" />{t('playScent')}</button>
        </div> : isPerfume && (has3d || hasVideo) ? <div className="t-pdp-tools">
          {/* One button per perfume: its own film when it has one (with sound), otherwise the turning 3D bottle. */}
          <button type="button" className="t-pdp-play-scent" aria-pressed={view !== 'photo'} onClick={viewPerfume}>
            {view !== 'photo' ? <><ImageIcon size={16} aria-hidden="true" />{t('photo')}</> : <><Play size={16} aria-hidden="true" />{t('viewPerfume')}</>}
          </button>
        </div> : (has3d || hasVideo) && <div className="t-pdp-tools" role="group" aria-label={t('viewTools')}>
          <button type="button" aria-pressed={view === 'photo'} onClick={() => showMedia('photo')}><ImageIcon size={16} aria-hidden="true" />{t('photo')}</button>
          {hasVideo && <button type="button" aria-pressed={view === 'video'} onClick={() => showMedia('video')}><Video size={16} aria-hidden="true" />{t('heroMediaVideo')}</button>}
          {has3d && <>
            <button aria-pressed={view === '3d'} onClick={to3d}><Box size={16} />{t('view360')}</button>
            <button aria-pressed={open} onClick={() => { to3d(); setOpenCap(o => !o) }}><PackageOpen size={16} />{open ? t(isPerfume ? 'closeLid' : 'closeCap') : t(isPerfume ? 'openLid' : 'openCap')}</button>
            <button onClick={() => { to3d(); setOpenCap(true); setSpray(n => n + 1) }}>{item.kind === 'cream' ? <Hand size={16} /> : item.kind === 'oil' ? <Droplet size={16} /> : <SprayCan size={16} />}{t(item.kind === 'cream' ? 'squeeze' : item.kind === 'oil' ? 'drop' : 'spray')}</button>
            <button aria-pressed={spin} onClick={() => { to3d(); setSpin(s => !s) }}><RotateCw size={16} />{spin ? t('stopSpin') : t('spin')}</button>
          </>}
        </div>}
        {view === 'video' && videoFailed && <p className="t-center t-small" role="alert">{t('productVideoError')}</p>}
        {photos.length > 1 && <div className="t-pdp-thumbs" role="group" aria-label={t('photo')}>
          {photos.map((p, index) => <button type="button" key={p.id} aria-label={`${t('photo')} ${index + 1}`} aria-pressed={photoIndex === index} onClick={() => { setPhotoIndex(index); showMedia('photo') }}><img src={p.url} alt="" /></button>)}
        </div>}
      </div>

      <div className="t-pdp-info">
        <div className="t-pdp-title"><h1>{name}</h1><HeartButton slug={item.slug} label={name} /></div>
        {tx.tagline(item) && <p className="t-pdp-tag" dir={tx.taglineDir(item)}>{tx.tagline(item)}</p>}
        <p className="t-pdp-price" dir="ltr">{variant && (variant.compareAt || refill) && <s>{money(refill ? variant.price : variant.compareAt!)}</s>} {money(price)}</p>
        {tx.story(item) && <section className="t-pdp-story-block" aria-label={lang === 'ar' ? 'قصة العطر' : 'Scent story'}><h2>{lang === 'ar' ? 'قصة العطر' : 'Scent story'}</h2><p className="t-pdp-story" dir={tx.storyDir(item)}>{tx.story(item)}</p></section>}
        {tx.desc(item) && <p className="t-pdp-desc" dir={tx.descDir(item)}>{tx.desc(item)}</p>}
        <AccordBars slug={item.slug} />

        <fieldset className="t-sizes">
          <legend>{t('capacity')}</legend>
          <div>{variants.map(v => <button key={v.id} type="button" aria-pressed={v.id === variant?.id} onClick={() => setVariantId(v.id)}><bdi>{v.label}</bdi></button>)}</div>
        </fieldset>

        {isPerfume && <div className="t-refill-opt">
          <label><input type="checkbox" checked={refill} onChange={e => setRefill(e.target.checked)} /> <b>{t('refillOption')}</b></label>
          <p className="t-muted t-small">{t('refillOptionHelp')} <Link to={to(`/refill?scent=${item.slug}`)} className="t-link">{t('useThis')}</Link></p>
        </div>}
        <div className="t-buy">
          <div className="t-qty" dir="ltr">
            <button aria-label={t('qtyDown')} disabled={qty === 1} onClick={() => setQty(q => q - 1)}><Minus size={14} /></button>
            <output aria-label={t('qty')}>{qty}</output>
            <button aria-label={t('qtyUp')} onClick={() => setQty(q => Math.min(99, q + 1))}><Plus size={14} /></button>
          </div>
          <button className="t-btn t-btn-wide" disabled={!canAdd} onClick={() => { if (!variant || !canAdd) return; add({ slug: item.slug, productId: item.slug, variantId: variant.id, size: variant.label, price, detail: refill ? t('refillDetail') : undefined }, qty); setOpen(true) }}>{t('addToBag')}</button>
        </div>
        {!refill && knownStock !== null && !canAdd && <p className="t-bag-alert" role="status">{knownStock === 0 ? lang === 'en' ? 'Currently unavailable' : 'غير متوفر حاليًا' : lang === 'en' ? 'The selected quantity exceeds current availability, including items already in your bag.' : 'الكمية المختارة تتجاوز المتاح حاليًا، بما فيها ما في سلتك.'}</p>}

        <dl className="t-meta">
          {item.families.length > 0 && <><dt>{t('categories')}</dt><dd>{item.families.map(tx.family).join(pick('، ', ', '))}</dd></>}
          {item.for.length > 0 && <><dt>{t('forWho')}</dt><dd>{item.for.map(tx.who).join(pick('، ', ', '))}</dd></>}
        </dl>
        {item.sizes.length > 1 && <p className="t-muted t-small">{t('priceNote')}</p>}
      </div>
    </section>

    {tiers.length > 0 && <section className="t-pyramid" aria-labelledby="pyr">
      <h2 className="t-h2" id="pyr">{t(hasStages ? 'pyramid' : 'notes')}</h2>
      {hasStages && <p className="t-lead">{t('pyramidLead')}</p>}
      {tiers.map(([k, notes]) => <div key={k} className="t-tier">
        <h3>{t(k)}</h3>
        <div className="t-tier-row">{notes.map(n => <NoteTile key={`${n.id}-${n.stage}`} name={n.ar} englishName={n.en} />)}</div>
      </div>)}
    </section>}

    {related.length > 0 && <section className="t-section"><h2 className="t-h2">{t('related')}</h2><div className="t-grid">{related.map(r => <ProductCard key={r.slug} item={r} />)}</div></section>}
  </>
}
