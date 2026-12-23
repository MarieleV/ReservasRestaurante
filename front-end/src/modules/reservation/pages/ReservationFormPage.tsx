import { useRef, useState, type FormEvent } from 'react'
import { errorsByField } from '@/shared/api/http'
import { ErrorMessage, Field, Input, inputCls, useFieldError } from '@/shared/components/form'
import { LoadError } from '@/shared/components/listing'
import { TableSetting } from '@/shared/components/TableSetting'
import { useToast } from '@/shared/components/toastContext'
import { Button } from '@/shared/components/ui'
import { MAX_GUESTS } from '@/shared/constants'
import type { Reservation } from '@/shared/types'
import { focusFirstInvalid, formatLongDate, todayStr } from '@/shared/utils'
import { useAvailability, useCreateReservation, useEditReservation, type Slot } from '../api'
import { GuestPicker } from '../components/GuestPicker'
import { TimePicker } from '../components/TimePicker'

type FieldName = 'date' | 'time' | 'guests' | 'notes'
type FieldErrors = Partial<Record<FieldName, string>>

/** Os campos da API e onde o motivo aparece. Lotação e reserva no mesmo dia vêm em `dataHora`. */
const API_FIELDS: Record<string, FieldName> = {
  dataHora: 'time',
  numeroPessoas: 'guests',
  observacoes: 'notes',
}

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
  const [errors, setErrors] = useState<FieldErrors>({})
  const [general, setGeneral] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const availability = useAvailability(date)
  const create = useCreateReservation()
  const edit = useEditReservation()
  const notify = useToast()
  const notesError = useFieldError(errors.notes)

  // Só horários com vaga. Na edição, o horário atual continua na lista: a própria reserva ocupa a vaga dele.
  const isCurrent = (slot: Slot) => initial?.date === date && initial.time === slot.time
  const slots = (availability.data ?? []).filter(slot => slot.available > 0 || isCurrent(slot))
  const selected = slots.find(slot => slot.time === time)
  const saving = create.isPending || edit.isPending

  const clear = (...fields: FieldName[]) => {
    setErrors(prev => ({ ...prev, ...Object.fromEntries(fields.map(f => [f, undefined])) }))
    setGeneral('')
  }

  const show = (fieldErrors: FieldErrors, message = '') => {
    setErrors(fieldErrors)
    setGeneral(message)
    focusFirstInvalid(formRef.current)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid: FieldErrors = {}
    if (!date) invalid.date = 'Escolha a data.'
    else if (!selected) invalid.time = 'Escolha um horário com vaga.'
    if (!Number.isInteger(guests) || guests < 1 || guests > MAX_GUESTS)
      invalid.guests = `A mesa é para 1 a ${MAX_GUESTS} pessoas.`
    if (Object.keys(invalid).length > 0 || !selected) return show(invalid)

    const change = { guests, notes, instant: selected.instant }
    try {
      if (initial) {
        await edit.mutateAsync({ id: initial.id, change })
        notify('Reserva alterada.')
      } else {
        await create.mutateAsync(change)
        notify(`Mesa reservada para ${formatLongDate(date)}, às ${selected.time}.`)
      }
      onSaved()
    } catch (failure) {
      const { fields, general } = errorsByField(failure, API_FIELDS)
      show(fields, general)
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
          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
            <div className="grid sm:grid-cols-2 gap-6 items-start">
              <Input
                label="Data"
                type="date"
                value={date}
                min={todayStr()}
                error={errors.date}
                onChange={e => {
                  setDate(e.target.value)
                  clear('date', 'time')
                }}
              />
              <GuestPicker
                value={guests}
                error={errors.guests}
                onChange={value => {
                  setGuests(value)
                  clear('guests')
                }}
              />
            </div>
            <TimeSection
              date={date}
              loading={availability.isPending}
              loadError={availability.error}
              onRetry={() => void availability.refetch()}
              anyOpen={(availability.data ?? []).length > 0}
              slots={slots}
              value={time}
              error={errors.time}
              onChange={t => {
                setTime(t)
                clear('time')
              }}
            />
            <Field label="Observações (opcional)" error={errors.notes} errorId={notesError.errorId}>
              <textarea
                className={`${inputCls} block min-h-24 py-3 resize-none`}
                value={notes}
                maxLength={500}
                {...notesError.a11y}
                onChange={e => {
                  setNotes(e.target.value)
                  clear('notes')
                }}
                placeholder="Alergias, aniversário, cadeira de bebê"
              />
            </Field>
            <ErrorMessage>{general}</ErrorMessage>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={saving}>
                {saving ? 'Salvando…' : initial ? 'Salvar alterações' : 'Reservar mesa'}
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
  loadError: unknown
  onRetry: () => void
  /** O restaurante abre no dia, mesmo que lotado. */
  anyOpen: boolean
  slots: Slot[]
  value: string
  /** Por que o horário foi recusado, por aqui ou pela API. */
  error?: string
  onChange: (time: string) => void
}

/** Os horários com vaga na data escolhida, ou por que não há nenhum. */
function TimeSection({ date, loading, loadError, onRetry, anyOpen, slots, value, error, onChange }: TimeSectionProps) {
  const body = () => {
    if (!date) return <p className="text-ink/80">Escolha a data para ver os horários com vaga.</p>
    if (loadError) return <LoadError error={loadError} onRetry={onRetry} />
    if (loading)
      return (
        <p role="status" className="text-ink/80">
          Procurando horários com vaga…
        </p>
      )
    if (!anyOpen)
      return (
        <p className="font-medium">Não há horários para reservar nesse dia. O restaurante abre de segunda a sexta.</p>
      )
    if (slots.length === 0) return <p className="font-medium">Todos os horários desse dia estão lotados.</p>
    return <TimePicker slots={slots} value={value} onChange={onChange} />
  }

  return (
    <div className="space-y-3">
      {body()}
      {/* Fica fora da lista de horários: quando o horário escolhido lota, ele some, e o motivo continua. */}
      <ErrorMessage>{error ?? ''}</ErrorMessage>
    </div>
  )
}
