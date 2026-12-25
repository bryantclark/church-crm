import type { Status } from '@church-cards/server/actions'
import { Check, ChevronRight, Search, type LucideIcon } from 'lucide-react-native'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewProps,
  type ViewStyle,
} from 'react-native'
import { initials, statusNames } from '../lib/format'
import { color, gradient, status as statusColors } from './theme'

const fonts = { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold' }
type Weight = keyof typeof fonts

const text = StyleSheet.create({
  h1: { fontSize: 32, lineHeight: 36, letterSpacing: -0.9 },
  h2: { fontSize: 21, lineHeight: 26, letterSpacing: -0.4 },
  h3: { fontSize: 15, lineHeight: 20, color: color.soft },
  name: { fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20, color: color.soft },
})
const weights: Record<keyof typeof text, Weight> = { h1: 700, h2: 600, h3: 600, name: 600, body: 400, small: 400 }

type TProps = TextProps & { as?: keyof typeof text; weight?: Weight; tone?: string; size?: number }

export const T = ({ as = 'body', weight = weights[as], tone, size, style, ...props }: TProps) => (
  <Text
    role={as === 'h1' || as === 'h2' || as === 'h3' ? 'heading' : undefined}
    {...props}
    style={
      [
        { color: color.ink },
        text[as],
        { fontFamily: fonts[weight] },
        tone && { color: tone },
        size && { fontSize: size, lineHeight: size * 1.2 },
        style,
      ] as StyleProp<TextStyle>
    }
  />
)

export const Row = ({ style, gap = 12, wrap, ...props }: ViewProps & { gap?: number; wrap?: boolean }) => (
  <View {...props} style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap && { flexWrap: 'wrap' }, style]} />
)

export const Stack = ({ style, gap = 14, ...props }: ViewProps & { gap?: number }) => (
  <View {...props} style={[{ gap }, style]} />
)

export const Grow = ({ style, ...props }: ViewProps) => <View {...props} style={[{ flex: 1, minWidth: 0 }, style]} />

export const Panel = ({ pad, style, ...props }: ViewProps & { pad?: boolean }) => (
  <View {...props} style={[styles.panel, pad && { padding: 20, gap: 14 }, style]} />
)

type TapProps = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode }

export const Tap = ({ style, disabled, ...props }: TapProps) => (
  <Pressable
    role="button"
    disabled={disabled}
    {...props}
    style={({ pressed }) => [style, pressed && { opacity: 0.65 }, disabled && { opacity: 0.45 }]}
  />
)

type ButtonProps = TapProps & {
  icon?: LucideIcon
  kind?: 'main' | 'plain' | 'stop' | 'danger'
  big?: boolean
  title: string
}

export function Button({ title, icon: Icon, kind = 'plain', big, style, ...props }: ButtonProps) {
  const tone = { main: color.white, stop: color.white, plain: color.deep, danger: color.danger }[kind]
  return (
    <Tap
      {...props}
      style={[
        styles.button,
        big && { minHeight: 56 },
        kind === 'main' && styles.main,
        kind === 'stop' && { backgroundColor: color.stop },
        style,
      ]}
    >
      {Icon && <Icon size={20} color={tone} />}
      <T weight={600} tone={tone} size={big ? 17 : 16} style={{ textAlign: 'center' }}>
        {title}
      </T>
    </Tap>
  )
}

export const Link = ({ title, tone = color.blue, style, ...props }: TapProps & { title: string; tone?: string }) => (
  <Tap {...props} style={[{ minHeight: 44, justifyContent: 'center' }, style]}>
    <T weight={600} tone={tone}>
      {title}
    </T>
  </Tap>
)

export const IconButton = ({
  icon: Icon,
  label,
  tone = color.ink,
  size = 20,
  style,
  ...props
}: TapProps & {
  icon: LucideIcon
  label: string
  tone?: string
  size?: number
}) => (
  <Tap {...props} aria-label={label} style={[styles.round, style]}>
    <Icon size={size} color={tone} />
  </Tap>
)

