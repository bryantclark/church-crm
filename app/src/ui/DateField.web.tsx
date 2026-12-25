import { StyleSheet } from 'react-native'
import { Label, styles } from './basics'
import type { DateFieldProps } from './DateField'

const two = (n: number) => String(n).padStart(2, '0')

export function DateField({ title, mode, value, onChange }: DateFieldProps) {
  const text = mode === 'date'
    ? `${value.getFullYear()}-${two(value.getMonth() + 1)}-${two(value.getDate())}`
    : `${two(value.getHours())}:${two(value.getMinutes())}`
  const change = (entered: string) => {
    if (!entered) return
    const next = new Date(value)
    const [a = 0, b = 0, c = 0] = entered.split(/[-:]/).map(Number)
    if (mode === 'date') next.setFullYear(a, b - 1, c)
    else next.setHours(a, b, 0, 0)
    onChange(next)
  }
  const { paddingHorizontal, paddingVertical, ...look } = StyleSheet.flatten(styles.input)!
  return (
    <Label title={title} style={{ flex: 1 }}>
      <input type={mode} aria-label={title} value={text} onChange={(event) => change(event.target.value)}
        style={{ ...look, padding: `${paddingVertical}px ${paddingHorizontal}px`, borderStyle: 'solid', boxSizing: 'border-box' }} />
    </Label>
  )
}
