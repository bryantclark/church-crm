import { Check, ChevronDown, X } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IconButton, pressed, Tap } from './buttons'
import { Label, inputStyle } from './inputs'
import { Grow, Row } from './layout'
import { Item } from './lists'
import { T } from './text'
import { color, useWide } from './theme'

/** Slides up on a phone and sits in the middle on a computer. */
export function Sheet({
  title,
  open,
  onClose,
  children,
}: {
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  const wide = useWide()
  const { bottom, top } = useSafeAreaInsets()
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={sheet.back}>
        <View
          style={[
            sheet.room,
            { paddingTop: top + 10, paddingBottom: bottom + 10 },
            wide && { justifyContent: 'center' },
          ]}
        >
          <Pressable aria-label="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
          <View role="dialog" aria-label={title} style={sheet.body}>
            <Row style={{ paddingLeft: 20, paddingRight: 10, paddingVertical: 12 }}>
              <Grow>
                <T as="h2">{title}</T>
              </Grow>
              <IconButton icon={X} label="Close" onPress={onClose} />
            </Row>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

type Option<V> = { value: V; name: string; about?: string }

/** What a list of choices can stand for. */
type Value = string | number | null

export const Options = <V extends Value>({
  options,
  value,
  onPick,
}: {
  options: Option<V>[]
  value?: V
  onPick: (value: V) => void
}) =>
  options.map((option, index) => (
    <Item
      key={option.value}
      first={index === 0}
      {...pressed(option.value === value)}
      onPress={() => onPick(option.value)}
    >
      <Grow>
        <T weight={500}>{option.name}</T>
        {option.about && <T as="small">{option.about}</T>}
      </Grow>
      {option.value === value && <Check size={20} color={color.blue} />}
    </Item>
  ))

export function Select<V extends Value>({
  title,
  options,
  value,
  onChange,
  placeholder = 'Choose',
}: {
  title: string
  options: Option<V>[]
  value: V
  onChange: (value: V) => void
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const chosen = options.find((option) => option.value === value)?.name
  return (
    <Label title={title}>
      <Tap
        aria-label={`${title}: ${chosen ?? placeholder}`}
        onPress={() => setOpen(true)}
        style={[inputStyle, { flexDirection: 'row', alignItems: 'center' }]}
      >
        <Grow>
          <T tone={chosen ? color.ink : color.soft}>{chosen ?? placeholder}</T>
        </Grow>
        <ChevronDown size={20} color={color.faint} />
      </Tap>
      <Sheet title={title} open={open} onClose={() => setOpen(false)}>
        <Options
          options={options}
          value={value}
          onPick={(next) => {
            setOpen(false)
            onChange(next)
          }}
        />
      </Sheet>
    </Label>
  )
}

const sheet = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(15, 45, 90, .28)' },
  room: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  body: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '100%',
    borderRadius: 32,
    backgroundColor: '#f5f9fe',
    overflow: 'hidden',
  },
})
