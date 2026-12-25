import type * as server from '@church-cards/server/actions'
import { MutationCache, QueryCache, QueryClient, useMutation, useQuery } from '@tanstack/react-query'
import { Platform } from 'react-native'
import { getSession, setSession } from './session'

type Actions = Omit<typeof server, 'role'>
type Runs = { run: (...args: never[]) => Promise<unknown>; input: { _zod: { input: unknown } } }
export type ActionName = { [K in keyof Actions]: Actions[K] extends Runs ? K : never }[keyof Actions]

/** What a value looks like after travelling as JSON. */
export type Json<T> = T extends Date
  ? string
  : T extends readonly (infer Item)[]
    ? Json<Item>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T
export type Input<K extends ActionName> = Actions[K] extends Runs ? Actions[K]['input']['_zod']['input'] : never
export type Output<K extends ActionName> = Actions[K] extends Runs
  ? Json<Awaited<ReturnType<Actions[K]['run']>>>
  : never

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** The website shares a cookie with the server only to connect assistants. The phone app never uses cookies. */
const credentials = Platform.OS === 'web' ? 'same-origin' : 'omit'

export async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(`${getSession().server}${path}`, {
    method: 'POST',
    credentials,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(result?.error ?? result?.message ?? 'Something went wrong.', response.status)
  return { result, headers: response.headers }
}

export async function call<K extends ActionName>(name: K, input?: Input<K>): Promise<Output<K>> {
  const { token, church, viewAs } = getSession()
  const { result } = await post(`/api/${name}`, input, {
    Authorization: `Bearer ${token}`,
    ...(church && { 'X-Church': church }),
    ...(viewAs && { 'X-View-As': viewAs }),
  })
  return result
}

const signOutIfExpired = (error: Error) => {
  if (error instanceof ApiError && error.status === 401) setSession({ token: null })
}

export const queries = new QueryClient({
  queryCache: new QueryCache({ onError: signOutIfExpired }),
  mutationCache: new MutationCache({ onError: signOutIfExpired }),
  defaultOptions: {
    queries: { staleTime: 15_000, retry: (count, error) => !(error instanceof ApiError) && count < 2 },
  },
})

/** Loads an action's result. Pass `null` as the input to wait. */
export const useAction = <K extends ActionName>(name: K, input?: Input<K> | null) =>
  useQuery<Output<K>>({
    queryKey: [name, input],
    queryFn: () => call(name, input as Input<K>),
    enabled: input !== null,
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
export async function signIn(email: string, otp: string, oauthQuery?: string): Promise<string | undefined> {
  const { result, headers } = await post('/api/auth/sign-in/email-otp', {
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
