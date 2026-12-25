import type * as actions from './actions/index.ts'

type Actions = typeof actions
type Runs = { run: (...args: never[]) => Promise<unknown>; input: { _zod: { input: unknown } } }

/** What a value looks like after travelling as JSON. */
type Json<T> = T extends Date
  ? string
  : T extends readonly (infer Item)[]
    ? Json<Item>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T

export type ActionName = { [K in keyof Actions]: Actions[K] extends Runs ? K : never }[keyof Actions]
export type Input<K extends ActionName> = Actions[K] extends Runs ? Actions[K]['input']['_zod']['input'] : never
export type Output<K extends ActionName> = Actions[K] extends Runs
  ? Json<Awaited<ReturnType<Actions[K]['run']>>>
  : never

/** Runs one action on the server, with its input and output checked. */
export type Call = <K extends ActionName>(name: K, input?: Input<K>) => Promise<Output<K>>
