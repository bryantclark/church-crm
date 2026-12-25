import { usePathname } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { goBack } from '../lib/goBack'
import { pages, useMe } from '../lib/roles'
import { useSession } from '../lib/session'
import { AccountButton } from './Account'
import { Tap } from './buttons'
import { Glass } from './Glass'
import { Grow, Row } from './layout'
import { Loading } from './notices'
import { T } from './text'
import { backdrop, color, useWide } from './theme'

/** Room for the floating bar at the bottom of a phone. */
export function useDock() {
  const { bottom } = useSafeAreaInsets()
  const { allowed } = useMe()
  const { token } = useSession()
  return useWide() || !token || allowed.length < 2 ? bottom + 16 : bottom + 100
}

const BackButton = () => (
  <Tap onPress={goBack} style={{ alignSelf: 'flex-start' }}>
    <Glass
      style={{
        borderRadius: 999,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        minHeight: 44,
        paddingLeft: 10,
        paddingRight: 18,
      }}
    >
      <ChevronLeft size={20} color={color.deep} />
      <T weight={600} size={15} tone={color.deep}>
        Back
      </T>
    </Glass>
  </Tap>
)

/** Phones slide one page over another, so each needs its own background. The website has one behind everything. */
export function Backdrop({ children }: { children: ReactNode }) {
  const wide = useWide()
  const { church } = useMe()
  const shared = wide && Platform.OS === 'web' && !!church
  return <View style={[{ flex: 1 }, !shared && backdrop]}>{children}</View>
}

export function Header({ title, back, action }: { title?: string; back?: boolean; action?: ReactNode }) {
  const wide = useWide()
  const { top } = useSafeAreaInsets()
  const path = usePathname()
  const inSidebar = wide && Object.values(pages).some((page) => page.path === path)
  return (
    <Row
      style={{
        paddingTop: top + (wide ? 28 : 16),
        paddingHorizontal: wide ? 24 : 20,
        paddingBottom: 18,
        minHeight: 50,
        alignItems: back && title ? 'flex-start' : 'center',
      }}
    >
      <Grow style={{ gap: 10 }}>
        {back && !inSidebar && <BackButton />}
        {title && (
          <T as="h1" size={wide ? 36 : 32}>
            {title}
          </T>
        )}
      </Grow>
      {action}
      {!wide && <AccountButton />}
    </Row>
  )
}

type ScreenProps = {
  title?: string
  back?: boolean
  footer?: ReactNode
  children: ReactNode
  width?: number
}

export function Screen({ title, back, footer, children, width = 1100 }: ScreenProps) {
  const wide = useWide()
  const dock = useDock()
  return (
    <Backdrop>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: dock + (footer ? 84 : 16) }}
        >
          <Header title={title} back={back} />
          <View style={{ paddingHorizontal: wide ? 24 : 16, gap: 14, maxWidth: wide ? width + 48 : undefined }}>
            {children}
            <Loading />
          </View>
        </ScrollView>
        {footer && (
          <View
            style={{
              position: 'absolute',
              left: wide ? 24 : 16,
              right: wide ? 24 : 16,
              bottom: dock,
              maxWidth: wide ? width : undefined,
            }}
          >
            {footer}
          </View>
        )}
      </KeyboardAvoidingView>
    </Backdrop>
  )
}
