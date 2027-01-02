import { randomUUID } from 'node:crypto'
import { expect, test as base } from '@playwright/test'

const test = base.extend({
  page: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setExtraHTTPHeaders({ 'x-e2e-client': randomUUID() })
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort())
    await page.goto('/')
    await use(page)
    expect(errors).toEqual([])
  },
})

const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.getByLabel(name, { exact: true })
const nav = (page, name) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click()
const saved = async (page, path, action) => {
  const [response] = await Promise.all([page.waitForResponse((r) => r.url().endsWith(path) && r.request().method() === 'POST'), action()])
  expect(response.ok()).toBe(true)
}

async function signIn(page, who, password = 'e2e-pass') {
  await field(page, 'Email').fill(`${who}@example.com`)
  await field(page, 'Password').fill(password)
  await button(page, 'Enter').click()
}
async function signOut(page) {
  await button(page, 'Sign out').click()
  await expect(button(page, 'Enter')).toBeVisible()
}
async function plan(page, place, month = 'March') {
  await field(page, 'Destination').fill(place)
  await field(page, 'Travel month').fill(month)
  await button(page, 'Plan trip').click()
  await expect(field(page, 'Stay')).toHaveValue(place)
}
async function imagesLoad(locator, count) {
  await expect(locator).toHaveCount(count)
  for (const image of await locator.all()) {
    await image.scrollIntoViewIfNeeded()
    await expect.poll(() => image.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
  }
}

test('visitors browse Egyptian destinations and galleries', async ({ page }) => {
  const cards = page.locator('.place')
  await expect(cards).toHaveCount(10)
  for (const card of await cards.all()) await expect(card).toContainText('Egypt')
  await imagesLoad(cards.locator('img'), 10)

  await button(page, 'Shopping').click()
  await expect(cards).toHaveCount(2)
  await expect(cards.filter({ hasText: 'Sheikh Zayed City' })).toContainText('Arkan Plaza')
  await field(page, 'Filter destinations').fill('fifth settlement')
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('5th Settlement')
  await field(page, 'Filter destinations').fill('')
  await button(page, 'Nature').click()
  await expect(cards).toHaveCount(1)
  await expect(cards).toContainText('Siwa Oasis')
  await field(page, 'Filter destinations').fill('Atlantis')
  await expect(page.getByText('No destinations match')).toBeVisible()
  await button(page, 'Clear filters').click()
  await expect(cards).toHaveCount(10)

  const galleries = page.getByRole('group', { name: 'Photo galleries' })
  for (const [tab, place] of [['Alexandria', 'Alexandria'], ['Sharm El Sheikh', 'Sharm El Sheikh'], ['Siwa Oasis', 'Siwa'], ['Cairo', 'Cairo']]) {
    await button(galleries, tab).click()
    await expect(page.getByRole('heading', { name: `Discover ${place}` })).toBeVisible()
    await imagesLoad(page.locator('.gallery img'), 4)
  }
  await button(page, 'Plan a trip to Cairo').click()
  await expect(page.getByRole('status')).toContainText('Cairo')
  await expect(page.getByRole('button', { name: /Continue with Google/ })).toBeDisabled()
})

test('languages switch, Arabic reads right to left, and the choice persists', async ({ page }) => {
  const html = page.locator('html')
  await expect(button(page, 'Deutsch')).toHaveCount(0)
  await button(page, 'العربية').click()
  await expect(html).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: 'استكشف مصر' })).toBeVisible()
  await expect(page).toHaveURL(/\?lang=ar$/)
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\?lang=ar$/)
  await page.goto('/')
  await expect(html).toHaveAttribute('lang', 'ar')
  await expect(page).toHaveTitle(/مصر/)
  await button(page, 'Русский').click()
  await expect(html).toHaveAttribute('dir', 'ltr')
  await expect(page.getByRole('heading', { name: 'Откройте Египет' })).toBeVisible()
  await button(page, 'Қазақша').click()
  await expect(page.getByRole('heading', { name: 'Мысырды зерттеңіз' })).toBeVisible()
})

