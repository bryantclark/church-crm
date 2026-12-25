export const pickText = () =>
  new Promise<string | null>((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,.tsv,.txt,text/csv' })
    input.onchange = () => resolve(input.files?.[0]?.text() ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })

export async function saveText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text]))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  URL.revokeObjectURL(url)
}
