import { useEffect, useRef, type CSSProperties } from 'react'
import './homeSnow.css'

const showHomeSnow = true
const lanes = [7, 79, 31, 91, 19, 55, 43, 67, 13, 85, 25, 95, 37, 61, 49, 73]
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
