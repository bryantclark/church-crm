import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { Platform } from 'react-native'
import { day, time } from '../lib/format'
import { Tap } from './buttons'
import { Label, inputStyle } from './inputs'
import { T } from './text'

export type DateFieldProps = { title: string; mode: 'date' | 'time'; value: Date; onChange: (value: Date) => void }

export function DateField({ title, mode, value, onChange }: DateFieldProps) {
  const change = (_: unknown, next: Date) => onChange(next)
  return (
    <Label title={title} style={{ flex: 1 }}>
      {Platform.OS === 'ios' ? (
        <DateTimePicker mode={mode} value={value} onValueChange={change} style={{ alignSelf: 'flex-start' }} />
      ) : (
        <Tap onPress={() => DateTimePickerAndroid.open({ mode, value, onValueChange: change })} style={inputStyle}>
          <T>{(mode === 'date' ? day : time)(value)}</T>
        </Tap>
      )}
    </Label>
  )
}
