import { labelCls } from '@/shared/components/form'
import type { Slot } from '../api'

/** O almoço vai até 14:30 e o jantar começa às 19:00: a hora separa os dois. */
const isLunch = (slot: Slot) => Number(slot.time.slice(0, 2)) < 17

interface TimePickerProps {
  /** Só os horários que podem ser escolhidos. */
  slots: Slot[]
  value: string
  onChange: (time: string) => void
}

export function TimePicker({ slots, value, onChange }: TimePickerProps) {
  const services = [
    { label: 'Almoço', slots: slots.filter(isLunch) },
    { label: 'Jantar', slots: slots.filter(s => !isLunch(s)) },
  ].filter(service => service.slots.length > 0)

  return (
    <div className="space-y-5">
      {services.map(service => (
        <fieldset key={service.label}>
          <legend className={labelCls}>{service.label}</legend>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {service.slots.map(({ time }) => (
              <label
                key={time}
                className="relative h-11 grid place-items-center rounded-lg border border-ink/50 bg-white font-medium cursor-pointer transition duration-150 active:scale-95 hover:border-ink has-checked:bg-carmine has-checked:text-white has-checked:border-carmine has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
              >
                <input
                  type="radio"
                  name="time"
                  value={time}
                  checked={value === time}
                  onChange={() => onChange(time)}
                  className="sr-only"
                />
                {time}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
