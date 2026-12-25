import type { ActionName, Input, Output } from '@church-cards/server/api'
import { focusManager, MutationCache, QueryCache, QueryClient, useMutation, useQuery } from '@tanstack/react-query'
import { AppState, Platform } from 'react-native'
import { getSession, setSession } from './session'

export type { Input, Output }

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** The website shares a cookie with the server only to connect assistants. The phone app never uses cookies. */
const credentials = Platform.OS === 'web' ? 'same-origin' : 'omit'

type Failure = { error?: string; message?: string } | null

// oxlint-disable typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters -- The server's own types vouch for its replies.
/** Sends JSON to the server. The caller names the type of the reply. */
export async function post<Reply>(path: string, body: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(`${getSession().server}${path}`, {
    method: 'POST',
    credentials,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const failure = result as Failure
    throw new ApiError(failure?.error ?? failure?.message ?? 'Something went wrong.', response.status)
  }
  return { result: result as Reply, headers: response.headers }
}
// oxlint-enable typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-parameters

export async function call<K extends ActionName>(name: K, input?: Input<K>): Promise<Output<K>> {
  const { token, church, viewAs } = getSession()
  const { result } = await post<Output<K>>(`/api/${name}`, input, {
    Authorization: `Bearer ${token}`,
    ...(church && { 'X-Church': church }),
    ...(viewAs && { 'X-View-As': viewAs }),
  })
  return result
}

const signOutIfExpired = (error: Error) => {
  if (error instanceof ApiError && error.status === 401) setSession({ token: null })
}

/** Asking again would not help, unlike a lost signal or a server that is restarting. */
const isRefusal = (error: Error) => error instanceof ApiError && error.status < 500

export const queries = new QueryClient({
  queryCache: new QueryCache({ onError: signOutIfExpired }),
  mutationCache: new MutationCache({ onError: signOutIfExpired }),
  defaultOptions: {
    // Without a signal, fail and say so instead of waiting silently.
    queries: {
      networkMode: 'always',
      staleTime: 15_000,
      refetchOnReconnect: true,
      retry: (count, error) => !isRefusal(error) && count < 2,
      // Whatever could not load keeps trying.
      refetchInterval: ({ state: { error } }) => (error && !isRefusal(error) ? 10_000 : false),
    },
    mutations: { networkMode: 'always' },
  },
})
// Browsers tell React Query when someone comes back to the page. Phones need this.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'))
}

/** Loads an action's result. Pass `null` as the input to wait. `reload` always asks again when a page opens. */
export const useAction = <K extends ActionName>(name: K, input?: Input<K> | null, { reload = false } = {}) =>
  useQuery<Output<K>>({
    queryKey: [name, input],
    queryFn: () => call(name, input ?? undefined),
    enabled: input !== null,
    refetchOnMount: reload ? 'always' : true,
  })

/** Runs an action that changes something, then refreshes what is on screen. */
export const useChange = <K extends ActionName>(name: K, onDone?: (output: Output<K>, input: Input<K>) => void) =>
  useMutation<Output<K>, Error, Input<K>>({
    mutationFn: (input) => call(name, input),
    onSuccess: async (output, input) => {
      onDone?.(output, input)
      await queries.invalidateQueries()
    },
  })

export const sendCode = (email: string) => post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })

/** Signs in. Returns where to go next when an assistant is waiting to connect. */
export async function signIn(email: string, otp: string, oauthQuery?: string) {
  const { result, headers } = await post<{ token: string; url?: string }>('/api/auth/sign-in/email-otp', {
    email,
    otp,
    ...(oauthQuery && { oauth_query: oauthQuery }),
  })
  queries.clear()
  setSession({
    token: headers.get('set-auth-token') ?? result.token,
    email: email.toLowerCase(),
    church: null,
    viewAs: null,
  })
  return result.url
}

export async function signOut() {
  await post('/api/auth/sign-out', {}, { Authorization: `Bearer ${getSession().token}` }).catch(() => {})
  setSession({ token: null, email: null, church: null, viewAs: null })
  queries.clear()
}
