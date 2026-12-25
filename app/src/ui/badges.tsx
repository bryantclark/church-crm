import type { Status } from '@church-cards/server/actions'
import { type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { initials, statusNames } from '../lib/format'
import { T } from './text'
import { color, gradient, status as statusColors } from './theme'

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

const styles = StyleSheet.create({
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
})
