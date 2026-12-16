import de from './de.json'
import { enCopy, type Copy } from './en'

export type Lang = 'en' | 'de'

export function copy(lang: Lang): Copy {
  return lang === 'de' ? (de as Copy) : enCopy
}

export function downloadGermanPack() {
  const blob = new Blob([JSON.stringify(de, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'asiiya-de.json'
  link.click()
  URL.revokeObjectURL(link.href)
}
