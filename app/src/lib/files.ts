import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/** Asks for a file and returns its text, or null when cancelled. */
export async function pickText(): Promise<string | null> {
  const { assets } = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'text/plain'],
  })
  return assets?.[0] ? new File(assets[0].uri).text() : null
}

/** Offers a file through the phone's share sheet, then deletes the copy. */
export async function saveText(name: string, text: string) {
  const file = new File(Paths.cache, name)
  file.create({ overwrite: true })
  file.write(text)
  await Sharing.shareAsync(file.uri)
  file.delete()
}
