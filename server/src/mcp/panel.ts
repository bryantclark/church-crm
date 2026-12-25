import { createHash } from 'node:crypto'
import { registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import type { McpServer } from '@modelcontextprotocol/server'
import { mcpResource } from '../auth.ts'
import { env } from '../env.ts'

export const panel = 'ui://church-cards/panel'

/** Claude shows panels from this address, worked out from ours so it never changes. */
export const claudePanelHost = `${createHash('sha256').update(mcpResource).digest('hex').slice(0, 32)}.claudemcpcontent.com`

const html = `<!doctype html><meta charset="utf-8"><title>Church Cards</title>
<style>html,body{height:100%;margin:0;font:16px system-ui}iframe{width:100%;height:100%;min-height:560px;border:0;display:block}
button{margin:24px;padding:14px 22px;border:0;border-radius:24px;background:#1f62c9;color:#fff;font:600 16px system-ui}</style>
<script type="module" src="${env.URL}/panel/panel.js"></script>`

/** The page an assistant's app shows beside the chat. It holds a frame of our own website and nothing else. */
export function registerPanel(server: McpServer, isClaude: boolean) {
  const ui = {
    csp: { frameDomains: [env.URL], resourceDomains: [env.URL] },
    ...(isClaude && { domain: claudePanelHost, preferredDisplayMode: 'fullscreen' }),
  }
  registerAppResource(server, 'Church Cards', panel, {}, () => ({
    contents: [{ uri: panel, mimeType: RESOURCE_MIME_TYPE, text: html, _meta: { ui } }],
  }))
}
