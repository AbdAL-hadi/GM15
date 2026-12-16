import { SiteContext, useBrand, useSite, useStorefront } from './siteContent'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useMoney, currencies, currencyLabel } from './currency'
import type { Currency } from './currency'
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { Heart, Instagram, Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { LOGO } from './catalog'
import { useCatalog } from './catalogStore'
import { catalogSource } from './catalogApi'
import { useInventory } from './inventoryStore'
import { lineStockIssue } from './bagRules'
import { BagProvider, WishProvider, useBag, useWish } from './bag'
import { useLang } from './i18n'
import { useText } from './ui'
import './thetia.css'
import './footerDecorations.css'

const showChristmasFooter = true

function CurrencyPicker({ className = '' }: { className?: string }) {
  const { currency, setCurrency } = useMoney()
  const { t, lang } = useLang()
  return <label className={`t-currency ${className}`}>
    <span className="t-sr">{t('currency')}</span>
    <select value={currency} onChange={e => setCurrency(e.target.value as Currency)} aria-label={t('currency')}>
      {currencies.map(c => <option key={c} value={c}>{currencyLabel[c].symbol} {lang === 'ar' ? currencyLabel[c].ar : currencyLabel[c].en}</option>)}
    </select>
  </label>
}

function Drawer() {
  const { money, currency } = useMoney()
  const { getItem } = useCatalog()
  const { lines, remove, updateQty, open, setOpen } = useBag()
  const inventory = useInventory()
  const { t } = useLang()
  const tx = useText()
  const total = lines.reduce((s, l) => s + (l.unavailable ? 0 : l.price * l.qty), 0)
  if (!open) return null
  return <div className="t-drawer-wrap" onClick={() => setOpen(false)}>
    <aside className="t-drawer" role="dialog" aria-label={t('bag')} onClick={e => e.stopPropagation()}>
      <header><h2>{t('bag')}</h2><button aria-label={t('close')} onClick={() => setOpen(false)}><X size={20} /></button></header>
      {lines.length === 0 ? <p className="t-muted">{t('bagEmpty')}</p> : <ul>{lines.map((l, i) => {
        const it = getItem(l.slug)
        const stockIssue = lineStockIssue(l, lines, inventory)
        return <li key={i}>{it?.image ? <img src={it.image} alt="" /> : <span className="t-bag-image-empty" aria-hidden="true" />}<div><b>{l.title ?? (it ? tx.name(it) : l.slug)}</b>{l.detail && <span>{l.detail}</span>}<span dir="ltr">{l.size} · {l.qty} × {money(l.price)}</span>{l.unavailable && <span role="alert" className="t-bag-alert">{document.documentElement.lang === 'en' ? 'This option is no longer available. Remove it from the bag.' : 'هذا الخيار لم يعد متاحًا. أزله من السلة.'}</span>}{stockIssue && <span role="alert" className="t-bag-alert">{stockIssue === 'out' ? document.documentElement.lang === 'en' ? 'Currently unavailable. Remove this item.' : 'غير متوفر حاليًا. أزل هذا الخيار.' : document.documentElement.lang === 'en' ? 'Bag quantity exceeds current stock. Reduce it.' : 'كمية السلة تتجاوز المخزون الحالي. قلّل الكمية.'}</span>}{l.priceChanged && !l.unavailable && <span role="status" className="t-bag-alert">{document.documentElement.lang === 'en' ? 'Price changed; total uses the current price.' : 'تغيّر السعر؛ المجموع محسوب بالسعر الحالي.'}</span>}<div className="t-bag-qty"><button type="button" aria-label={document.documentElement.lang === 'en' ? 'Decrease quantity' : 'تقليل الكمية'} disabled={l.qty <= 1} onClick={() => updateQty(i, l.qty - 1)}>−</button><output>{l.qty}</output><button type="button" aria-label={document.documentElement.lang === 'en' ? 'Increase quantity' : 'زيادة الكمية'} disabled={l.qty >= 99 || !!stockIssue} onClick={() => updateQty(i, l.qty + 1)}>+</button></div></div><button className="t-link" onClick={() => remove(i)}>{t('remove')}</button></li>
      })}</ul>}
      <footer><span>{t('total')}</span><b dir="ltr">{money(total)}</b></footer>
      {currency !== 'ILS' && <p className="t-muted t-small">{t('payInIls')}</p>}
      <p className="t-muted t-small">{t('checkoutOff')}</p>
    </aside>
  </div>
}

function Header({ menu, setMenu, isHome }: { menu: boolean; setMenu: (v: boolean) => void; isHome: boolean }) {
  const { lines, setOpen } = useBag()
  const { slugs } = useWish()
  const { t, to, other, lang } = useLang()
  const headerRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const header = headerRef.current
    const site = header?.parentElement
    if (!isHome || !header || !site) return

    const measure = () => site.style.setProperty('--home-header-height', `${header.getBoundingClientRect().height}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    return () => {
      observer.disconnect()
      site.style.removeProperty('--home-header-height')
    }
  }, [isHome])
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const nav = [
    { to: to('/'), label: t('home'), end: true },
    { to: to('/shop'), label: t('shop') },
    { to: to('/refill'), label: t('refillBar') },
    { to: to('/choose'), label: t('choose') },
    { to: to('/story'), label: t('story') },
    { to: to('/contact'), label: t('contact') },
  ]
  return <header ref={headerRef} className={isHome ? 't-header t-header-home' : 't-header'}>
    <button className="t-burger" aria-label={t('menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={24} /> : <Menu size={26} strokeWidth={1.5} />}</button>
    <Link to={to('/')} className="t-logo" aria-label={t('homeLink')}><img src={LOGO} alt="THETIA" width={1312} height={308} /></Link>
    <nav className={`t-nav${menu ? ' is-open' : ''}`}>
      {nav.map(n => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
      <Link to={to('/account')} className="t-nav-extra">{t('account')}</Link>
      <Link to={other} className="t-lang t-lang-mobile" lang={lang === 'ar' ? 'en' : 'ar'}>{t('switchLang')}</Link>
      <CurrencyPicker className="t-currency-mobile" />
    </nav>
    <div className="t-tools">
      <CurrencyPicker className="t-hide-sm" />
      <Link to={other} className="t-lang" aria-label={t('switchLangLabel')} lang={lang === 'ar' ? 'en' : 'ar'}>{t('switchLang')}</Link>
      <Link to={to('/shop')} aria-label={t('search')}><Search size={18} /></Link>
      <Link to={to('/account')} aria-label={t('account')} className="t-hide-sm"><User size={18} /></Link>
      <Link to={to('/wishlist')} aria-label={t('wishlist')} className="t-bag"><Heart size={18} />{slugs.length > 0 && <span>{slugs.length}</span>}</Link>
      <button aria-label={t('bagCount', { n: count })} onClick={() => setOpen(true)} className="t-bag"><ShoppingBag size={18} />{count > 0 && <span>{count}</span>}</button>
    </div>
  </header>
}

function Shell() {
  const brand = useBrand()
  const site = useSite()
  const [menu, setMenu] = useState(false)
  const { pathname, hash } = useLocation()
  const navigationType = useNavigationType()
  const { lang, dir, t, to } = useLang()
  const catalog = useCatalog()
  useEffect(() => { setMenu(false) }, [pathname])
  useEffect(() => {
    if (!hash && navigationType !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, hash, navigationType])
  // Links like /#notes-wheel: wait for the section to render, then bring it into view.
  useEffect(() => {
    if (!hash) return
    let tries = 0
    const id = window.setInterval(() => {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el || ++tries > 20) { window.clearInterval(id); el?.scrollIntoView({ block: 'start' }) }
    }, 100)
    return () => window.clearInterval(id)
  }, [pathname, hash])
  useEffect(() => { document.title = lang === 'en' ? 'THETIA · Perfumes' : 'THETIA · عطور' }, [lang])
  return <div className={`t-site is-${lang}`} dir={dir} lang={lang}>
    {site[lang].announcement && <div className="t-site-notice">{site[lang].announcement}</div>}
    <Header menu={menu} setMenu={setMenu} isHome={pathname === '/' || /^\/en\/?$/i.test(pathname)} />
    <main className="t-main">{catalog.status === 'loading' ? <p className="t-section" role="status">{t('loading')}</p> : catalog.status === 'error' && !catalog.stale ? <section className="t-section" role="alert"><p>{lang === 'en' ? 'Could not load products from the server.' : 'تعذّر تحميل المنتجات من الخادم.'}</p><button className="t-btn" type="button" onClick={() => void catalog.retry()}>{lang === 'en' ? 'Retry' : 'إعادة المحاولة'}</button></section> : <>{catalog.stale && <p className="t-section" role="alert">{lang === 'en' ? 'Showing previously loaded products. Data may be outdated.' : 'تُعرض بيانات سبق تحميلها وقد تكون قديمة.'} <button type="button" onClick={() => void catalog.retry()}>{lang === 'en' ? 'Retry' : 'إعادة المحاولة'}</button></p>}{catalogSource === 'api' && catalog.status === 'ready' && catalog.items.length === 0 && <p className="t-section" role="status">{lang === 'en' ? 'No published products are available on the server yet.' : 'لا توجد منتجات منشورة على الخادم بعد.'}</p>}<Outlet /></>}</main>
    <footer className={showChristmasFooter ? 't-footer t-footer-christmas' : 't-footer'}>
      <img src={LOGO} alt="THETIA" className="t-footer-logo" width={1312} height={308} />
      <p className="t-footer-made">{t('madeIn')}</p>
      <p>{t('thanks')}</p>
      <nav><Link to={to('/shop')}>{t('shop')}</Link><Link to={to('/choose')}>{t('choose')}</Link><Link to={to('/refill')}>{t('refillBar')}</Link><Link to={to('/wishlist')}>{t('wishlist')}</Link><Link to={to('/story')}>{t('story')}</Link><Link to={to('/contact')}>{t('contact')}</Link><Link to={to('/account')}>{t('account')}</Link></nav>
      <a className="t-footer-ig" href={brand.instagram.url} target="_blank" rel="noreferrer"><Instagram size={16} /> <bdi dir="ltr">{brand.instagram.handle}</bdi></a>
      <p className="t-muted" dir="ltr">{brand.emails[0]} · {brand.phone}</p>
      {showChristmasFooter && <div className="t-footer-decorations" aria-hidden="true">
        <img className="t-footer-bears" src="/seasonal/polar-bears.png" alt="" width={1254} height={1254} loading="lazy" />
        <img className="t-footer-tree" src="/seasonal/tree.png" alt="" width={1024} height={1536} loading="lazy" />
      </div>}
    </footer>
    <Drawer />
  </div>
}

export default function Layout() {
  const site = useStorefront()
  return <SiteContext.Provider value={site}><BagProvider><WishProvider><Shell /></WishProvider></BagProvider></SiteContext.Provider>
}
