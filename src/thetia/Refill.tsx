import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Play } from 'lucide-react'
import { accords, money } from './catalog'
import { useCatalog } from './catalogStore'
import type { Accord, Item } from './catalog'
import { useBag } from './bag'
import { useLang } from './i18n'
import { AccordBars, useText } from './ui'

import { GlassDefs, level, mixHex, refillBuilderId, shade, tint } from './RefillWall'

const refillPrice = (p: number) => Math.round(p * .7)

export default function Refill() {
  const { perfumes } = useCatalog()
  const { t } = useLang()
  const [params] = useSearchParams()
  const { state } = useLocation()
  const first = params.get('scent') ?? state?.firstScent
  const [a, setA] = useState(() => perfumes.find(p => p.slug === first)?.slug ?? '')
  const [b, setB] = useState<string | null>(() => perfumes.find(p => p.slug === state?.secondScent && p.slug !== first)?.slug ?? null)
  const activeA = perfumes.find(p => p.slug === a)?.slug ?? perfumes[0]?.slug
  const activeB = perfumes.find(p => p.slug === b && p.slug !== activeA)?.slug ?? null

  return <>
    <GlassDefs />
    {activeA ? <Builder a={activeA} b={activeB} setA={setA} setB={setB} /> : <p className="t-section t-empty">{t('refillEmpty')}</p>}
    <ReturnBottle />
    <Film />
  </>
}

/* ---------- make your own ---------- */

function blendAccords(a: Item, b: Item | null, ratio: number): [Accord, number][] {
  const m = new Map<Accord, number>()
  for (const [k, w] of accords[a.slug] ?? []) m.set(k, (m.get(k) ?? 0) + w * (b ? ratio : 1))
  if (b) for (const [k, w] of accords[b.slug] ?? []) m.set(k, (m.get(k) ?? 0) + w * (1 - ratio))
  const list = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6)
  const top = list[0]?.[1] || 1
  return list.map(([k, w]) => [k, Math.round(w / top * 100)])
}

