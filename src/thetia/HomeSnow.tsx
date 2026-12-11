import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import './homeSnow.css'

const showHomeSnow = true
const desktopQuery = '(min-width: 768px)'
const mobileCount = 65
const desktopCount = 100
const between = (min: number, max: number) => min + Math.random() * (max - min)

function makeParticles() {
  return Array.from({ length: desktopCount }, (_, index) => {
    const circle = Math.floor((index + 1) * .55) > Math.floor(index * .55)
    return {
      id: index,
      circle,
      style: {
        left: `${between(0, 100)}%`,
        '--flake-size': `${circle ? between(3, 9) : between(10, 22)}px`,
        '--fall-duration': `${between(6, 15)}s`,
        '--fall-delay': `${between(-15, 0)}s`,
        opacity: between(.8, 1),
      } as CSSProperties,
    }
  })
}

export default function HomeSnow() {
  const layer = useRef<HTMLDivElement>(null)
  const [particles] = useState(makeParticles)
  const [desktop, setDesktop] = useState(() => window.matchMedia(desktopQuery).matches)

  useEffect(() => {
    const element = layer.current
    if (!element) return
    const updateVisibility = () => {
      element.dataset.paused = String(document.hidden)
    }
    const breakpoint = window.matchMedia(desktopQuery)
    const updateCount = () => setDesktop(breakpoint.matches)
    updateVisibility()
    updateCount()
    document.addEventListener('visibilitychange', updateVisibility)
    breakpoint.addEventListener('change', updateCount)
    return () => {
      document.removeEventListener('visibilitychange', updateVisibility)
      breakpoint.removeEventListener('change', updateCount)
    }
  }, [])

  if (!showHomeSnow) return null

  return createPortal(<div ref={layer} className="t-home-snow" aria-hidden="true">
    {particles.slice(0, desktop ? desktopCount : mobileCount).map(({ id, circle, style }) => (
      <svg key={id} className="t-home-snow-flake" style={style} viewBox="0 0 32 32" focusable="false">
        {circle ? <circle cx="16" cy="16" r="16" fill="#fff" /> :
          <g fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 2V30 M4 9L28 23 M4 23L28 9
                     M11 6L16 11L21 6 M11 26L16 21L21 26
                     M4 15L10 12L9 6 M23 26L22 20L28 17
                     M4 17L10 20L9 26 M23 6L22 12L28 15" />
          </g>}
      </svg>
    ))}
  </div>, document.body)
}
