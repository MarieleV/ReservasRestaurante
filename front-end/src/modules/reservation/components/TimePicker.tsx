import { labelCls } from '@/shared/components/form'
import { DINNER_TIMES, LUNCH_TIMES } from '@/shared/constants'

const SERVICES = [
  { label: 'Almoço', times: LUNCH_TIMES },
  { label: 'Jantar', times: DINNER_TIMES },
]

export function TimePicker({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  return (
    <div className="space-y-5">
      {SERVICES.map(service => (
        <fieldset key={service.label}>
          <legend className={labelCls}>{service.label}</legend>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {service.times.map(time => (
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
