import { useState, type FormEvent } from 'react'
import { ErrorMessage, Field, Input, inputCls } from '@/shared/components/form'
import { TableSetting } from '@/shared/components/TableSetting'
import { Button } from '@/shared/components/ui'
import type { ActionError, ReservationInput } from '@/shared/types'
import { formatLongDate, todayStr } from '@/shared/utils'
import { GuestPicker } from '../components/GuestPicker'
import { TimePicker } from '../components/TimePicker'

interface ReservationFormPageProps {
  /** Reserva em edição. Sem ela, o formulário cria uma nova. */
  initial?: ReservationInput
  onSubmit: (data: ReservationInput) => ActionError
  onBack: () => void
}

export function ReservationFormPage({ initial, onSubmit, onBack }: ReservationFormPageProps) {
  const [date, setDate] = useState(initial?.date ?? '')
  const [time, setTime] = useState(initial?.time ?? '19:00')
  const [guests, setGuests] = useState(initial?.guests ?? 2)
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(onSubmit({ date, time, guests, notes }) ?? '')
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[1fr_1.15fr]">
      <header className="bg-caramel px-5 sm:px-8 lg:px-12 py-3 lg:py-12 flex lg:flex-col items-center lg:items-start justify-between gap-4 lg:h-screen sticky top-0 z-10">
        <div aria-live="polite">
          <p className="text-3xl sm:text-4xl lg:text-6xl font-extrabold tracking-tight leading-none">
            Mesa para{' '}
            <span key={guests} className="inline-block animate-count">
              {guests || '…'}
            </span>
          </p>
          <p className="mt-2 lg:mt-4 text-base lg:text-2xl font-medium">
            {date ? `${formatLongDate(date)}, às ${time}` : 'Escolha a data'}
          </p>
        </div>
        <TableSetting
          guests={guests}
          className="shared-table size-20 sm:size-24 shrink-0 lg:size-[min(38vw,62vh)] lg:m-auto"
        />
      </header>

      <main className="px-5 sm:px-8 lg:px-16 py-8 lg:py-12">
        <div className="max-w-xl">
          <h1 className="text-4xl font-bold tracking-tight mb-7">{initial ? 'Editar reserva' : 'Reservar mesa'}</h1>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid sm:grid-cols-2 gap-6">
              <Input
                label="Data"
                type="date"
                value={date}
                min={todayStr()}
                onChange={e => {
                  setDate(e.target.value)
                  setError('')
                }}
                required
              />
              <GuestPicker value={guests} onChange={setGuests} />
            </div>
            <TimePicker
              value={time}
              onChange={t => {
                setTime(t)
                setError('')
              }}
            />
            <Field label="Observações (opcional)">
              <textarea
                className={`${inputCls} block min-h-24 py-3 resize-none`}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Alergias, aniversário, cadeira de bebê"
              />
            </Field>
            <ErrorMessage>{error}</ErrorMessage>
            <div className="flex flex-wrap gap-3">
              <Button type="submit">{initial ? 'Salvar alterações' : 'Reservar mesa'}</Button>
              <Button variant="secondary" onClick={onBack}>
                Voltar
              </Button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