export const Chip = ({
  title,
  on,
  count,
  dot,
  style,
  ...props
}: TapProps & {
  title: string
  on?: boolean
  count?: number
  dot?: string
}) => (
  <Tap
    aria-selected={on}
    {...props}
    style={[styles.chip, { backgroundColor: on ? color.deep : 'rgba(255, 255, 255, .78)' }, style]}
  >
    {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
    <T weight={500} size={15} tone={on ? color.white : color.ink}>
      {title}
    </T>
    {count !== undefined && (
      <T size={15} tone={on ? color.white : color.soft}>
        {count}
      </T>
    )}
  </Tap>
)

export const Segments = <V,>({
  options,
  value,
  onChange,
}: {
  options: { name: string; value: V }[]
  value: V
  onChange: (value: V) => void
}) => (
  <Row gap={0} style={styles.segments}>
    {options.map((option) => (
      <Tap
        key={option.name}
        aria-selected={option.value === value}
        onPress={() => onChange(option.value)}
        style={[styles.segment, option.value === value && styles.segmentOn]}
      >
        <T weight={600} size={15} tone={option.value === value ? color.deep : color.soft}>
          {option.name}
        </T>
      </Tap>
    ))}
  </Row>
)

export const Toggle = ({
  title,
  about,
  on,
  onChange,
  disabled,
  style,
}: {
  title: string
  about?: string
  on: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}) => (
  <Tap
    role="switch"
    aria-checked={on}
    aria-label={title}
    disabled={disabled}
    onPress={() => onChange(!on)}
    style={[styles.toggle, style]}
  >
    <Grow>
      <T weight={600}>{title}</T>
      {about && <T as="small">{about}</T>}
    </Grow>
    <View style={[styles.track, { backgroundColor: on ? '#2f70d6' : '#b9c8d9' }]}>
      <View style={[styles.knob, on && { transform: [{ translateX: 20 }] }]} />
    </View>
  </Tap>
)

export const Avatar = ({ name, size = 42 }: { name: string | null; size?: number }) => (
  <View aria-hidden style={[styles.avatar, { width: size, height: size }]}>
    <T weight={600} size={size * 0.36} tone={color.deep}>
      {initials(name)}
    </T>
  </View>
)

export const NumberTile = ({ children, size = 48 }: { children: ReactNode; size?: number }) => (
  <View style={[styles.number, { minWidth: size, height: size, borderRadius: size * 0.31 }]}>
    {typeof children === 'string' ? (
      <T weight={700} size={size * 0.38} tone={color.deep}>
        {children}
      </T>
    ) : (
      children
    )}
  </View>
)

export const StatusTag = ({ status }: { status: Status }) => (
  <Tag bg={statusColors[status].bg} fg={statusColors[status].fg}>
    {statusNames[status]}
  </Tag>
)

export const Tag = ({ bg, fg, children }: { bg: string; fg: string; children: ReactNode }) => (
  <View style={[styles.tag, { backgroundColor: bg }]}>
    <T weight={600} size={13} tone={fg}>
      {children}
    </T>
  </View>
)

export const Sun = () => <View aria-hidden style={styles.sun} />

/** A line marked with the yellow dot that means "look at this". */
export const Notice = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <Row role="status" style={style}>
    <Sun />
    <Grow>{typeof children === 'string' ? <T>{children}</T> : children}</Grow>
  </Row>
)

export const Item = ({ first, next, children, style, ...props }: TapProps & { first?: boolean; next?: boolean }) => {
  const inside = (
    <>
      {children}
      {next && <ChevronRight size={20} color={color.faint} />}
    </>
  )
  const look = [styles.item, first && { borderTopWidth: 0 }, style]
  return props.onPress ? (
    <Tap {...props} style={look}>
      {inside}
    </Tap>
  ) : (
    <View style={look}>{inside}</View>
  )
}

/** A panel of rows with a line between each. */
export const List = <I,>({
  items,
  empty,
  render,
}: {
  items: readonly I[]
  empty?: string
  render: (item: I, first: boolean) => ReactNode
}) => (
  <Panel>
    {items.map((item, index) => render(item, index === 0))}
    {!items.length && empty && (
      <Item first>
        <T tone={color.soft}>{empty}</T>
      </Item>
    )}
  </Panel>
)

