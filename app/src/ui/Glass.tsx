import { BlurView } from 'expo-blur'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import { Platform, StyleSheet, View, type ViewProps } from 'react-native'

const liquid = isLiquidGlassAvailable()
const shadow = '0 10px 32px rgba(18, 64, 127, .16), 0 1px 3px rgba(18, 64, 127, .1)'

/** Apple's own glass where the phone has it, and a close match everywhere else. */
export function Glass({ style, children, ...props }: ViewProps) {
  if (liquid) {
    return (
      <GlassView {...props} style={style}>
        {children}
      </GlassView>
    )
  }
  const { borderRadius = 24 } = StyleSheet.flatten(style) ?? {}
  return (
    <View
      {...props}
      style={[
        {
          borderRadius,
          boxShadow: shadow,
          backgroundColor: Platform.OS === 'android' ? 'rgba(247, 251, 255, .94)' : undefined,
        },
        style,
      ]}
    >
      {Platform.OS !== 'android' && (
        <BlurView
          intensity={60}
          tint="light"
          style={[StyleSheet.absoluteFill, { zIndex: -1, borderRadius, overflow: 'hidden' }]}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            zIndex: -1,
            borderRadius,
            backgroundColor: 'rgba(255, 255, 255, .5)',
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, .8)',
          },
        ]}
      />
      {children}
    </View>
  )
}
