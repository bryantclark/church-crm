import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { Platform } from 'react-native'
import { day, time } from '../lib/format'
import { Label, T, Tap, styles } from './basics'

export type DateFieldProps = { title: string; mode: 'date' | 'time'; value: Date; onChange: (value: Date) => void }

export function DateField({ title, mode, value, onChange }: DateFieldProps) {
  const change = (_: unknown, next?: Date) => next && onChange(next)
  return (
    <Label title={title} style={{ flex: 1 }}>
      {Platform.OS === 'ios'
        ? <DateTimePicker mode={mode} value={value} onChange={change} style={{ alignSelf: 'flex-start' }} />
        : (
          <Tap onPress={() => DateTimePickerAndroid.open({ mode, value, onChange: change })} style={styles.input}>
            <T>{(mode === 'date' ? day : time)(value)}</T>
          </Tap>
        )}
    </Label>
  )
}