test('wrong passwords are refused and repeated attempts are limited', async ({ page, request }) => {
  await signIn(page, 'trip', 'wrong')
  await expect(page.getByRole('alert')).toHaveText('That sign-in was not accepted.')
  const headers = { 'x-e2e-client': randomUUID() }
  const attempt = () => request.post('/api/login', { headers, data: { email: 'trip@example.com', password: 'wrong' } })
  for (let i = 0; i < 8; i += 1) expect((await attempt()).status()).toBe(401)
  expect((await attempt()).status()).toBe(429)
  expect((await request.get('/api/me')).status()).toBe(401)
})

test('a new traveler onboards with a nationality and an EGP budget', async ({ page }) => {
  await page.locator('.place', { hasText: 'Luxor' }).click()
  await signIn(page, 'new')
  await field(page, 'Home country').fill('Egypt')
  await button(page, 'Next').click()
  await expect(field(page, 'Home country')).toBeVisible()
  await page.getByLabel('Nationality').selectOption('EG')
  await button(page, 'Next').click()
  await expect(page.getByLabel('Currency')).toHaveValue('EGP')
  await page.getByLabel('Budget band').selectOption('50000')
  await button(page, 'Finish').click()
  await expect(field(page, 'Destination')).toHaveValue('Luxor')
  await expect(page.locator('.dash')).toContainText('50,000 EGP')
})

test('a planned trip and its itinerary persist and stay private', async ({ page }) => {
  await signIn(page, 'trip')
  await expect(button(page, 'Plan trip')).toBeDisabled()
  await plan(page, 'Aswan')
  await field(page, 'Outbound').fill('Night train')
  await button(page, 'Save').click()
  await expect(page.getByText('Your itinerary is saved.')).toBeVisible()
  await signOut(page)

  await signIn(page, 'other')
  await expect(field(page, 'Destination')).toHaveValue('')
  await signOut(page)

  await signIn(page, 'trip')
  await expect(page.locator('.dash')).toContainText('Egypt → Aswan')
  await expect(page.locator('.dash')).toContainText('March')
  await nav(page, 'Itinerary')
  await expect(field(page, 'Outbound')).toHaveValue('Night train')
})

test('the budget adds up and converts between EGP and EUR', async ({ page }) => {
  await page.route('**/api/rate', (route) => route.fulfill({ status: 503, json: { ok: false } }))
  await signIn(page, 'budget')
  await nav(page, 'Budget')
  await field(page, 'Transport').fill('10000')
  await field(page, 'Food').fill('5000')
  const total = page.locator('form h2')
  await expect(total).toContainText('15,000 EGP')

  await page.getByLabel('Currency').selectOption('EUR')
  await expect(page.getByText('The exchange rate is unavailable')).toBeVisible()
  await expect(page.getByLabel('Currency')).toHaveValue('EGP')

  await page.unroute('**/api/rate')
  await page.getByLabel('Currency').selectOption('EUR')
  await expect(total).toContainText('300 EUR')
  await saved(page, '/api/budget', () => button(page, 'Save').click())
  await nav(page, 'Dashboard')
  await expect(page.locator('.dash')).toContainText('300 EUR')
  await expect(page.locator('.dash')).toContainText('1,700 EUR')
})

