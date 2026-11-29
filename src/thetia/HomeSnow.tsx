import { useEffect, useRef, type CSSProperties } from 'react'
import './homeSnow.css'

const showHomeSnow = true
// The first ten lanes span the viewport on mobile. The rest fill the gaps on desktop.
const lanes = [3, 51, 20, 73, 12, 60, 29, 82, 42, 95, 7, 56, 16, 77, 25, 64, 34, 86, 38, 69, 47, 90]
const sizes = [12, 18, 9, 14, 11, 16, 22, 8]

export default function HomeSnow() {
  const layer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = layer.current
    if (!element) return
    const updateVisibility = () => {
      element.dataset.paused = String(document.hidden)
    }
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  if (!showHomeSnow) return null

  return <div ref={layer} className="t-home-snow" aria-hidden="true">
    {lanes.map((left, index) => (
      <span key={left} className="t-home-snow-flake" style={{
        left: `${left}%`,
        '--flake-size': `${sizes[index % sizes.length]}px`,
        '--fall-duration': `${19 + (index * 7) % 15}s`,
        '--fall-delay': `-${1 + (index * 11) % 26}s`,
        '--fall-drift': `${index % 2 === 0 ? 21 : -17}px`,
        '--fall-turn': `${index % 2 === 0 ? 50 : -45}deg`,
        '--flake-opacity': 0.38 + (index % 3) * 0.08,
      } as CSSProperties} />
    ))}
  </div>
}
