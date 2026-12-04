import { deviceVault, native } from './device'

export async function writeFile(name: string, content: string, mime = 'application/json') {
  if (native) return (await deviceVault.saveFile({ name, content, mime })).saved
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
