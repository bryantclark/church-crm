import type { z } from 'zod'
import type { Sql, Who } from './db.ts'

export type Action<I extends z.ZodType = z.ZodType, O = unknown> = {
  input: I
  run: (sql: Sql, input: z.output<I>, who: Who) => Promise<O>
  /** Runs after the transaction commits. Failures are logged, not returned. */
  after?: (who: Who) => Promise<void>
}

export const action = <I extends z.ZodType, O>(
  input: I,
  run: Action<I, O>['run'],
  after?: Action['after'],
): Action<I, O> => ({ input, run, after })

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
