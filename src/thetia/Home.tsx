import { useSite } from './siteContent'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { bestSellers, kinds } from './catalog'
import { useCatalog } from './catalogStore'
import type { Item } from './catalog'
import { useLang } from './i18n'
import { ProductCard, useText } from './ui'
import NotesWheel from './NotesWheel'
import RefillWall from './RefillWall'
import AdventGift from './AdventGift'
import { InstagramStrip, MadeInPalestine } from './Story'
import HomeSnow from './HomeSnow'
import './homeHero.css'

export default function Home() {
  const { t, to } = useLang()
  const site = useSite()
  const content = {
    hero: <BrandVideoHero key={JSON.stringify([site.image, site.video])} />,
    categories: <Categories />,
    best: <BestSellers />,
    winter: <WinterEdition />,
    wheel: <section className="t-section t-wheel-section" id="notes-wheel">
      <h2 className="t-h2">{t('wheelTitle')}</h2>
      <p className="t-lead">{t('wheelLead')}</p>
      <NotesWheel />
    </section>,
    refill: <RefillWall />,
    advent: <AdventGift />,
    origin: <MadeInPalestine />,
    instagram: <InstagramStrip />,
    quiz: <section className="t-quiz-band">
      <h2>{t('quizBandTitle')}</h2>
      <p>{t('quizBandText')}</p>
      <Link to={to('/choose')} className="t-btn">{t('start')}</Link>
    </section>,
  }
  return <>
    <HomeSnow />
    {site.order.filter(id => !site.hidden.includes(id)).map(id => <Fragment key={id}>{content[id]}</Fragment>)}
  </>
}