test('follow-ups track preparation and keep feedback', async ({ page }) => {
  await signIn(page, 'follow')
  await nav(page, 'Follow-ups')
  await expect(page.getByText('0 / 6 done')).toBeVisible()
  await button(page, 'Open: Choose a destination').click()
  await plan(page, 'Dahab')
  await nav(page, 'Budget')
  await field(page, 'Stay').fill('8000')
  await saved(page, '/api/budget', () => button(page, 'Save').click())
  await nav(page, 'Follow-ups')
  for (const task of ['Check passport and visa', 'Book transport', 'Book a place to stay']) {
    await saved(page, '/api/followups', () => page.getByLabel(task).click())
    await expect(page.getByLabel(task)).toBeChecked()
  }
  await expect(page.getByText('Everything is ready')).toBeVisible()
  await page.getByLabel('How was your trip?').selectOption('5')
  await page.getByLabel('Anything to add?').fill('Great diving')
  await button(page, 'Send feedback').click()
  await expect(page.getByText('your feedback is saved')).toBeVisible()
  await nav(page, 'Dashboard')
  await nav(page, 'Follow-ups')
  await expect(page.getByText('6 / 6 done')).toBeVisible()
  await expect(page.getByLabel('Anything to add?')).toHaveValue('Great diving')
})

test('changing nationality keeps the trip, and only admins see users', async ({ page }) => {
  await signIn(page, 'nation')
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Users' })).toHaveCount(0)
  await plan(page, 'Hurghada')
  await nav(page, 'Trip details')
  await page.getByLabel('Nationality').selectOption('RU')
  await saved(page, '/api/survey', () => button(page, 'Save').click())
  const status = await page.evaluate(async () => (await fetch('/api/admin/users', { headers: { authorization: `Bearer ${sessionStorage.getItem('asiiya-token')}` } })).status)
  expect(status).toBe(403)
  await signOut(page)

  await signIn(page, 'nation')
  await expect(field(page, 'Destination')).toHaveValue('Hurghada')
  await signOut(page)

  await signIn(page, 'admin', 'e2e-admin')
  await nav(page, 'Users')
  await expect(page.getByRole('listitem').filter({ hasText: 'Russia' })).toHaveCount(1)
  await field(page, 'Email').fill('added@example.com')
  await field(page, 'Password').fill('e2e-pass')
  await saved(page, '/api/admin/users', () => button(page, 'Add traveler').click())
  await signOut(page)
  await signIn(page, 'added')
  await expect(page.getByRole('heading', { name: 'Welcome to Asiiya' })).toBeVisible()
})

test('every page fits a phone, including the story and chat', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(await fits()).toBe(true)
  await signIn(page, 'mobile')
  await expect(page.getByRole('navigation')).toBeVisible()
  for (const item of await page.getByRole('navigation').getByRole('button').all()) {
    await item.click()
    await expect(item).toHaveAttribute('aria-current', 'page')
    expect(await fits(), await item.textContent()).toBe(true)
  }
  await nav(page, 'Story')
  await expect(page.getByRole('heading', { name: 'Yasser Ahmed Mohamed' })).toBeVisible()
  await imagesLoad(page.locator('.owner img'), 3)
  await nav(page, 'Talk')
  await page.getByLabel('Say something').fill('Hello')
  await button(page, 'Send').click()
  await expect(page.getByText('Grok is not connected.')).toBeVisible()
})

test('the footer shows copyright and contact details', async ({ page }) => {
  const footer = page.getByRole('contentinfo')
  await expect(footer).toContainText(`© ${new Date().getFullYear()} Asiiya`)
  await expect(footer.getByRole('link', { name: 'info@asya-holidays.com' })).toHaveAttribute('href', 'mailto:info@asya-holidays.com')
  await button(page, 'Русский').click()
  await expect(footer.getByRole('heading', { name: 'Свяжитесь с нами' })).toBeVisible()
})

test('search engines get metadata, a sitemap and a language link', async ({ page, request }) => {
  await page.goto('/?lang=kk')
  await expect(page).toHaveTitle(/Мысыр/)
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /Мысыр/)
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap:')
  expect(await (await request.get('/sitemap.xml')).text()).toContain('?lang=ar')
  const html = await (await request.get('/')).text()
  expect(html).toContain('application/ld+json')
  expect(html).not.toContain('%SITE%')
  expect((await request.get('/brand/share.jpg')).headers()['content-type']).toContain('image/jpeg')
})
