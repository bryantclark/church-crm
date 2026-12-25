import type { Answer } from '@church-cards/server/actions'
import { Lock } from 'lucide-react-native'
import { Linking } from 'react-native'
import type { Json } from '../lib/api'
import { day, toggle } from '../lib/format'
import { Chip, DateField, Field, Label, Row, T, Tap, Toggle, color } from '../ui'

export type AnswerRow = Json<Answer>
type Question = Pick<AnswerRow, 'name' | 'type' | 'options'>

const links = { phone: 'tel:', email: 'mailto:' } as Record<string, string>

/** An answer to read. Phone numbers and emails can be tapped. */
export function AnswerText({ answer: { name, type, value, visibleTo } }: { answer: AnswerRow }) {
  const text = value === null ? 'Not filled in'
    : type === 'checkbox' ? (value ? 'Yes' : 'No')
    : type === 'date' ? day(`${value}T12:00`)
    : Array.isArray(value) ? value.join(', ') : String(value)
  const link = value !== null && links[type]
  return (
    <Tap disabled={!link} onPress={() => void Linking.openURL(link + text)} style={{ opacity: 1 }}>
      <Row gap={6}>
        <T as="small">{name}</T>
        {visibleTo.length === 1 && <><Lock size={14} color={color.soft} /><T as="small">Only the pastor</T></>}
      </Row>
      <T weight={500} tone={value === null ? color.faint : link ? color.blue : color.ink}>{text}</T>
    </Tap>
  )
}

const keyboards = { number: 'decimal', phone: 'tel', email: 'email' } as const

/** The right control for a field's kind of answer. */
export function AnswerInput({ question: { name, type, options }, value, onChange }: {
  question: Question; value: unknown; onChange: (value: unknown) => void
}) {
  if (type === 'checkbox') return <Toggle title={name} on={value === true} onChange={onChange} />
  if (type === 'choice' || type === 'multi_choice') {
    const chosen = Array.isArray(value) ? value : []
    return (
      <Label title={name}>
        <Row wrap gap={8}>
          {options.map((option) => type === 'choice'
            ? <Chip key={option} title={option} on={value === option} onPress={() => onChange(value === option ? null : option)} />
            : <Chip key={option} title={option} on={chosen.includes(option)} onPress={() => onChange(toggle(chosen, option))} />)}
        </Row>
      </Label>
    )
  }
  if (type === 'date' && value)
    return (
      <Row style={{ alignItems: 'flex-end' }}>
        <DateField title={name} mode="date" value={new Date(`${value}T12:00`)} onChange={(date) => onChange(date.toLocaleDateString('en-CA'))} />
        <Chip title="Clear" onPress={() => onChange(null)} />
      </Row>
    )
  if (type === 'date') return <Label title={name}><Chip title="Pick a date" onPress={() => onChange(new Date().toLocaleDateString('en-CA'))} /></Label>
  return (
    <Field title={name} value={value === null || value === undefined ? '' : String(value)} multiline={type === 'long_text'}
      inputMode={keyboards[type as keyof typeof keyboards] ?? 'text'}
      onSave={(text) => onChange(text.trim() === '' ? null : type === 'number' ? Number(text) : text.trim())} />
  )
}
