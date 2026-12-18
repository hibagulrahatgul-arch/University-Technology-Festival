const { chromium } = require('playwright-core')
const app = require('../backend/server')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
async function run() {
  const d = app.seed()
  const pw = randomUUID()
  for (const name of ['Ada', 'Sam', 'Lee'])
    app.account(
      d,
      {
        name,
        email: name.toLowerCase() + '@sample.test',
        password: pw,
        division: 'B',
        university: 'Campus',
      },
      'Participant',
    )
  let data = d
  const server = app.listenWithStore({
    async findOne() {
      return structuredClone(data)
    },
    async replaceOne(_, next) {
      data = next
      return { matchedCount: 1 }
    },
  })
  await require('events').once(server, 'listening')
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const url = 'http://127.0.0.1:' + server.address().port
    const p = await browser.newPage({ viewport: { width: 390, height: 840 } })
    p.setDefaultTimeout(10000)
    p.on('dialog', (dialog) => dialog.accept('Test withdrawal'))
    p.on('pageerror', console.error)
    const click = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const visit = async (path) => {
      await p.goto(url + path)
      await p.locator('h1').first().waitFor()
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path)
    }
    async function login(key) {
      await visit('/login')
      await p
        .getByLabel('Email')
        .fill(key + (key === 'labs' ? '@p04.example' : '@sample.test'))
      await p.getByLabel('Password').fill(key === 'labs' ? process.env.LABS_PASSWORD : pw)
      await click('Sign In')
      await p.getByText('Sign Out').waitFor()
    }
    const logout = async () => {
      await click('Sign Out')
      await p.getByText('Sign In').waitFor()
    }
    const saved = async () => {
      await p.locator('.flash').waitFor()
    }
    async function action(name) {
      await Promise.all([p.waitForEvent('framenavigated'), click(name)])
      await saved()
    }
    await login('ada')
    await visit('/events/UT04')
    await action('Request Place')
    await visit('/participant/entries')
    await action('Withdraw Entry')
    await visit('/events/UT03')
    await p.getByLabel('Team name').fill('Signals')
    await action('Create Team')
    await visit('/participant/teams')
    for (const key of ['sam', 'lee']) {
      await p.getByLabel('Participant email').fill(key + '@sample.test')
      await action('Invite Member')
    }
    await logout()
    for (const key of ['sam', 'lee']) {
      await login(key)
      await visit('/participant/invitations')
      await action('Accept')
      await visit('/participant/notifications')
      await action('Mark All as Read')
      await logout()
    }
    await login('lee')
    await visit('/participant/notifications')
    await p.getByText('0 unread', { exact: false }).first().waitFor()
    assert.equal(await p.getByRole('button', { name: 'Mark as Read', exact: true }).count(), 0)
    await logout()
    await login('ada')
    await visit('/participant/teams')
    await action('Submit Team Entry')
    await logout()
    await login('labs')
    await visit('/organizer/events/UT03/entries')
    await p.getByText('Signals', { exact: true }).waitFor()
    await action('Withdraw Entry')
    await p
      .getByText(/Test withdrawal/)
      .first()
      .waitFor()
    console.log('Participant and organizer flows passed')
  } finally {
    await browser.close()
    server.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
