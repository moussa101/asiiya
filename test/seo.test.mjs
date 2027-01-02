import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { robots, sitemap, siteOrigin, structuredData } from '../seo.mjs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('search files use the public origin and every language', () => {
  const origin = siteOrigin('https://example.com/some/path')
  assert.match(robots(origin), /Disallow: \/api\/[\s\S]*Sitemap: https:\/\/example\.com\/sitemap\.xml/)
  assert.equal(sitemap(origin).match(/<loc>/g).length, 4)
})

test('static metadata matches the app copy and destinations', () => {
  const html = read('../index.html')
  for (const key of ['seoTitle', 'seoDescription']) assert.ok(html.includes(read('../src/i18n/en.ts').match(new RegExp(`${key}: '(.+)'`))[1]))
  const data = structuredData('https://example.com', JSON.parse(read('../src/contact.json')))
  const names = [...read('../src/trips.ts').matchAll(/kind: '\w+', tone: '#\w+', name: n\('(.+?)'/g)].map((m) => m[1])
  assert.deepEqual(data['@graph'][2].itemListElement.map((entry) => entry.item.name), names)
})