export const PersonItem = ({
  person,
  first,
  sub,
  away,
  end,
  style,
  ...props
}: TapProps & {
  person: { name: string | null; status?: Status }
  first?: boolean
  sub?: string
  away?: string
  end?: ReactNode
}) => (
  <Item first={first} style={style} {...props}>
    <Avatar name={person.name} />
    <Grow>
      <T as="name" numberOfLines={2}>
        {person.name ?? 'Unnamed'}
      </T>
      {sub && <T as="small">{sub}</T>}
      {away && (
        <Row gap={8} style={{ paddingLeft: 3 }}>
          <Sun />
          <T as="small" weight={500} tone={color.ink}>
            {away}
          </T>
        </Row>
      )}
    </Grow>
    {end ?? (person.status && <StatusTag status={person.status} />)}
  </Item>
)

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

/** A labelled text box. With `onSave` it keeps its own draft and saves when the user leaves it. */
export function Field({
  title,
  value,
  onSave,
  onChangeText,
  style,
  ...props
}: TextInputProps & { title: string; onSave?: (value: string) => void }) {
  const [draft, setDraft] = useState<string>()
  const id = useId()
  // On a phone, tapping a button can close the box without leaving it first.
  const pending = useRef<() => void>(undefined)
  pending.current = draft !== undefined && draft !== value ? () => onSave?.(draft) : undefined
  useEffect(() => () => pending.current?.(), [])
  return (
    <Label title={title} style={style as ViewStyle}>
      <TextInput
        id={id}
        aria-label={title}
        placeholderTextColor={color.faint}
        value={draft ?? value}
        onChangeText={onSave ? setDraft : onChangeText}
        onBlur={() => {
          pending.current?.()
          setDraft(undefined)
        }}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 84, textAlignVertical: 'top' }]}
      />
    </Label>
  )
}

export const SearchBox = ({ label, style, ...props }: TextInputProps & { label: string }) => (
  <View style={[{ flex: 1, justifyContent: 'center' }, style as ViewStyle]}>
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

export const Bar = ({ share, tone = '#2f70d6' }: { share: number; tone?: string }) => (
  <View aria-hidden style={styles.bar}>
    <View style={{ height: 8, borderRadius: 4, width: `${share * 100}%`, backgroundColor: tone }} />
  </View>
)

export const Done = ({ children }: { children: string }) => (
  <Row role="status" gap={8}>
    <Check size={20} color={color.blue} />
    <T weight={500} tone={color.deep}>
      {children}
    </T>
  </Row>
)

export const Problem = ({ error }: { error: Error | null }) =>
  error && (
    <Notice>
      {error.message === 'Failed to fetch' || error.message === 'Network request failed'
        ? 'No connection. Try again in a moment.'
        : error.message}
    </Notice>
  )

export const styles = StyleSheet.create({
  panel: {
    backgroundColor: color.paper,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, .9)',
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: '0 1px 2px rgba(18, 64, 127, .05), 0 12px 32px rgba(18, 64, 127, .07)',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: color.tint,
  },
  main: {
    backgroundColor: color.blue,
    ...gradient('linear-gradient(180deg, #2f70d6, #1f5fc4)'),
    boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, .5), 0 6px 18px rgba(31, 98, 201, .28)',
  },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 999 },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: 1, borderColor: '#8fa8c4' },
  segments: { padding: 4, borderRadius: 999, backgroundColor: 'rgba(18, 64, 127, .08)' },
  segment: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { backgroundColor: color.white, boxShadow: '0 1px 4px rgba(18, 64, 127, .16)' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  track: { width: 50, height: 30, borderRadius: 15, padding: 3 },
  knob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: color.white,
    boxShadow: '0 1px 4px rgba(15, 33, 56, .3)',
  },
  avatar: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#d8e7fa',
    ...gradient('linear-gradient(160deg, #e6f0fd, #cbdff7)'),
  },
  number: {
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dceafa',
    ...gradient('linear-gradient(160deg, #eaf3fe, #cfe1f8)'),
  },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(18, 64, 127, .1)',
  },
  sun: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: color.sun,
    boxShadow: '0 0 0 3px rgba(255, 200, 58, .28)',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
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
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(18, 64, 127, .09)', overflow: 'hidden' },
})
