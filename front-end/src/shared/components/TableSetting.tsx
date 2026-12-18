import { useState } from 'react'
import { MAX_GUESTS } from '@/shared/constants'
import { Dish } from './Dish'

const SEAT = 96
const ROUND_TABLE_MAX = 8
const EDGE = 48
const VIEW = 350

interface Seat {
  x: number
  y: number
  angle: number
}

/** Até 8 pessoas a mesa é redonda; acima disso, comprida, com lugares dos dois lados. */
function layout(guests: number): { width: number; height: number; radius: number; seats: Seat[] } {
  if (guests <= ROUND_TABLE_MAX) {
    const distance = Math.max(66, (guests * SEAT) / (2 * Math.PI))
    const size = (distance + EDGE) * 2
    const seats = Array.from({ length: guests }, (_, i) => {
      const angle = (360 / guests) * i
      const rad = (angle * Math.PI) / 180
      return { x: -Math.sin(rad) * distance, y: Math.cos(rad) * distance, angle }
    })
    return { width: size, height: size, radius: size / 2, seats }
  }

  const bottom = Math.ceil(guests / 2)
  const row = (count: number, y: number, angle: number): Seat[] =>
    Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * SEAT, y, angle }))
  return {
    width: bottom * SEAT + 24,
    height: 232,
    radius: 36,
    // Mesmo sentido da mesa redonda, para os pratos não se cruzarem quando ela muda de forma.
    seats: [...row(bottom, 66, 0).reverse(), ...row(guests - bottom, -66, 180)],
  }
}

const glide = 'transition-all duration-500 ease-out'

interface TableSettingProps {
  guests: number
  /** Serve os pratos um a um quando a mesa aparece. */
  staggered?: boolean
  className?: string
}

/**
 * Mesa vista de cima, com um prato por pessoa.
 * Quando `guests` muda, a mesa cresce, os lugares se ajeitam e o prato novo é servido.
 */
export function TableSetting({ guests, staggered, className = '' }: TableSettingProps) {
  const count = Math.min(MAX_GUESTS, Math.max(1, Math.trunc(guests) || 1))
  const [initialCount] = useState(count)
  const { width, height, radius, seats } = layout(count)
  const scale = Math.min(1, VIEW / width)

  return (
    <svg
      aria-hidden="true"
      viewBox={`${-VIEW / 2} ${-VIEW / 2} ${VIEW} ${VIEW}`}
      className={`overflow-visible ${className}`}
    >
      <g className={glide} style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        <rect
          className={`fill-carmine ${glide}`}
          style={{ x: -width / 2, y: -height / 2, width, height, rx: radius }}
        />
        {seats.map((s, i) => {
          const delay = staggered ? 350 + i * 110 : 0
          // Sem `staggered`, a mesa já chega servida: só os lugares novos são animados.
          const animated = staggered || i >= initialCount
          return (
            <g
              key={i}
              className={glide}
              style={{ transform: `translate(${s.x}px, ${s.y}px) rotate(${s.angle}deg)`, transformOrigin: '0 0' }}
            >
              <g
                className={animated ? 'animate-place' : undefined}
                style={{ transformOrigin: '0 0', animationDelay: `${delay}ms` }}
              >
                <circle r="28" fill="white" />
                <circle r="22" fill="none" stroke="var(--color-ink)" strokeOpacity="0.12" strokeWidth="1.5" />
                <g stroke="white" strokeWidth="2" strokeLinecap="round" fill="none">
                  <path d="M-37 18V-4M-41 -18v8q0 6 4 6t4 -6v-8M-37 -18v12" />
                  <path d="M37 18V-18q5 6 4 18h-4" />
                </g>
              </g>
              <g
                className={animated ? 'animate-serve' : undefined}
                style={{ transformOrigin: '0 0', animationDelay: `${delay + 180}ms` }}
              >
                <Dish index={i} />
              </g>
            </g>
          )
        })}
      </g>
    </svg>
  )
}
