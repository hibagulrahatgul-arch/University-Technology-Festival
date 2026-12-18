const { chromium } = require('playwright-core')
const { listenWithStore, seed } = require('../backend/server')
const assert = require('node:assert/strict')
async function run() {
  let d = seed()
  const server = listenWithStore({
    async findOne() {
      return structuredClone(d)
    },
    async replaceOne(_, v) {
      d = v
      return { matchedCount: 1 }
    },
  })
  await require('node:events').once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    for (const width of [390, 1280]) {
      const p = await browser.newPage({ viewport: { width, height: 850 } })
      p.setDefaultTimeout(15000)
      p.on('pageerror', console.error)
      async function visit(path, heading) {
        await p.goto(url + path)
        await p.getByRole('heading', { name: heading, exact: true }).first().waitFor()
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          path,
        )
      }
      await visit('/', 'University Technology Festival')
      const codes = async () =>
        p
          .locator('article header')
          .evaluateAll((nodes) => nodes.map((n) => n.textContent.split(' ')[0]))
      assert.deepEqual(await codes(), ['UT03', 'UT04', 'UT05'])
      await visit('/events', 'Events')
      assert.deepEqual(await codes(), ['UT05', 'UT06', 'UT07', 'UT08', 'UT01', 'UT02'])
      await p.getByText('8 results').waitFor()
      assert.equal(await p.locator('article').count(), 6)
      await p.getByText('Next', { exact: true }).click()
      assert.equal(await p.locator('article').count(), 2)
      for (const sort of ['Fee ↑', 'Fee ↓', 'Closing Time ↑', 'Closing Time ↓']) {
        await p.getByLabel('Sort').selectOption({ label: sort })
        assert.equal((await codes())[0], sort.endsWith('↑') ? 'UT01' : 'UT08')
      }
      await p.getByLabel('State').selectOption({ label: 'Open' })
      await p.getByLabel('Format').selectOption({ label: 'Competition' })
      await p.getByLabel('Title').fill(' SPRINT ')
      assert.deepEqual(await codes(), ['UT03'])
      await p.getByLabel('Title').fill('missing')
      await p.getByText('No matching events.').waitFor()
      await p.getByText('Clear Filters').click()
      assert.equal((await codes())[0], 'UT05')
      await p.getByLabel('Title').fill(' robot ')
      await p.getByText('1 results').waitFor()
      await p.locator('article a').click()
      await p.getByText('Event Details').first().waitFor()
      await p.getByRole('button', { name: '← Back' }).click()
      await p.getByText('1 results').waitFor()
      assert.deepEqual(await codes(), ['UT01'])
      await visit('/register', 'Register')
      for (const [name, value] of Object.entries({
        name: 'Student',
        email: 'student' + width + '@example.org',
        password: require('crypto').randomUUID(),
        university: 'Campus',
      }))
        await p.locator('[name=' + name + ']').fill(value)
      await p.locator('form button').click()
      await p.getByRole('heading', { name: 'Participant Dashboard' }).waitFor()
      await visit('/profile', 'My Profile')
      await p.getByLabel('University').fill('Main Campus')
      await p.locator('form button').click()
      await p.getByText(/Main Campus/).waitFor()
      await p.reload()
      await p.getByText(/Main Campus/).waitFor()
      await p.getByText('Sign Out').click()
      await p.getByText('Sign In').waitFor()
      for (const [key, paths] of [
        ['admin', ['admin', 'users']],
        ['studio', ['organizer', 'manage']],
      ]) {
        await visit('/login', 'Sign In')
        await p.getByLabel('Email').fill(key + '@p04.example')
        await p.getByLabel('Password').fill(process.env[key.toUpperCase() + '_PASSWORD'])
        await p.locator('form button').click()
        await p.getByText('Sign Out').waitFor()
        for (const path of paths)
          await visit(
            '/' + path,
            {
              admin: 'Admin Dashboard',
              users: 'Users',
              organizer: 'Organizer Dashboard',
              manage: 'Manage Events',
            }[path],
          )
        if (key === 'studio') {
          const code = 'DEMO' + width
          await p.getByText('Create Event').click()
          for (const [name, value] of Object.entries({
            code,
            title: 'Test workshop',
            description: 'Sample',
            capacity: '26',
            fee: '4000',
            opening: '2027-01-10T12:00',
            closing: '2027-01-11T12:00',
          }))
            await p.locator('form [name=' + name + ']').fill(value)
          await p.getByText('Save', { exact: true }).click()
          const record = p.locator('article').filter({ hasText: code })
          await record.getByText('Draft').waitFor()
          await record.getByText('Publish', { exact: true }).click()
          await record.getByText('Upcoming').waitFor()
          await record.getByText('Unpublish').click()
          await record.getByText('Draft').waitFor()
        }
        await p.getByText('Sign Out').click()
        await p.getByText('Sign In').waitFor()
      }
      await p.close()
      console.log(width, 'passed')
    }
  } finally {
    await browser.close()
    server.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exit(1)
})
