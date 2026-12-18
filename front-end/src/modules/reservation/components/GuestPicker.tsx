import { useId } from 'react'
import { Minus, Plus } from 'lucide-react'
import { inputCls, labelCls } from '@/shared/components/form'
import { MAX_GUESTS } from '@/shared/constants'

const stepCls =
  'size-12 shrink-0 grid place-items-center rounded-lg border border-ink/50 bg-white transition duration-150 active:scale-90 hover:border-ink disabled:opacity-40'

export function GuestPicker({ value, onChange }: { value: number; onChange: (guests: number) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={labelCls}>
        Pessoas
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label="Uma pessoa a menos"
          disabled={value <= 1}
          onClick={() => onChange(value - 1)}
          className={stepCls}
        >
          <Minus className="size-5" />
        </button>
        <div className="w-20">
          <input
            id={id}
            type="number"
            min={1}
            max={MAX_GUESTS}
            required
            value={value || ''}
            onChange={e => onChange(Number(e.target.value))}
            className={`${inputCls} text-center text-lg font-semibold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`}
          />
        </div>
        <button
          type="button"
          aria-label="Uma pessoa a mais"
          disabled={value >= MAX_GUESTS}
          onClick={() => onChange(value + 1)}
          className={stepCls}
        >
          <Plus className="size-5" />
        </button>
      </div>
    </div>
  )
}
