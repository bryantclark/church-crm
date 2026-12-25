import { router } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMe } from '../lib/roles'
import { useSession } from '../lib/session'
import { AccountButton } from './Account'
import { Grow, Row, T, Tap } from './basics'
import { Glass } from './Glass'
import { backdrop, color, useWide } from './theme'

/** Room for the floating bar at the bottom of a phone. */
export function useDock() {
  const { bottom } = useSafeAreaInsets()
  const { allowed } = useMe()
  const { token } = useSession()
  return useWide() || !token || allowed.length < 2 ? bottom + 16 : bottom + 100
}

export const BackButton = ({ title = 'Back' }: { title?: string }) => (
  <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ alignSelf: 'flex-start' }}>
    <Glass style={{ borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 10, paddingRight: 18 }}>
      <ChevronLeft size={20} color={color.deep} /><T weight={600} size={15} tone={color.deep}>{title}</T>
    </Glass>
  </Tap>
)

export const Backdrop = ({ children }: { children: ReactNode }) => <View style={[{ flex: 1 }, backdrop]}>{children}</View>

export function Header({ title, back, action }: { title?: string; back?: boolean; action?: ReactNode }) {
  const wide = useWide()
  const { top } = useSafeAreaInsets()
  return (
    <Row style={{ paddingTop: top + (wide ? 28 : 16), paddingHorizontal: wide ? 24 : 20, paddingBottom: 18, minHeight: 50 }}>
      <Grow style={{ gap: 10 }}>
        {back && <BackButton />}
        {title && <T as="h1" size={wide ? 36 : 32}>{title}</T>}
      </Grow>
      {action}
      {!wide && <AccountButton />}
    </Row>
  )
}

type ScreenProps = { title?: string; back?: boolean; action?: ReactNode; footer?: ReactNode; children: ReactNode; width?: number }

export function Screen({ title, back, action, footer, children, width = 1100 }: ScreenProps) {
  const wide = useWide()
  const dock = useDock()
  return (
    <Backdrop>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: dock + (footer ? 84 : 16) }}>
          <Header title={title} back={back} action={action} />
          <View style={{ paddingHorizontal: wide ? 24 : 16, gap: 14, maxWidth: width + 48 }}>{children}</View>
        </ScrollView>
        {footer && <View style={{ position: 'absolute', left: 16, right: 16, bottom: dock, maxWidth: width }}>{footer}</View>}
      </KeyboardAvoidingView>
    </Backdrop>
  )
}
