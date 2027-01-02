import { readFileSync } from 'node:fs'

const LANGS = ['en', 'ar', 'kk', 'ru']
const PLACES = ['Cairo', 'Dahab', 'Luxor', 'Aswan', 'Alexandria', 'Sharm El Sheikh', 'Hurghada', 'Siwa Oasis', 'Sheikh Zayed City', '5th Settlement']

export const PUBLIC_SITE = 'https://asya-holidays.com'

export function siteOrigin(value) {
  return new URL(value || 'http://localhost:5174').origin
}

const page = (origin, lang) => `${origin}/${lang === 'en' ? '' : `?lang=${lang}`}`

export function robots(origin) {
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`
}

export function sitemap(origin) {
  const links = [...LANGS.map((lang) => [lang, lang]), ['x-default', 'en']]
    .map(([code, lang]) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${page(origin, lang)}"/>`).join('\n')
  const urls = LANGS.map((lang) => `  <url>\n    <loc>${page(origin, lang)}</loc>\n${links}\n  </url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`
}

export function structuredData(origin, contact) {
  const agency = `${origin}/#agency`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TravelAgency', '@id': agency, name: 'Asiiya', alternateName: contact.company,
        url: `${origin}/`, logo: `${origin}/brand/mark.png`, image: `${origin}/brand/share.jpg`,
        email: contact.email, ...(contact.phone ? { telephone: contact.phone } : {}),
        address: { '@type': 'PostalAddress', addressLocality: 'Cairo', addressCountry: 'EG' },
        areaServed: { '@type': 'Country', name: 'Egypt' }, ...(new URL(contact.website).origin === origin ? {} : { sameAs: [contact.website] }),
      },
      { '@type': 'WebSite', '@id': `${origin}/#website`, name: 'Asiiya', url: `${origin}/`, inLanguage: LANGS, publisher: { '@id': agency } },
      {
        '@type': 'ItemList', name: 'Destinations in Egypt',
        itemListElement: PLACES.map((name, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'TouristDestination', name } })),
      },
    ],
  }
}

export function seoPlugin(origin) {
  const contact = JSON.parse(readFileSync(new URL('./src/contact.json', import.meta.url), 'utf8'))
  const files = {
    'robots.txt': ['text/plain; charset=utf-8', robots(origin)],
    'sitemap.xml': ['application/xml; charset=utf-8', sitemap(origin)],
  }
  return {
    name: 'asiiya-seo',
    transformIndexHtml(html) {
      const data = JSON.stringify(structuredData(origin, contact)).replace(/</g, '\\u003c')
      return html.replaceAll('%SITE%', origin).replace('<!--structured-data-->', `<script type="application/ld+json">${data}</script>`)
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = files[req.url?.split('?')[0].slice(1)]
        if (!file) return next()
        res.setHeader('content-type', file[0])
        res.end(file[1])
      })
    },
    generateBundle() {
      for (const [fileName, [, source]] of Object.entries(files)) this.emitFile({ type: 'asset', fileName, source })
    },
  }
}
