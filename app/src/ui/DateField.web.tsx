import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { Label, styles } from './basics'
import type { DateFieldProps } from './DateField'

const two = (n: number) => String(n).padStart(2, '0')

export function DateField({ title, mode, value, onChange }: DateFieldProps) {
  // Browsers report a year after its first digit, so what is typed stays here until it makes sense.
  const [draft, setDraft] = useState<string>()
  const text =
    mode === 'date'
      ? `${value.getFullYear()}-${two(value.getMonth() + 1)}-${two(value.getDate())}`
      : `${two(value.getHours())}:${two(value.getMinutes())}`
  const change = (entered: string) => {
    setDraft(entered)
    const next = new Date(value)
    const [a = 0, b = 0, c = 0] = entered.split(/[-:]/).map(Number)
    if (!entered || (mode === 'date' && a < 1850)) return
    if (mode === 'date') next.setFullYear(a, b - 1, c)
    else next.setHours(a, b, 0, 0)
    onChange(next)
  }
  const { paddingHorizontal, paddingVertical, ...look } = StyleSheet.flatten(styles.input)!
  return (
    <Label title={title} style={{ flex: 1 }}>
      <input
        type={mode}
        aria-label={title}
        value={draft ?? text}
        onChange={(event) => change(event.target.value)}
        onBlur={() => setDraft(undefined)}
        style={{
          ...look,
          padding: `${paddingVertical}px ${paddingHorizontal}px`,
          borderStyle: 'solid',
          boxSizing: 'border-box',
        }}
      />
    </Label>
  )
}
