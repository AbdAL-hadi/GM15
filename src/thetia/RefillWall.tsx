import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Item } from './catalog'
import { useCatalog } from './catalogStore'
import { useLang } from './i18n'
import { useText } from './ui'

export const refillBuilderId = 'make-your-own-perfume'

/** Demo stock levels for the wall, until the shop shares real ones. */
export const level = (slug: string) => 18 + ([...slug].reduce((s, c) => s + c.charCodeAt(0), 0) * 37) % 78

/** Real perfume colours, like the juices on THETIA's refill wall: amber, honey, gold, pale yellow, straw, clear. */
const JUICE = { amber: '#c4842c', honey: '#d6a03e', gold: '#dcbc58', pale: '#e9dd98', straw: '#efe6bf', clear: '#f1efe6' }
const juiceOf: Record<string, string> = {
  jawa: JUICE.amber, dana: JUICE.honey, skie: JUICE.gold, shams: JUICE.pale, 'vanilla-perfume': JUICE.straw, cloud: JUICE.straw,
  amar: JUICE.pale, ayden: JUICE.gold, sweet: JUICE.straw, wassim: JUICE.pale, day: JUICE.clear, love: JUICE.clear, leil: JUICE.clear, mood: JUICE.clear,
}
export const tint = (i: Item) => juiceOf[i.slug] ?? JUICE.straw
export function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16))
  const [x, y] = [p(a), p(b)]
  return '#' + x.map((v, k) => Math.round(v * (1 - t) + y[k] * t).toString(16).padStart(2, '0')).join('')
}
export const shade = (h: string, t: number) => mixHex(h, '#5a3a10', t)

/* Shared shading for glass, steel and black plastic. Rendered once per page. */
export function GlassDefs() {
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><defs>
    <linearGradient id="g-glass" x1="0" x2="1">
      <stop offset="0" stopColor="#a9b2b6" stopOpacity=".55" /><stop offset=".1" stopColor="#fff" stopOpacity=".35" />
      <stop offset=".22" stopColor="#fff" stopOpacity=".05" /><stop offset=".7" stopColor="#fff" stopOpacity="0" />
      <stop offset=".86" stopColor="#fff" stopOpacity=".3" /><stop offset="1" stopColor="#8e989d" stopOpacity=".6" />
    </linearGradient>
    <linearGradient id="g-steel" x1="0" x2="1">
      <stop offset="0" stopColor="#8d949a" /><stop offset=".3" stopColor="#eef1f3" /><stop offset=".55" stopColor="#b8bfc5" /><stop offset="1" stopColor="#6f777d" />
    </linearGradient>
    <linearGradient id="g-black" x1="0" x2="1">
      <stop offset="0" stopColor="#050505" /><stop offset=".35" stopColor="#3a3a3a" /><stop offset=".5" stopColor="#151515" /><stop offset="1" stopColor="#000" />
    </linearGradient>
    <linearGradient id="g-shine" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".85" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
    <filter id="g-blur" x="-50%" y="-20%" width="200%" height="140%"><feGaussianBlur stdDeviation="4" /></filter>
  </defs></svg>
}

