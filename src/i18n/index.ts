import de from './de.json'
import kk from './kk.json'
import ru from './ru.json'
import { enCopy, type Copy } from './en'

export type Lang = 'en' | 'de' | 'kk' | 'ru'

export const INSTALLED: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
  { id: 'kk', label: 'Қазақша' },
  { id: 'ru', label: 'Русский' },
]

const packs: Record<Lang, Copy> = {
  en: enCopy,
  de: de as Copy,
  kk: kk as Copy,
  ru: ru as Copy,
}

export function isLang(value: string | null): value is Lang {
  return value === 'en' || value === 'de' || value === 'kk' || value === 'ru'
}

export function copy(lang: Lang): Copy {
  return packs[lang]
}
