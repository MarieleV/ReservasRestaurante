import { useState, type FormEvent } from 'react'
import { errorMessage } from '@/shared/api/http'
import { ErrorMessage, Field, Input, inputCls } from '@/shared/components/form'
import { TableSetting } from '@/shared/components/TableSetting'
import { Button } from '@/shared/components/ui'
import type { Reservation } from '@/shared/types'
import { formatLongDate, todayStr } from '@/shared/utils'
import { useAvailability, useCreateReservation, useEditReservation, type Slot } from '../api'
import { GuestPicker } from '../components/GuestPicker'
import { TimePicker } from '../components/TimePicker'

interface ReservationFormPageProps {
  /** Reserva em edição. Sem ela, o formulário cria uma nova. */
  initial?: Reservation
  onSaved: () => void
  onBack: () => void
}

export function ReservationFormPage({ initial, onSaved, onBack }: ReservationFormPageProps) {
  const [date, setDate] = useState(initial?.date ?? '')
  const [time, setTime] = useState(initial?.time ?? '')
  const [guests, setGuests] = useState(initial?.guests ?? 2)
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')
  const availability = useAvailability(date)
  const create = useCreateReservation()
  const edit = useEditReservation()

  // Só horários com vaga. Na edição, o horário atual continua na lista: a própria reserva ocupa a vaga dele.
  const isCurrent = (slot: Slot) => initial?.date === date && initial.time === slot.time
  const slots = (availability.data ?? []).filter(slot => slot.available > 0 || isCurrent(slot))
  const selected = slots.find(slot => slot.time === time)
  const saving = create.isPending || edit.isPending

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!selected) return setError('Escolha um horário com vaga.')
    const change = { guests, notes, instant: selected.instant }
    try {
      if (initial) await edit.mutateAsync({ id: initial.id, change })
      else await create.mutateAsync(change)
      onSaved()
    } catch (failure) {
      setError(errorMessage(failure))
    }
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
            {date ? `${formatLongDate(date)}${selected ? `, às ${selected.time}` : ''}` : 'Escolha a data'}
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
            <TimeSection
              date={date}
              loading={availability.isPending}
              loadError={availability.isError ? errorMessage(availability.error) : ''}
              anyOpen={(availability.data ?? []).length > 0}
              slots={slots}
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
              <Button type="submit" disabled={saving}>
                {initial ? 'Salvar alterações' : 'Reservar mesa'}
              </Button>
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

interface TimeSectionProps {
  date: string
  loading: boolean
  loadError: string
  /** O restaurante abre no dia, mesmo que lotado. */
  anyOpen: boolean
  slots: Slot[]
  value: string
  onChange: (time: string) => void
}

/** Os horários com vaga na data escolhida, ou por que não há nenhum. */
function TimeSection({ date, loading, loadError, anyOpen, slots, value, onChange }: TimeSectionProps) {
  if (!date) return <p className="text-ink/80">Escolha a data para ver os horários com vaga.</p>
  if (loading) return <p className="text-ink/80">Procurando horários com vaga…</p>
  if (loadError) return <ErrorMessage>{loadError}</ErrorMessage>
  if (!anyOpen)
    return (
      <p className="font-medium">Não há horários para reservar nesse dia. O restaurante abre de segunda a sexta.</p>
    )
  if (slots.length === 0) return <p className="font-medium">Todos os horários desse dia estão lotados.</p>
  return <TimePicker slots={slots} value={value} onChange={onChange} />
}
