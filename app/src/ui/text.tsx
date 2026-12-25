import { StyleSheet, Text, type TextProps } from 'react-native'
import { color } from './theme'

export const fonts = { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold' }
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

/** The text styles that are headings, with the level screen readers announce. */
const levels: Partial<Record<keyof typeof text, number>> = { h1: 1, h2: 2, h3: 2 }

type TProps = TextProps & { as?: keyof typeof text; weight?: Weight; tone?: string; size?: number }

export const T = ({ as = 'body', weight = weights[as], tone, size, style, ...props }: TProps) => (
  <Text
    {...(levels[as] && { role: 'heading', 'aria-level': levels[as] })}
    {...props}
    style={[
      { color: color.ink },
      text[as],
      { fontFamily: fonts[weight] },
      !!tone && { color: tone },
      !!size && { fontSize: size, lineHeight: size * 1.2 },
      style,
    ]}
  />
)
