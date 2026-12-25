import { router } from 'expo-router'

/** Someone who opened a link has no page to go back to, so they go to the first one. */
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))
