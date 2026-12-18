require('dotenv').config({ quiet: true })
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { state } = require('../backend/policy')
async function verify() {
  const url = new URL(process.argv[2])
  const local = ['127.0.0.1', 'localhost'].includes(url.hostname)
  assert(local || url.protocol === 'https:', 'HTTPS required')
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({
        baseURL: url.origin,
        viewport: { width, height: 850 },
      })
      const page = await context.newPage()
      page.setDefaultTimeout(45000)
      await page.route('**/api/**', (route) =>
        new URL(route.request().url()).origin === url.origin
          ? route.continue()
          : route.abort(),
      )
      const response = await context.request.get('/api/data', { maxRedirects: 0 })
      assert(response.ok())
      const { events, clock, date } = await response.json()
      assert(events.length >= 7)
      for (const format of ['Workshop', 'Competition'])
        assert(
          events.some(
            (e) => e.format === format && e.state === 'Open' && Number.isInteger(e.vacancies),
          ),
        )
      assert(Date.parse(date + 'T00:00Z') - Date.parse(clock + 'Z') >= 7 * 86400000)
      assert.deepEqual(
        new Set(events.map((e) => e.format)),
        new Set(['Competition', 'Workshop']),
      )
      assert.deepEqual(
        new Set(events.map((e) => e.state)),
        new Set(['Open', 'Upcoming', 'Closed']),
      )
      for (const e of events) assert(e.published && e.state === state(e, clock))
      await page.goto('/')
      await page.getByText('Next registration deadlines').waitFor()
      const deadlines = events
        .filter((e) => e.closing > clock)
        .sort((a, b) =>
          a.closing === b.closing
            ? a.code < b.code
              ? 1
              : -1
            : a.closing < b.closing
              ? -1
              : 1,
        )
        .slice(0, 3)
      assert.deepEqual(
        await page.locator('article a').evaluateAll((nodes) => nodes.map((n) => n.pathname)),
        deadlines.map((e) => '/events/' + e.code),
      )
      for (const key of ['admin', 'studio', 'labs', 'participant']) {
        const secret = process.env[key.toUpperCase() + '_PASSWORD']
        assert(secret, 'Set test credentials locally')
        await page.goto('/login')
        assert.equal(new URL(page.url()).origin, url.origin)
        await page
          .getByLabel('Email')
          .fill(key === 'participant' ? process.env.PARTICIPANT_EMAIL : key + '@p04.example')
        await page.getByLabel('Password').fill(secret)
        await page.locator('form button').click()
        const heading =
          key === 'participant'
            ? 'Participant Dashboard'
            : key === 'admin'
              ? 'Admin Dashboard'
              : 'Organizer Dashboard'
        await page.getByRole('link', { name: heading }).click()
        await page.getByRole('heading', { name: heading }).waitFor()
        await page.reload()
        await page.getByRole('heading', { name: heading }).waitFor()
        if (key === 'participant') {
          for (const [route, label] of [
            ['teams', 'My Teams'],
            ['entries', 'My Entries'],
            ['notifications', 'Notifications'],
            ['invitations', 'Invitations'],
          ]) {
            await page.goto('/participant/' + route)
            await page.getByRole('heading', { name: label, exact: true }).waitFor()
          }
        } else if (key !== 'admin') {
          await page.goto('/manage')
          await page.getByText('View Entries', { exact: true }).first().click()
          await page.getByRole('heading', { name: 'Event Entries', exact: true }).waitFor()
          await page.locator('.stats').first().waitFor()
        }
        await page.getByText('Sign Out').click()
        await page.getByText('Sign In').waitFor()
      }
      await context.close()
      console.log(width, 'passed', events.length, 'published events')
    }
  } finally {
    await browser.close()
  }
}
verify().catch((e) => {
  console.error(
    e.name,
    'Verification failed',
    e.stack.split('\n').find((line) => line.includes('verify.js:')),
  )
  process.exitCode = 1
})