/* One hanging dispenser: an upside-down glass bottle in a steel clamp, a black tap underneath. */
const BODY = 'M10 22 Q10 8 24 8 H56 Q70 8 70 22 V138 Q70 160 50 170 V188 H30 V170 Q10 160 10 138Z'
function Dispenser({ item, active, onPick }: { item: Item; active: boolean; onPick: () => void }) {
  const { t, to } = useLang()
  const tx = useText()
  const lv = level(item.slug)
  const top = 186 - 172 * lv / 100
  const id = `d-${item.slug}`
  const j = tint(item)
  return <li className={`t-disp${active ? ' is-active' : ''}`}>
    <button type="button" onClick={onPick} aria-pressed={active} aria-label={`${tx.name(item)}, ${t('level', { n: lv })}`}>
      <svg viewBox="0 0 80 262" aria-hidden="true">
        <defs>
          <clipPath id={id}><path d={BODY} /></clipPath>
          <linearGradient id={`${id}-j`} x1="0" x2="1"><stop offset="0" stopColor={shade(j, .28)} /><stop offset=".35" stopColor={j} /><stop offset=".6" stopColor={mixHex(j, '#ffffff', .25)} /><stop offset="1" stopColor={shade(j, .32)} /></linearGradient>
        </defs>
        <ellipse cx="50" cy="110" rx="26" ry="96" fill="#7a6a55" opacity=".16" filter="url(#g-blur)" />
        <rect x="37" y="0" width="6" height="262" fill="url(#g-steel)" opacity=".9" />
        <g clipPath={`url(#${id})`}>
          <rect x="0" y={top} width="80" height={200 - top} fill={`url(#${id}-j)`} className="t-disp-liquid" opacity=".92" />
          <ellipse cx="40" cy={top} rx="31" ry="2.4" fill="#fff" opacity=".45" />
        </g>
        <path d={BODY} fill="url(#g-glass)" stroke="#a7b0b4" strokeWidth=".8" />
        <rect x="17" y="14" width="5" height="140" rx="2.5" fill="url(#g-shine)" opacity=".8" />
        <rect x="60" y="20" width="2.5" height="126" rx="1.2" fill="#fff" opacity=".5" />
        <rect x="7" y="104" width="66" height="9" rx="2" fill="url(#g-steel)" stroke="#7b8288" strokeWidth=".4" />
        <rect x="27" y="186" width="26" height="10" rx="2" fill="url(#g-black)" />
        <rect x="33" y="196" width="14" height="22" rx="2" fill="url(#g-black)" />
        <path d="M47 202 h18 a3 3 0 0 1 0 6 h-18z" fill="url(#g-black)" />
        <rect x="37" y="218" width="6" height="9" rx="1" fill="#111" />
        {active && <ellipse cx="40" cy="236" rx="2.6" ry="3.4" fill={j} stroke={shade(j, .3)} strokeWidth=".4" className="t-disp-drip" />}
      </svg>
    </button>
    <span className="t-disp-name">{tx.name(item)}</span>
    <span className={`t-disp-level${lv < 30 ? ' is-low' : ''}`}>{lv < 30 ? t('almostGone') : t('level', { n: lv })}</span>
    <Link to={to(`/p/${item.slug}`)} className="t-link t-small">{t('viewScent')}</Link>
  </li>
}

export default function RefillWall() {
  const { perfumes } = useCatalog()
  const { t, to } = useLang()
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState<string | null>(null)
  const a = perfumes.find(p => p.slug === first)?.slug ?? perfumes[0]?.slug
  const b = perfumes.find(p => p.slug === second && p.slug !== a)?.slug ?? null

  const pick = (slug: string) => {
    if (slug === a) return
    if (slug === b || !b) setSecond(slug === b ? null : slug)
    else setFirst(slug)
  }

  return <section className="t-section t-refill-head" aria-labelledby="refill-wall-title">
    <GlassDefs />
    <h2 className="t-h2" id="refill-wall-title">{t('refillTitle')}</h2>
    <p className="t-lead">{t('refillLead')}</p>
    {a ? <>
      <div className="t-wall" role="group" aria-label={t('wallLabel')}>
        <ul>{perfumes.map(p => <Dispenser key={p.slug} item={p} active={p.slug === a || p.slug === b} onPick={() => pick(p.slug)} />)}</ul>
      </div>
      <p className="t-center t-refill-wall-action">
        <Link className="t-btn" to={to('/refill') + '#' + refillBuilderId} state={{ firstScent: a, secondScent: b }}>{t('makeTitle')}</Link>
      </p>
    </> : <p className="t-empty">{t('refillEmpty')}</p>}
  </section>
}
