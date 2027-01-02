import { copy, isLang, type Lang } from './i18n'

const LOCALES: Record<Lang, string> = { en: 'en_US', ar: 'ar_EG', kk: 'kk_KZ', ru: 'ru_RU' }

// Each language has its own address, so search engines can index all four.
export function langFromUrl(): Lang | null {
  const lang = new URLSearchParams(window.location.search).get('lang')
  return isLang(lang) ? lang : null
}

export function langToUrl(lang: Lang) {
  const url = new URL(window.location.href)
  if (lang === 'en') url.searchParams.delete('lang')
  else url.searchParams.set('lang', lang)
  window.history.replaceState(window.history.state, '', url)
}

function set(selector: string, attribute: string, value: string) {
  document.head.querySelector(selector)?.setAttribute(attribute, value)
}

export function applySeo(lang: Lang) {
  const { seoTitle, seoDescription } = copy(lang)
  document.title = seoTitle
  set('meta[name="description"]', 'content', seoDescription)
  set('meta[property="og:title"]', 'content', seoTitle)
  set('meta[property="og:description"]', 'content', seoDescription)
  set('meta[property="og:locale"]', 'content', LOCALES[lang])
  // The canonical address follows the URL only, whatever language a visitor saved.
  const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!canonical) return
  const asked = langFromUrl()
  const href = `${new URL(canonical.href).origin}/${asked && asked !== 'en' ? `?lang=${asked}` : ''}`
  canonical.href = href
  set('meta[property="og:url"]', 'content', href)
}
