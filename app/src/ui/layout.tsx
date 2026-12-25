import { StyleSheet, View, type ViewProps } from 'react-native'
import { color } from './theme'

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

export const Bar = ({ share, tone = color.mark }: { share: number; tone?: string }) => (
  <View aria-hidden style={styles.bar}>
    <View style={{ height: 8, borderRadius: 4, width: `${share * 100}%`, backgroundColor: tone }} />
  </View>
)

const styles = StyleSheet.create({
  panel: {
    backgroundColor: color.paper,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, .9)',
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: '0 1px 2px rgba(18, 64, 127, .05), 0 12px 32px rgba(18, 64, 127, .07)',
  },
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(18, 64, 127, .09)', overflow: 'hidden' },
})

export const panelStyle = styles.panel
