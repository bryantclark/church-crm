import type { Answer } from '@church-cards/server/actions'
import { Lock } from 'lucide-react-native'
import { useState } from 'react'
import { Linking } from 'react-native'
import type { Json } from '../lib/api'
import { day, toggle, toNumber } from '../lib/format'
import { Chip, DateField, Field, Label, Link, Notice, Row, Stack, T, Toggle, color } from '../ui'

export type AnswerRow = Json<Answer>
type Question = Pick<AnswerRow, 'name' | 'type' | 'options'>

const links = { phone: 'tel:', email: 'mailto:' } as Record<string, string>

/** An answer to read. Phone numbers and emails can be tapped. */
export function AnswerText({ answer: { name, type, value, visibleTo } }: { answer: AnswerRow }) {
  const text =
    type === 'checkbox'
      ? value
        ? 'Yes'
        : 'No'
      : type === 'date'
        ? day(`${value}T12:00`)
        : Array.isArray(value)
          ? value.join(', ')
          : String(value)
  const link = links[type]
  return (
    <>
      <Row gap={6}>
        <T as="small">{name}</T>
        {visibleTo.length === 1 && (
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

/** The right control for a field's kind of answer. With `live`, text is passed on as it is typed, for forms with their own Save button. */
export function AnswerInput({
  question: { name, type, options },
  value: saved,
  onChange,
  live,
}: {
  question: Question
  value: unknown
  onChange: (value: unknown) => void
  live?: boolean
}) {
  // Taps show at once, so a second quick tap builds on the first.
  const [tapped, setTapped] = useState<{ value: unknown }>()
  const [invalid, setInvalid] = useState(false)
  const value = tapped ? tapped.value : saved
  const tap = (next: unknown) => {
    setTapped({ value: next })
    onChange(next)
  }
  if (type === 'checkbox') return <Toggle title={name} on={value === true} onChange={tap} />
  if (type === 'choice' || type === 'multi_choice') {
    const chosen = Array.isArray(value) ? value : []
    return (
      <Label title={name}>
        <Row wrap gap={8}>
          {options.map((option) =>
            type === 'choice' ? (
              <Chip
                key={option}
                title={option}
                on={value === option}
                onPress={() => tap(value === option ? null : option)}
              />
            ) : (
              <Chip
                key={option}
                title={option}
                on={chosen.includes(option)}
                onPress={() => tap(toggle(chosen, option))}
              />
            ),
          )}
        </Row>
      </Label>
    )
  }
  if (type === 'date' && value)
    return (
      <Row style={{ alignItems: 'flex-end' }}>
        <DateField
          title={name}
          mode="date"
          value={new Date(`${value}T12:00`)}
          onChange={(date) => tap(date.toLocaleDateString('en-CA'))}
        />
        <Chip title="Clear" onPress={() => tap(null)} />
      </Row>
    )
  if (type === 'date')
    return (
      <Label title={name}>
        <Chip title="Pick a date" onPress={() => tap(new Date().toLocaleDateString('en-CA'))} />
      </Label>
    )

  const text = saved === null || saved === undefined ? '' : String(saved)
  if (type === 'number')
    return (
      <Stack gap={4}>
        <Field
          title={name}
          value={text}
          inputMode="decimal"
          onSave={(typed) => {
            const number = toNumber(typed)
            setInvalid(!!typed.trim() && number === null)
            if (number !== null || !typed.trim()) onChange(number)
          }}
        />
        {invalid && <Notice>That was not a number, so it was not saved.</Notice>}
      </Stack>
    )
  return (
    <Field
      title={name}
      value={text}
      multiline={type === 'long_text'}
      inputMode={type === 'phone' ? 'tel' : type === 'email' ? 'email' : 'text'}
      {...(live
        ? { onChangeText: (typed: string) => onChange(typed || null) }
        : { onSave: (typed: string) => onChange(typed.trim() || null) })}
    />
  )
}
