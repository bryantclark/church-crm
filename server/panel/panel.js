import { App } from './app-with-deps.js'

const app = new App({ name: 'Church Cards', version: '1.0.0' }, {}, { availableDisplayModes: ['inline', 'fullscreen'] })

app.ontoolresult = ({ structuredContent }) => {
  const url = structuredContent?.url
  if (!url) return
  const allowed = app.getHostCapabilities()?.sandbox?.csp?.frameDomains
  const element = document.createElement(allowed?.includes(new URL(url).origin) ? 'iframe' : 'button')
  if (element.tagName === 'IFRAME') {
    element.src = `${url}?panel`
  } else {
    element.textContent = 'Open in Church Cards'
    element.onclick = () => app.openLink({ url })
  }
  document.body.replaceChildren(element)
}

await app.connect()
