import { Platform, useWindowDimensions, type ViewStyle } from 'react-native'

export const color = {
  ink: '#0f2138',
  soft: '#4d6079',
  faint: '#7d90a8',
  blue: '#1f62c9',
  deep: '#174a99',
  mark: '#2f70d6',
  icon: '#3a4f6b',
  sun: '#ffc83a',
  white: '#ffffff',
  danger: '#a3231b',
  stop: '#b3261e',
  line: 'rgba(18, 64, 127, .1)',
  tint: 'rgba(31, 98, 201, .09)',
  paper: 'rgba(255, 255, 255, .76)',
}

export const status = {
  member: { bg: 'rgba(31, 98, 201, .13)', fg: color.deep, pin: '#1f62c9' },
  regular: { bg: 'rgba(18, 64, 127, .07)', fg: '#3d5470', pin: '#7fb0f5' },
  visitor: { bg: '#fff0c4', fg: '#664700', pin: '#ffc83a' },
  contact: { bg: 'transparent', fg: color.soft, pin: '#ffffff' },
}

const web = Platform.OS === 'web'
export const gradient = (value: string): ViewStyle =>
  web ? { backgroundImage: value } : { experimental_backgroundImage: value }

export const backdrop: ViewStyle = {
  backgroundColor: '#eaf2fb',
  ...gradient(
    'radial-gradient(circle at 5% 0%, #c0dafa 0%, rgba(192, 218, 250, 0) 45%), ' +
      'radial-gradient(circle at 100% 20%, #d6e8ff 0%, rgba(214, 232, 255, 0) 45%), ' +
      'radial-gradient(circle at 0% 100%, rgba(255, 224, 138, .3) 0%, rgba(255, 224, 138, 0) 35%)',
  ),
}

/** Wide enough for a sidebar and two columns. */
export const useWide = () => useWindowDimensions().width >= 900
