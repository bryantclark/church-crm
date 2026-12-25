import { type LucideIcon } from 'lucide-react-native'
import { type ReactNode } from 'react'
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { Row, Grow } from './layout'
import { T } from './text'
import { color, gradient } from './theme'

export type TapProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>
  children?: ReactNode
}

export const Tap = ({ style, disabled, ...props }: TapProps) => (
  <Pressable
    role="button"
    disabled={disabled}
    {...props}
    style={({ pressed }) => [style, pressed && { opacity: 0.65 }, disabled && { opacity: 0.45 }]}
  />
)

/** Tells a screen reader that a button is on. Browsers and phones have different words for it. */
export const pressed = (on?: boolean) => (Platform.OS === 'web' ? { 'aria-pressed': on } : { 'aria-selected': on })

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
  style,
  ...props
}: TapProps & {
  icon: LucideIcon
  label: string
  tone?: string
}) => (
  <Tap {...props} aria-label={label} style={[styles.round, style]}>
    <Icon size={20} color={tone} />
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
    {...pressed(on)}
    {...props}
    style={[styles.chip, { backgroundColor: on ? color.deep : 'rgba(255, 255, 255, .78)' }, style]}
  >
    {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
    <T weight={500} size={15} tone={on ? color.white : color.ink} style={{ flexShrink: 1 }}>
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
        {...pressed(option.value === value)}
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
    <View style={[styles.track, { backgroundColor: on ? color.mark : '#b9c8d9' }]}>
      <View style={[styles.knob, on && { transform: [{ translateX: 20 }] }]} />
    </View>
  </Tap>
)

const styles = StyleSheet.create({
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
    ...gradient(`linear-gradient(180deg, ${color.mark}, #1f5fc4)`),
    boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, .5), 0 6px 18px rgba(31, 98, 201, .28)',
  },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    maxWidth: '100%',
    paddingHorizontal: 16,
    borderRadius: 999,
  },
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
})