interface BuilderProps { a: string; b: string | null; setA: (s: string) => void; setB: (s: string | null) => void }
function Builder({ a, b, setA, setB }: BuilderProps) {
  const builder = useRef<HTMLElement>(null)
  const { hash, key } = useLocation()
  useLayoutEffect(() => {
    if (hash !== `#${refillBuilderId}`) return
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    builder.current?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' })
  }, [hash, key])
  const { getItem, perfumes } = useCatalog()
  const { t, pick: pk } = useLang()
  const tx = useText()
  const { add, setOpen } = useBag()
  const A = getItem(a)!
  const B = b ? getItem(b)! : null
  const [ratio, setRatio] = useState(.7)
  const sizes = useMemo(() => A.sizes.filter(s => !B || B.sizes.some(x => x.label === s.label)), [A, B])
  const [size, setSize] = useState('50 mL')
  const sz = sizes.find(s => s.label === size) ?? sizes[sizes.length - 1]
  const price = B ? Math.max(sz.price, B.sizes.find(x => x.label === sz.label)?.price ?? 0) + 10 : sz.price
  const [name, setName] = useState('')
  const [fill, setFill] = useState(0) // 0..1 how full the preview bottle is
  const [pouring, setPouring] = useState(false)
  const raf = useRef(0)
  useEffect(() => { setFill(0); setPouring(false); cancelAnimationFrame(raf.current) }, [a, b, ratio, sz.label])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const pour = () => {
    const start = performance.now(), dur = 2600
    setPouring(true)
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / dur)
      setFill(1 - Math.pow(1 - k, 2))
      if (k < 1) raf.current = requestAnimationFrame(step); else setPouring(false)
    }
    raf.current = requestAnimationFrame(step)
  }
  const colA = tint(A), colB = B ? tint(B) : colA
  const liquid = B ? mixHex(colA, colB, 1 - ratio) : colA
  const blend = blendAccords(A, B, ratio)
  const detail = B ? `${tx.name(A)} ${Math.round(ratio * 100)}% · ${tx.name(B)} ${Math.round((1 - ratio) * 100)}%` : tx.name(A)
  const label = name.trim() || t('yourPerfume')
  const others = perfumes.filter(p => p.slug !== a)

  return <section ref={builder} id={refillBuilderId} className="t-section t-builder" aria-labelledby="make-title">
    <h2 className="t-h2" id="make-title">{t('makeTitle')}</h2>
    <p className="t-lead">{t('makeLead')}</p>
    <div className="t-builder-grid">
      <div className="t-builder-stage t-frame">
        <svg viewBox="0 0 200 300" className="t-builder-svg" aria-hidden="true">
          <defs>
            <clipPath id="mini-body"><rect x="52" y="96" width="96" height="176" rx="6" /></clipPath>
            <linearGradient id="mini-j" x1="0" x2="1"><stop offset="0" stopColor={shade(liquid, .25)} /><stop offset=".35" stopColor={liquid} /><stop offset=".62" stopColor={mixHex(liquid, '#ffffff', .3)} /><stop offset="1" stopColor={shade(liquid, .3)} /></linearGradient>
          </defs>
          {/* the tap of the dispenser above */}
          <rect x="88" y="0" width="24" height="12" rx="2" fill="url(#g-black)" />
          <rect x="94" y="12" width="12" height="16" rx="2" fill="url(#g-black)" />
          <rect x="97.5" y="28" width="5" height="8" fill="#111" />
          {pouring && <rect x="98.6" y="36" width="2.8" height={236 - 156 * fill - 36} fill={liquid} className="t-stream" opacity=".9" />}
          {/* THETIA bottle: clear glass cylinder, thick base, silver cap in clear acrylic, black print */}
          <ellipse cx="100" cy="286" rx="58" ry="6" fill="#6a4a1a" opacity=".18" filter="url(#g-blur)" />
          <g clipPath="url(#mini-body)">
            <rect x="52" y={256 - 152 * fill} width="96" height={152 * fill + 20} fill="url(#mini-j)" opacity=".9" />
            {fill > 0 && <ellipse cx="100" cy={256 - 152 * fill} rx="44" ry="2.6" fill="#fff" opacity=".5" />}
          </g>
          <rect x="52" y="96" width="96" height="176" rx="6" fill="url(#g-glass)" stroke="#a9b2b6" strokeWidth=".9" />
          <rect x="54" y="256" width="92" height="15" rx="3" fill="#dfe6e6" opacity=".55" />
          <rect x="62" y="104" width="6" height="146" rx="3" fill="url(#g-shine)" opacity=".75" />
          <rect x="134" y="108" width="3" height="136" rx="1.5" fill="#fff" opacity=".5" />
          <rect x="88" y="86" width="24" height="10" fill="url(#g-steel)" />
          <rect x="95" y="80" width="10" height="6" fill="url(#g-steel)" />
          <g className={`t-mini-cap${fill > 0 || pouring ? ' is-off' : ''}`}>
            <rect x="80" y="40" width="40" height="46" rx="3" fill="url(#g-glass)" stroke="#aab1b7" strokeWidth=".8" />
            <rect x="88" y="42" width="24" height="42" rx="2" fill="url(#g-steel)" />
          </g>
          <text x="100" y="226" textAnchor="middle" className="t-mini-brand">THETIA</text>
          <text x="100" y="242" textAnchor="middle" className="t-mini-name">{label}</text>
          <text x="100" y="252" textAnchor="middle" className="t-mini-size" direction="ltr">{sz.label}</text>
        </svg>
        <button type="button" className="t-btn t-btn-line" onClick={pour} disabled={pouring}>{pouring ? t('pouring') : t('pour')}</button>
      </div>

      <div className="t-builder-form">
        <label className="t-field"><span>{t('step1')}</span>
          <select value={a} onChange={e => { setA(e.target.value); if (e.target.value === b) setB(null) }}>
            {perfumes.map(p => <option key={p.slug} value={p.slug}>{tx.name(p)}</option>)}
          </select>
        </label>
        <label className="t-field"><span>{t('step2')}</span>
          <select value={b ?? ''} onChange={e => setB(e.target.value || null)}>
            <option value="">{t('none')}</option>
            {others.map(p => <option key={p.slug} value={p.slug}>{tx.name(p)}</option>)}
          </select>
        </label>
        {B && <label className="t-field"><span>{t('mix')}</span>
          <div className="t-mix">
            <b style={{ '--c': colA } as CSSProperties}>{tx.name(A)} {Math.round(ratio * 100)}%</b>
            <input type="range" min={20} max={80} step={10} value={Math.round(ratio * 100)} onChange={e => setRatio(Number(e.target.value) / 100)} dir="ltr" aria-valuetext={detail} />
            <b style={{ '--c': colB } as CSSProperties}>{tx.name(B)} {Math.round((1 - ratio) * 100)}%</b>
          </div>
        </label>}
        <fieldset className="t-sizes"><legend>{t('size')}</legend>
          <div>{sizes.map(s => <button key={s.label} type="button" aria-pressed={s.label === sz.label} onClick={() => setSize(s.label)}><bdi>{s.label}</bdi></button>)}</div>
        </fieldset>
        <AccordBars list={blend} title={t('blendAccords')} />
        <label className="t-field"><span>{t('nameIt')}</span>
          <input type="text" value={name} maxLength={18} placeholder={t('namePh')} onChange={e => setName(e.target.value)} />
          <small className="t-muted">{t('nameHelp')}</small>
        </label>
        <div className="t-builder-buy">
          <strong dir="ltr">{money(price)}</strong>
          <button className="t-btn t-btn-wide" onClick={() => { add({ slug: a, size: sz.label, price, title: `${label} · THETIA`, detail }); setOpen(true) }}>{t('addBlend')}</button>
        </div>
        <p className="t-muted t-small">{B ? t('blendFee') : t('priceNote')}</p>
        <p className="t-sr" aria-live="polite">{pk(`${label}: ${detail}`, `${label}: ${detail}`)}</p>
      </div>
    </div>
  </section>
}

