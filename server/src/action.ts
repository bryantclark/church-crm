import { z } from 'zod'
import type { Sql, Who } from './db.ts'

export type Action<I extends z.ZodType = z.ZodType, O = unknown> = {
  input: I
  run: (sql: Sql, input: z.output<I>, who: Who) => Promise<O>
  /** Runs with the result after the transaction commits. Failures are logged, not returned. */
  after?: (who: Who, output: O) => Promise<unknown>
}

export const action = <I extends z.ZodType, O>(
  input: I,
  run: Action<I, O>['run'],
  after?: Action<I, O>['after'],
): Action<I, O> => ({ input, run, after })

/** A time with its time zone, such as 2027-05-20T14:00:00Z. */
export const moment = z.iso.datetime({ offset: true }).transform((text) => new Date(text))

export const isAction = (value: unknown): value is Action =>
  typeof value === 'object' && value !== null && 'run' in value && 'input' in value

/** Row-level security turns a refused change into "no rows", so an empty result means it was not allowed. */
export function one<T>(rows: readonly T[]): T {
  if (!rows[0]) throw new Refused()
  return rows[0]
}

export class Refused extends Error {
  constructor(message = 'Not found, or your role cannot do this.') {
    super(message)
  }
}
