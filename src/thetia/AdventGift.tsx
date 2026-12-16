import { useState, type CSSProperties } from 'react'
import { useLang } from './i18n'
import { playUnwrap } from './unwrapSound'
import './adventGift.css'

/* The THETIA snowflake advent calendar, wrapped as a gift on the home page.
   Tapping the gift unties the bow, lifts the lid, lets the wrapping fall open and reveals the calendar. */
const CALENDAR = '/seasonal/advent/advent-calendar.png'
/** Where each drawer's number sits on the photo (% of its width and height). */
const DRAWERS = [
  { n: 1, x: 49.8, y: 24.5 }, { n: 2, x: 39.1, y: 40.1 }, { n: 3, x: 68.6, y: 32.6 }, { n: 4, x: 75.2, y: 50 },
  { n: 5, x: 76.9, y: 75.4 }, { n: 6, x: 50.2, y: 79.8 }, { n: 7, x: 32.6, y: 71.8 }, { n: 8, x: 24.9, y: 51.3 },
]

export default function AdventGift() {
  const { t } = useLang()
  const [open, setOpen] = useState(false)

  return <section className={`t-section t-advent${open ? ' is-open' : ''}`} aria-labelledby="advent-title">
    <p className="t-advent-kicker">{t('adventKicker')}</p>
    <h2 className="t-h2" id="advent-title">{t('adventTitle')}</h2>

    <div className="t-advent-stage">
      <div className="t-advent-calendar" role="img" aria-label={t('adventAlt')} aria-hidden={!open}>
        <img src={CALENDAR} alt="" loading="lazy" />
        {/* the calendar's printing, set in the site's own Arabic and English fonts */}
        <span className="t-advent-print" aria-hidden="true">
          {DRAWERS.map(d => <b key={d.n} style={{ left: `${d.x}%`, top: `${d.y}%` } as CSSProperties}>{d.n}</b>)}
          <span className="t-advent-mark"><i className="t-advent-wordmark" /><small>{t('adventTagline')}</small></span>
        </span>
      </div>
      <span className="t-advent-glow" aria-hidden="true" />
      <span className="t-advent-sparkles" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</span>

      <button type="button" className="t-gift" onClick={() => { playUnwrap(); setOpen(true) }} disabled={open} aria-expanded={open} aria-label={t('adventOpen')}>
        <span className="t-gift-side is-left" aria-hidden="true" />
        <span className="t-gift-side is-right" aria-hidden="true" />
        <span className="t-gift-lid" aria-hidden="true">
          <span className="t-gift-bow"><i /><i /><b /></span>
        </span>
        <span className="t-gift-tag" aria-hidden="true">THETIA</span>
      </button>
    </div>

    <p className="t-advent-hint" aria-live="polite">{open ? t('adventText') : t('adventTap')}</p>
    {open && <button type="button" className="t-advent-again" onClick={() => setOpen(false)}>{t('adventWrapAgain')}</button>}
  </section>
}
