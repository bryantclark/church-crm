import { Search } from 'lucide-react-native'
import { useEffect, useEffectEvent, useId, useState, type ReactNode } from 'react'
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import { Stack } from './layout'
import { fonts, T } from './text'
import { color } from './theme'

export const Label = ({
  title,
  children,
  style,
}: {
  title: string
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) => (
  <Stack gap={7} style={style}>
    <T as="small" weight={500}>
      {title}
    </T>
    {children}
  </Stack>
)

/**
 * A labelled text box. With `onSave` it keeps its own draft and saves when the user leaves it.
 * The draft stays until the saved value changes, so nothing typed is lost when saving fails.
 */
export function Field({
  title,
  value,
  onSave,
  onChangeText,
  style,
  ...props
}: TextInputProps & { title: string; onSave?: (value: string) => void }) {
  const [draft, setDraft] = useState<{ text: string; replaces?: string }>()
  const id = useId()
  const isCurrent = draft && (draft.replaces === undefined || draft.replaces === value)
  const save = () => {
    if (isCurrent && draft.text !== value) onSave?.(draft.text)
  }
  // On a phone, tapping a button can close the box without leaving it first. This also retries what failed to save.
  const saveOnClose = useEffectEvent(save)
  useEffect(() => () => saveOnClose(), [])
  return (
    <Label title={title} style={style}>
      <TextInput
        id={id}
        aria-label={title}
        placeholderTextColor={color.faint}
        value={isCurrent ? draft.text : value}
        onChangeText={onSave ? (text) => setDraft({ text }) : onChangeText}
        onBlur={() => {
          save()
          if (isCurrent) setDraft({ text: draft.text, replaces: value })
        }}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 84, textAlignVertical: 'top' }]}
      />
    </Label>
  )
}

export const SearchBox = ({ label, style, ...props }: TextInputProps & { label: string }) => (
  <View style={[{ flex: 1, justifyContent: 'center' }, style]}>
    <TextInput
      inputMode="search"
      autoCorrect={false}
      aria-label={label}
      placeholder={label}
      placeholderTextColor={color.soft}
      {...props}
      style={[styles.input, { borderRadius: 999, paddingLeft: 46 }]}
    />
    <View style={{ position: 'absolute', left: 16, pointerEvents: 'none' }}>
      <Search size={20} color={color.soft} />
    </View>
  </View>
)

const styles = StyleSheet.create({
  input: {
    fontFamily: fonts[400],
    fontSize: 16,
    color: color.ink,
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(18, 64, 127, .16)',
    backgroundColor: 'rgba(255, 255, 255, .82)',
    outlineColor: color.blue,
    width: '100%',
  },
})

export const inputStyle = styles.input