function BrandVideoHero() {
  const { t, lang, to } = useLang()
  const site = useSite()
  const copy = site[lang]
  const video = useRef<HTMLVideoElement>(null)
  const banner = useRef<HTMLImageElement>(null)
  const [playback, setPlayback] = useState<'paused' | 'playing' | 'ended'>('paused')
  const [muted, setMuted] = useState(true)
  const [reducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [bannerReady, setBannerReady] = useState(false)
  const [selectedMedia, setSelectedMedia] = useState<'video' | 'image'>('video')
  const showBanner = selectedMedia === 'image' && bannerReady

  useEffect(() => {
    let active = true
    void banner.current?.decode().then(() => {
      if (active) setBannerReady(true)
    }).catch(() => {
      // Leave the final video frame visible if the banner cannot be decoded.
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const player = video.current
    if (!player || reducedMotion) return
    // Browsers only autoplay muted video. React sets `muted` as a property after mount, so a first visit
    // (usually the Arabic home page) could call play() before the video counted as muted and get blocked.
    player.muted = true
    player.defaultMuted = true
    const tryPlay = () => { void player.play().catch(() => { /* the play button stays available */ }) }
    tryPlay()
    // If the first attempt came before the video had data, try once more when it can play.
    player.addEventListener('canplay', tryPlay, { once: true })
    return () => player.removeEventListener('canplay', tryPlay)
  }, [reducedMotion])

  const selectVideo = () => {
    const player = video.current
    if (!player) return
    setSelectedMedia('video')
    // Native play() resumes a paused video and restarts an ended video.
    if (player.paused || player.ended) void player.play().catch(() => {})
  }
  const selectImage = () => {
    if (!bannerReady) return
    video.current?.pause()
    setSelectedMedia('image')
  }
  const togglePlayback = () => {
    if (video.current?.paused || video.current?.ended) selectVideo()
    else video.current?.pause()
  }
  const PlaybackIcon = playback === 'ended' ? RotateCcw : playback === 'playing' ? Pause : Play
  const playbackLabel = t(playback === 'ended' ? 'heroVideoReplay' : playback === 'playing' ? 'heroVideoPause' : 'heroVideoPlay')
  const soundLabel = t(muted ? 'heroVideoUnmute' : 'heroVideoMute')
  return <section className="t-brand-video" aria-label={t('heroVideo')}>
    <video
      ref={video}
      src={site.video}
      onError={() => setSelectedMedia('image')}
      width={640}
      height={360}
      muted={muted}
      autoPlay={!reducedMotion}
      playsInline
      preload="metadata"
      aria-label={t('heroVideo')}
      aria-hidden={showBanner}
      onPlaying={event => { if (!event.currentTarget.paused) setPlayback('playing') }}
      onPause={event => { if (!event.currentTarget.ended) setPlayback('paused') }}
      onEnded={event => {
        if (!event.currentTarget.ended) return
        setPlayback('ended')
        setSelectedMedia('image')
      }}
    />
    <img
      ref={banner}
      className={showBanner ? 't-brand-video-banner is-visible' : 't-brand-video-banner'}
      src={site.image}
      width={1774}
      height={887}
      decoding="async"
      alt={t('heroVideoBanner')}
      aria-hidden={!showBanner}
    />
    {(copy.headline || copy.button) && <div className="t-site-caption">
      {copy.headline && <strong>{copy.headline}</strong>}
      {copy.button && <Link className="t-btn" to={to(site.target)}>{copy.button}</Link>}
    </div>}
    <div className="t-brand-media-switch" role="group" aria-label={t('heroMediaControls')}>
      <button type="button" aria-label={t('heroMediaVideo')} title={t('heroMediaVideo')} aria-pressed={!showBanner} onClick={selectVideo} />
      <button type="button" aria-label={t('heroMediaImage')} title={t('heroMediaImage')} aria-pressed={showBanner} disabled={!bannerReady} onClick={selectImage} />
    </div>
    {!showBanner && <div className="t-brand-video-controls" role="group" aria-label={t('heroVideoControls')}>
      <button type="button" aria-label={playbackLabel} title={playbackLabel} onClick={togglePlayback}>
        <PlaybackIcon size={18} aria-hidden="true" />
      </button>
      {playback !== 'ended' && <button type="button" aria-label={soundLabel} title={soundLabel} onClick={() => setMuted(value => !value)}>
        {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
      </button>}
    </div>}
  </section>
}

function Categories() {
  const { getItem, items } = useCatalog()
  const { t, to } = useLang()
  const tx = useText()
  const cover: Record<string, string> = { perfume: 'jawa', oil: 'vanilla-oil', cream: 'body-lotion', package: 'oil-package', hoodie: 'black-hoodie' }
  return <section className="t-cats" aria-label={t('sections')}>{kinds.filter(k => items.some(i => i.kind === k.id)).map(k =>
    <Link key={k.id} to={to(`/shop?kind=${k.id}`)} className="t-cat"><span><img src={(getItem(cover[k.id]) ?? items.find(i => i.kind === k.id))?.image} alt="" loading="lazy" /></span>{tx.kind(k.id)}</Link>)}
  </section>
}

/* Seasonal photos from THETIA's own homepage carousel (December 2026). */
const WINTER = [
  { src: 'https://thetia.shop/wp-content/uploads/2026/12/width_1254-1.webp', title: 'winterFrost', text: 'winterFrostText' },
  { src: 'https://thetia.shop/wp-content/uploads/2026/08/IMG_7621-removebg-preview-1.png', title: 'winterHoney', text: 'winterHoneyText' },
] as const

function WinterEdition() {
  const { t, to } = useLang()
  return <section className="t-section t-winter" aria-labelledby="winter-title">
    <h2 className="t-h2" id="winter-title">{t('winterTitle')}</h2>
    <p className="t-lead">{t('winterLead')}</p>
    <div className="t-winter-grid">{WINTER.map(w => <figure key={w.src} className="t-winter-item">
      <img src={w.src} alt={t(w.title)} loading="lazy" />
      <figcaption><b>{t(w.title)}</b><span>{t(w.text)}</span></figcaption>
    </figure>)}</div>
    <p className="t-center"><Link to={to('/shop')} className="t-btn">{t('shopWinter')}</Link></p>
  </section>
}

/* THETIA's best sellers, in the live site's order, as one row that scrolls sideways. */
function BestSellers() {
  const { getItem } = useCatalog()
  const { t, to, dir } = useLang()
  const row = useRef<HTMLDivElement>(null)
  const list = bestSellers.map(getItem).filter(Boolean) as Item[]
  const [edge, setEdge] = useState({ start: true, end: false })
  const update = () => {
    const el = row.current; if (!el) return
    const x = Math.abs(el.scrollLeft), max = el.scrollWidth - el.clientWidth
    setEdge({ start: x < 4, end: x > max - 4 })
  }
  useEffect(() => { update() }, [list.length])
  // Move one screen of cards; in Arabic the row runs right to left, so "next" goes left.
  const move = (d: 1 | -1) => { const el = row.current; if (el) el.scrollBy({ left: d * (dir === 'rtl' ? -1 : 1) * el.clientWidth * .85, behavior: 'smooth' }) }
  const Prev = dir === 'rtl' ? ChevronRight : ChevronLeft
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight
  if (!list.length) return null
  return <section className="t-section t-best" aria-labelledby="best-title">
    <h2 className="t-h2" id="best-title">{t('bestSellers')}</h2>
    <div className="t-best-wrap">
      <button type="button" className="t-best-arrow is-prev" aria-label={t('prev')} disabled={edge.start} onClick={() => move(-1)}><Prev size={22} /></button>
      <div className="t-best-row" ref={row} onScroll={update} tabIndex={0} aria-label={t('bestSellers')}>
        {list.map(p => <div key={p.slug} className="t-best-item"><ProductCard item={p} /></div>)}
      </div>
      <button type="button" className="t-best-arrow is-next" aria-label={t('next')} disabled={edge.end} onClick={() => move(1)}><Next size={22} /></button>
    </div>
    <p className="t-center"><Link to={to('/shop')} className="t-btn t-btn-line">{t('showAll')}</Link></p>
  </section>
}
