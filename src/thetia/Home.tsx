import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { kinds } from './catalog'
import { useCatalog } from './catalogStore'
import type { Family } from './catalog'
import { useLang } from './i18n'
import { ProductCard, useText } from './ui'
import NotesWheel from './NotesWheel'
import RefillWall from './RefillWall'
import { InstagramStrip, MadeInPalestine } from './Story'
import HomeSnow from './HomeSnow'
import './homeHero.css'

export default function Home() {
  const { t, to } = useLang()
  return <>
    <HomeSnow />
    <BrandVideoHero />
    <Categories />
    <Collection />
    <section className="t-section t-wheel-section">
      <h2 className="t-h2">{t('wheelTitle')}</h2>
      <p className="t-lead">{t('wheelLead')}</p>
      <NotesWheel />
    </section>
    <section className="t-section t-refill-band">
      <h2 className="t-h2">{t('refillBand')}</h2>
      <p className="t-lead">{t('refillBandText')}</p>
      <p className="t-center"><Link to={to('/refill')} className="t-btn">{t('openRefill')}</Link></p>
    </section>
    <RefillWall />
    <MadeInPalestine />
    <InstagramStrip />
    <section className="t-quiz-band">
      <h2>{t('quizBandTitle')}</h2>
      <p>{t('quizBandText')}</p>
      <Link to={to('/choose')} className="t-btn">{t('start')}</Link>
    </section>
  </>
}

function BrandVideoHero() {
  const { t } = useLang()
  const video = useRef<HTMLVideoElement>(null)
  const banner = useRef<HTMLImageElement>(null)
  const attemptedAutoplay = useRef(false)
  const [playback, setPlayback] = useState<'paused' | 'playing' | 'ended'>('paused')
  const [muted, setMuted] = useState(true)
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
    if (attemptedAutoplay.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    attemptedAutoplay.current = true
    void video.current?.play().catch(() => {
      // The play button remains available when the browser blocks autoplay.
    })
  }, [])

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
      src="/brand/frontv.mp4"
      width={640}
      height={360}
      muted={muted}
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
      src="/brand/hero-wide.png"
      width={1774}
      height={887}
      decoding="async"
      alt={t('heroVideoBanner')}
      aria-hidden={!showBanner}
    />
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

const filters: (Family | 'all')[] = ['all', 'floral', 'citrus', 'sweet', 'vanilla', 'oud', 'fresh', 'spicy']

function Collection() {
  const { items, perfumes } = useCatalog()
  const { t, to } = useLang()
  const tx = useText()
  const [f, setF] = useState<Family | 'all'>('all')
  const list = f === 'all' ? perfumes : perfumes.filter(p => p.families.includes(f))
  return <section className="t-section">
    <h2 className="t-h2">{t('collection')}</h2>
    <div className="t-chips" role="group" aria-label={t('family')}>{filters.map(x =>
      <button key={x} aria-pressed={f === x} onClick={() => setF(x)}>{x === 'all' ? t('all') : tx.family(x)}</button>)}</div>
    <div className="t-grid">{list.map(p => <ProductCard key={p.slug} item={p} />)}</div>
    <p className="t-center"><Link to={to('/shop')} className="t-btn t-btn-line">{t('viewAll', { n: items.length })}</Link></p>
  </section>
}
