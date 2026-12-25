import type { ReactNode } from 'react'
import { KeyboardAvoidingView, ScrollView, View } from 'react-native'
import { Backdrop } from './Screen'
import { T } from './text'

/** One narrow column in the middle, for signing in and getting started. */
export const Centered = ({ title, children }: { title: string; children: ReactNode }) => (
  <Backdrop>
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}
      >
        <View role="main" style={{ width: '100%', maxWidth: 420, gap: 16 }}>
          <T as="h1">{title}</T>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </Backdrop>
)
