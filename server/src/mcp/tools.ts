import type { McpServer } from '@modelcontextprotocol/server'
import type { Sql, Who } from '../db.ts'
import { env } from '../env.ts'
import { panel } from './panel.ts'

export type Context = {
  server: McpServer
  who: Who
  /** Reads or writes as this user, through the login that can only call the functions made for assistants. */
  query: <T>(work: (sql: Sql) => Promise<T>) => Promise<T>
}

export const readOnly = { readOnlyHint: true, openWorldHint: false }
export const changes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
/** Shows the panel beside the chat, for tools that answer with `page`. */
export const opensPanel = { ui: { resourceUri: panel } }

export const data = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] })

/** Opens a page of the app beside the chat. The page signs in by itself, so no names pass through here. */
export function page(message: string, path: string) {
  const url = env.URL + path
  return { content: [{ type: 'text' as const, text: `${message} ${url}` }], structuredContent: { url } }
}
