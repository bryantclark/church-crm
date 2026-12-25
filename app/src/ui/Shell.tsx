import { router, usePathname } from 'expo-router'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { more, pages, tabsFor, useMe } from '../lib/roles'
import { useSession } from '../lib/session'
import { AccountButton, PreviewBar } from './Account'
import { Tap } from './buttons'
import { Glass } from './Glass'
import { T } from './text'
import { backdrop, color, useWide } from './theme'

type Page = { path: string; title: string; icon: LucideIcon }

/** Which page a path belongs to. Cards belong to People and a running outing to Outings. */
const owner = (path: string) =>
  /^\/(person|house)\//.test(path) ? '/' : path.startsWith('/outing/') ? '/outings' : `/${path.split('/')[1]}`

const go = (path: string) => {
  if (router.canDismiss()) router.dismissAll()
  router.replace(path)
}

/** The sidebar on a computer, or the floating bar on a phone, around every page. */
export function Shell({ children }: { children: ReactNode }) {
  const wide = useWide()
  const { top, bottom } = useSafeAreaInsets()
  const { allowed } = useMe()
  const { viewAs } = useSession()
  const here = owner(usePathname())

  if (wide) {
    return (
      <View style={[{ flex: 1, flexDirection: 'row', padding: 16, gap: 8 }, backdrop]}>
        <Glass
          role="navigation"
          style={{ width: 248, borderRadius: 28, paddingHorizontal: 12, paddingTop: 22, paddingBottom: 8 }}
        >
          <T weight={700} size={20} style={{ paddingHorizontal: 12, paddingBottom: 16 }}>
            Church Cards
          </T>
          <ScrollView>
            {allowed.map((page) => (
              <SideLink key={page} page={pages[page]} on={pages[page].path === here} />
            ))}
          </ScrollView>
          <AccountButton row />
        </Glass>
        <View role="main" style={{ flex: 1, minWidth: 0 }}>
          {viewAs && (
            <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
              <PreviewBar />
            </View>
          )}
          {children}
        </View>
      </View>
    )
  }

  const { tabs, rest } = tabsFor(allowed)
  const items: Page[] = [...tabs.map((tab) => pages[tab]), ...(rest.length ? [more] : [])]
  const current = items.some((item) => item.path === here) ? here : more.path
  return (
    <View style={{ flex: 1 }}>
      <View role="main" style={{ flex: 1 }}>
        {children}
      </View>
      {viewAs && (
        <View style={{ position: 'absolute', left: 16, right: 16, top: top + 4 }}>
          <PreviewBar />
        </View>
      )}
      {items.length > 1 && (
        <Glass role="navigation" style={[shell.bar, { bottom: Math.max(bottom, 12) + 4 }]}>
          {items.map(({ path, title, icon: Icon }) => {
            const on = path === current
            return (
              <Tap
                key={path}
                aria-label={title}
                aria-current={on ? 'page' : undefined}
                onPress={() => go(path)}
                style={[shell.tab, on && { backgroundColor: 'rgba(31, 98, 201, .12)' }]}
              >
                <Icon size={23} strokeWidth={1.8} color={on ? color.blue : color.icon} />
                <T weight={600} size={11.5} numberOfLines={1} tone={on ? color.blue : color.icon}>
                  {title}
                </T>
              </Tap>
            )
          })}
        </Glass>
      )}
    </View>
  )
}

const SideLink = ({ page: { path, title, icon: Icon }, on }: { page: Page; on: boolean }) => (
  <Tap
    role="link"
    aria-current={on ? 'page' : undefined}
    onPress={() => go(path)}
    style={[shell.side, on && { backgroundColor: 'rgba(31, 98, 201, .12)' }]}
  >
    <Icon size={20} strokeWidth={1.8} color={on ? color.blue : color.icon} />
    <T weight={500} tone={on ? color.blue : color.icon}>
      {title}
    </T>
  </Tap>
)

const shell = StyleSheet.create({
  bar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', padding: 5, borderRadius: 999 },
  tab: { flexGrow: 1, minHeight: 58, borderRadius: 999, alignItems: 'center', justifyContent: 'center', gap: 3 },
  side: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 42,
    paddingHorizontal: 13,
    borderRadius: 16,
    marginBottom: 2,
  },
})
