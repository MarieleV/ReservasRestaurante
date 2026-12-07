import { useState, type FormEvent } from 'react'
import { Calendar, Clock, Users } from 'lucide-react'
import { ErrorMessage, Field, Input, inputCls } from '@/shared/components/form'
import { FormPage } from '@/shared/components/FormPage'
import { Button } from '@/shared/components/ui'
import { DINNER_TIMES, LUNCH_TIMES } from '@/shared/constants'
import type { ActionError, ReservationInput } from '@/shared/types'
import { todayStr } from '@/shared/utils'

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
    <FormPage title={initial ? 'Editar Reserva' : 'Nova Reserva'} backLabel="Voltar" onBack={onBack}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Input label="Data" icon={Calendar} type="date" value={date} min={todayStr()} onChange={e => { setDate(e.target.value); setError('') }} required />
          <Field label="Horário" icon={Clock}>
            <select className={`${inputCls} pl-12 appearance-none`} value={time} onChange={e => { setTime(e.target.value); setError('') }}>
              <optgroup label="Almoço">{LUNCH_TIMES.map(t => <option key={t}>{t}</option>)}</optgroup>
              <optgroup label="Jantar">{DINNER_TIMES.map(t => <option key={t}>{t}</option>)}</optgroup>
            </select>
          </Field>
        </div>

        <Input label="Número de pessoas" icon={Users} type="number" min={1} max={20} value={guests} onChange={e => setGuests(Number(e.target.value))} required />

        <Field label={<>Observações <span className="normal-case text-xs font-normal text-ink/40 ml-1">(opcional)</span></>}>
          <textarea className={`${inputCls} resize-none h-24`} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Alergias, comemorações, preferências..." />
        </Field>

        <div className="text-xs text-brand/70 bg-brand/5 rounded-xl px-4 py-3 border border-brand/10 flex gap-3 items-center">
          <Clock className="w-5 h-5 flex-shrink-0" />
          <span>Segunda a Sexta<br />Almoço: 12h–14h30 · Jantar: 19h–22h</span>
        </div>

        <ErrorMessage>{error}</ErrorMessage>
        <div className="pt-2"><Button type="submit">{initial ? 'Salvar alterações' : 'Confirmar reserva'}</Button></div>
      </form>
    </FormPage>
  )
}