/* ---------- bring your bottle back ---------- */

function ReturnBottle() {
  const { getItem, perfumes } = useCatalog()
  const { t } = useLang()
  const sample = getItem('jawa') ?? perfumes[0]
  if (!sample) return null
  return <section className="t-section t-return">
    <h2 className="t-h2">{t('returnTitle')}</h2>
    <p className="t-lead">{t('returnLead')}</p>
    <table className="t-price-table">
      <thead><tr><th>{t('size')}</th><th>{t('newPrice')}</th><th>{t('refillPrice')}</th><th>{t('save')}</th></tr></thead>
      <tbody>{sample.sizes.map(s => <tr key={s.label}><td><bdi>{s.label}</bdi></td><td dir="ltr">{money(s.price)}</td><td dir="ltr"><b>{money(refillPrice(s.price))}</b></td><td dir="ltr">{money(s.price - refillPrice(s.price))}</td></tr>)}</tbody>
    </table>
    <p className="t-muted t-small t-center">{t('priceNote')}</p>
  </section>
}

/* ---------- behind the scenes (placeholder until the real film arrives) ---------- */

export function Film() {
  const { perfumes } = useCatalog()
  const { t } = useLang()
  return <section className="t-section t-film">
    <h2 className="t-h2">{t('filmTitle')}</h2>
    <p className="t-lead">{t('filmLead')}</p>
    <div className="t-film-frame t-frame" role="img" aria-label={t('filmSoon')}>
      <div className="t-film-wall" aria-hidden="true">{perfumes.slice(0, 9).map(p => <span key={p.slug} style={{ '--c': tint(p), '--h': `${level(p.slug)}%` } as CSSProperties} />)}</div>
      <span className="t-film-play"><Play size={26} fill="currentColor" /></span>
      <span className="t-film-soon">{t('filmSoon')}</span>
    </div>
  </section>
}

export { refillPrice }
