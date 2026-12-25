import type { Answer, AnswerValue } from '@church-cards/server/actions'
import { Lock } from 'lucide-react-native'
import { useState } from 'react'
import { Linking } from 'react-native'
import { day, isoDay, toggle, toNumber } from '../lib/format'
import { Chip, DateField, Field, Label, Link, Notice, Row, Stack, T, Toggle, color } from '../ui'

const links: Partial<Record<Answer['type'], string>> = { phone: 'tel:', email: 'mailto:' }

/** Noon keeps the day the same in every time zone. Null when it is not a date, as after a text field became a date. */
function noonOn(value: AnswerValue) {
  const date = new Date(`${String(value)}T12:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** An answer in words. */
function textOf({ type, value }: Pick<Answer, 'type' | 'value'>) {
  if (type === 'checkbox') return value ? 'Yes' : 'No'
  const date = type === 'date' && noonOn(value)
  if (date) return day(date)
  return Array.isArray(value) ? value.join(', ') : String(value ?? '')
}

/** An answer to read. Phone numbers and emails can be tapped. */
export function AnswerText({ answer }: { answer: Answer }) {
  const text = textOf(answer)
  const link = links[answer.type]
  return (
    <>
      <Row gap={6}>
        <T as="small">{answer.name}</T>
        {answer.visibleTo.length === 1 && (
          <>
            <Lock size={14} color={color.soft} />
            <T as="small">Only the pastor</T>
          </>
        )}
      </Row>
      {link ? (
        <Link title={text} onPress={() => void Linking.openURL(link + text)} style={{ minHeight: 32 }} />
      ) : (
        <T weight={500}>{text}</T>
      )}
    </>
  )
}

type InputProps = {
  question: Pick<Answer, 'name' | 'options' | 'type'>
  value: AnswerValue
  onChange: (value: AnswerValue) => void
  /** Passes text on as it is typed, for forms with their own Save button. */
  live?: boolean
}

/** The right control for a field's kind of answer. */
export function AnswerInput(props: InputProps) {
  const { type } = props.question
  if (type === 'checkbox' || type === 'choice' || type === 'multi_choice' || type === 'date') {
    return <TapAnswer {...props} />
  }
  return type === 'number' ? <NumberAnswer {...props} /> : <TextAnswer {...props} />
}

/** Taps show at once, so a second quick tap builds on the first. */
function TapAnswer({ question: { name, type, options }, value: saved, onChange }: InputProps) {
  const [tapped, setTapped] = useState<{ value: AnswerValue }>()
  const value = tapped ? tapped.value : saved
  const tap = (next: AnswerValue) => {
    setTapped({ value: next })
    onChange(next)
  }
  if (type === 'checkbox') return <Toggle title={name} on={value === true} onChange={tap} />
  if (type === 'date') return <DateAnswer name={name} value={value} onChange={tap} />
  const chosen = Array.isArray(value) ? value : []
  const isOn = (option: string) => (type === 'choice' ? value === option : chosen.includes(option))
  const pick = (option: string) => {
    if (type === 'multi_choice') tap(toggle(chosen, option))
    else tap(isOn(option) ? null : option)
  }
  return (
    <Label title={name}>
      <Row wrap gap={8}>
        {options.map((option) => (
          <Chip key={option} title={option} on={isOn(option)} onPress={() => pick(option)} />
        ))}
      </Row>
    </Label>
  )
}

type DateAnswerProps = { name: string; value: AnswerValue; onChange: (value: string | null) => void }

function DateAnswer({ name, value, onChange }: DateAnswerProps) {
  const date = noonOn(value)
  return date ? (
    <Row style={{ alignItems: 'flex-end' }}>
      <DateField title={name} mode="date" value={date} onChange={(next) => onChange(isoDay(next))} />
      <Chip title="Clear" onPress={() => onChange(null)} />
    </Row>
  ) : (
    <Label title={name}>
      <Chip title="Pick a date" style={{ backgroundColor: color.tint }} onPress={() => onChange(isoDay(new Date()))} />
    </Label>
  )
}

function NumberAnswer({ question: { name }, value, onChange }: InputProps) {
  const [invalid, setInvalid] = useState(false)
  return (
    <Stack gap={4}>
      <Field
        title={name}
        value={String(value ?? '')}
        inputMode="decimal"
        onSave={(typed) => {
          const number = toNumber(typed)
          const isWrong = !!typed.trim() && number === null
          setInvalid(isWrong)
          if (!isWrong) onChange(number)
        }}
      />
      {invalid && <Notice>That was not a number, so it was not saved.</Notice>}
    </Stack>
  )
}

const keyboards: Partial<Record<Answer['type'], 'email' | 'tel'>> = { phone: 'tel', email: 'email' }

const TextAnswer = ({ question: { name, type }, value, onChange, live }: InputProps) => (
  <Field
    title={name}
    value={String(value ?? '')}
    multiline={type === 'long_text'}
    inputMode={keyboards[type] ?? 'text'}
    {...(live
      ? { onChangeText: (typed: string) => onChange(typed || null) }
      : { onSave: (typed: string) => onChange(typed.trim() || null) })}
  />
)
