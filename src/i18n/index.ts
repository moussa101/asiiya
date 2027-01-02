import ar from './ar.json'
import kk from './kk.json'
import ru from './ru.json'
import { enCopy, type Copy } from './en'

export type Lang = 'en' | 'kk' | 'ru' | 'ar'

export const INSTALLED: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'ar', label: 'العربية' },
  { id: 'kk', label: 'Қазақша' },
  { id: 'ru', label: 'Русский' },
]

const packs: Record<Lang, Copy> = {
  en: enCopy,
  kk: kk as Copy,
  ru: ru as Copy,
  ar: ar as Copy,
}

export function isLang(value: string | null): value is Lang {
  return value === 'en' || value === 'kk' || value === 'ru' || value === 'ar'
}

export function copy(lang: Lang): Copy {
  return packs[lang]
}
