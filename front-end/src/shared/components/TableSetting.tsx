import { MAX_GUESTS } from '@/shared/constants'

const SEAT = 96
const ROUND_TABLE_MAX = 8
const EDGE = 48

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
    seats: [...row(bottom, 66, 0), ...row(guests - bottom, -66, 180)],
  }
}

interface TableSettingProps {
  guests: number
  /** Põe os pratos um a um quando a mesa aparece. */
  staggered?: boolean
  className?: string
}

/** Mesa vista de cima, com um prato por pessoa. A cor da mesa é a cor do texto. */
export function TableSetting({ guests, staggered, className = '' }: TableSettingProps) {
  const count = Math.min(MAX_GUESTS, Math.max(1, Math.trunc(guests) || 1))
  const { width, height, radius, seats } = layout(count)
  // O quadro mínimo é fixo: a mesa cresce conforme entram pessoas.
  const boxW = Math.max(350, width)
  const boxH = Math.max(350, height)

  return (
    <svg aria-hidden="true" viewBox={`${-boxW / 2} ${-boxH / 2} ${boxW} ${boxH}`} className={className}>
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={radius} fill="currentColor" />
      {seats.map((s, i) => (
        <g key={i} transform={`translate(${s.x} ${s.y}) rotate(${s.angle})`}>
          <g className="animate-place" style={staggered ? { animationDelay: `${200 + i * 90}ms` } : undefined}>
            <circle r="27" fill="white" />
            <circle r="18" fill="none" stroke="var(--color-plum)" strokeOpacity="0.18" strokeWidth="1.5" />
            <g stroke="white" strokeWidth="2" strokeLinecap="round" fill="none">
              <path d="M-36 18V-4M-40 -18v8q0 6 4 6t4 -6v-8M-36 -18v12" />
              <path d="M36 18V-18q5 6 4 18h-4" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  )
}
