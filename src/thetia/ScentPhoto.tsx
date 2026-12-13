import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Item } from './catalog'
import type { SeqConfig } from './scentSequenceConfig'
import { notePhotos } from './notePhotos'
import { noteCutouts } from './noteCutouts'
import './scentPhoto.css'

/* The brand's scent transition, played on the product's own photo (reference: videos/transition.mp4).
   One 9-second loop, all CSS keyframes (see scentPhoto.css for the beat-by-beat timing). The photo is
   drawn twice: once clipped to the body, once to the cap, so the real cap can lift off the real bottle. */

/* Dark specks that scatter with the ingredients, as in the reference. */
const SPECKS = Array.from({ length: 22 }, (_, i) => {
  const a = -Math.PI / 2 + ((i / 22) - .5) * Math.PI * 1.5
  const d = 20 + (i * 29) % 24
  return { x: Math.cos(a) * d, y: Math.sin(a) * d * .9, s: .4 + ((i * 17) % 10) / 12, d: (i % 7) * .03 }
})

/** Plays the transition once each time `run` goes up (the "play" button under the photo), then rests. */
export default function ScentPhoto({ item, config, alt, run }: { item: Item; config: SeqConfig; alt: string; run: number }) {
  const [playing, setPlaying] = useState(false)
  useEffect(() => { if (run > 0) setPlaying(true) }, [run])
  const vars = { '--cap-top': config.capTop, '--cap-line': config.capLine } as CSSProperties

  const ingredient = (n: SeqConfig['notes'][number], i: number) => {
    const cut = noteCutouts[n.note]
    const photo = cut ?? notePhotos[n.note]?.src
    return <span key={n.note} className={`t-sp-ing is-${n.depth}${cut ? ' is-cut' : ''}`} style={{ '--x': n.x, '--y': n.y, '--size': n.size, '--r': `${n.r}deg`, '--d': `${i * .045}s` } as CSSProperties}>
      {photo && <img src={photo} alt="" />}
    </span>
  }
  const ribbons = (half: 'back' | 'front') => <svg className={`t-sp-ring is-${half}`} viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
    {[0, 1, 2].map(k => <path key={k} className={`t-sp-ribbon r${k}`} d={half === 'back'
      ? `M${4 + k * 6} 20 A${46 - k * 6} ${11 - k * 2.5} 0 0 1 ${96 - k * 6} 20`
      : `M${4 + k * 6} 20 A${46 - k * 6} ${11 - k * 2.5} 0 0 0 ${96 - k * 6} 20`} />)}
  </svg>

  return <div className={`t-sp${playing ? ' is-playing' : ''}`} style={vars} role="img" aria-label={alt}>
    <div key={run} className="t-sp-scene" onAnimationEnd={e => { if (e.animationName === 't-sp-zoom') setPlaying(false) }}>
      <div className="t-sp-smoke" aria-hidden="true"><span /><span /><span /><span /></div>
      <div className="t-sp-box">
        {config.notes.filter(n => n.depth === 'back').map((n, i) => ingredient(n, i))}
        <div className="t-sp-at-neck">{ribbons('back')}</div>
        <img className="t-sp-body" src={item.image} alt="" />
        <div className="t-sp-at-neck">
          <svg className="t-sp-stream" viewBox="0 0 40 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id={`sp-stream-${item.slug}`} x1="0" x2="1"><stop offset="0" stopColor="#b8935a" stopOpacity=".75" /><stop offset=".45" stopColor="#ecd6a8" stopOpacity=".95" /><stop offset=".6" stopColor="#fff6e2" stopOpacity=".95" /><stop offset="1" stopColor="#b8935a" stopOpacity=".75" /></linearGradient></defs>
            {/* wide at the neck, pinched in the middle, opening into the cap: the liquid drawn upward */}
            <path d="M6 100 C6 82 17 70 18.5 55 C19.5 42 9 22 6 0 L34 0 C31 22 20.5 42 21.5 55 C23 70 34 82 34 100 Z" fill={`url(#sp-stream-${item.slug})`} />
          </svg>
          {ribbons('front')}
          <span className="t-sp-puff" />
        </div>
        <img className="t-sp-cap" src={item.image} alt="" />
        {config.notes.filter(n => n.depth === 'front').map((n, i) => ingredient(n, i + 3))}
        <div className="t-sp-at-neck" aria-hidden="true">
          {SPECKS.map((s, i) => <span key={i} className="t-sp-speck" style={{ '--x': s.x, '--y': s.y, '--s': s.s, '--d': `${s.d}s` } as CSSProperties} />)}
        </div>
      </div>
    </div>
  </div>
}
