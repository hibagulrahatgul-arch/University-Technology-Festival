const { test } = require('node:test'),
  assert = require('node:assert/strict')
const { state, validate } = require('./policy')
const { seed, listenWithStore } = require('./server')
for (const key of ['ADMIN', 'STUDIO', 'LABS'])
  process.env[key + '_PASSWORD'] = require('node:crypto').randomUUID()
delete process.env.FRESH
const data = seed()
test('P04 draft validation including calendar and whole-number bounds', () => {
  const { change } = require('./policy')
  const event = { ...data.events[4], code: 'CHECK1' }
  const create = (fields) =>
    change(structuredClone(data), data.users[1], 'create', { ...event, ...fields })
  for (const patch of [
    { capacity: 0 },
    { capacity: 27 },
    { capacity: 1.5 },
    { fee: -1 },
    { fee: 4001 },
    { fee: 0.5 },
    { code: 'lower' },
    { code: 'NO-' },
    { title: ' ' },
    { description: ' ' },
    { format: 'Other' },
    { opening: event.closing },
    { closing: data.date + 'T00:00' },
    { opening: '2027-01-01T00:00:01' },
    { opening: '2026-02-30T12:00' },
  ])
    assert.throws(() => create(patch), JSON.stringify(patch))
  create({ capacity: 1, fee: 0 })
  create({ capacity: 26, fee: 4000, closing: '2027-01-14T23:59' })
})
test('opening inclusive and closing exclusive', () => {
  const e = data.events[0]
  assert.equal(state(e, e.opening), 'Open')
  assert.equal(state(e, e.closing), 'Closed')
})
test('future overlaps, adjacent windows and exemptions', () => {
  const d = structuredClone(data)
  const e = d.events[4]
  d.events = [e, { ...e }, { ...e }]
  assert.throws(() => validate(d), /three/)
  d.events[2].opening = e.closing
  d.events[2].closing = '2027-01-14T12:00'
  validate(d)
  d.events[2] = { ...e, format: 'Workshop' }
  validate(d)
  d.events[2] = { ...e, owner: 'other' }
  validate(d)
})
test('API authorization and atomic rejection', async (t) => {
  let d = structuredClone(data)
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
  t.after(() => server.close())
  const api = require('axios').create({
    baseURL: 'http://127.0.0.1:' + server.address().port + '/api/',
  })
  const login = async (key) => ({
    headers: {
      Authorization:
        'Bearer ' +
        (
          await api.post('login', {
            email: key + '@p04.example',
            password: process.env[key.toUpperCase() + '_PASSWORD'],
          })
        ).data.token,
    },
  })
  const org = await login('studio'),
    admin = await login('admin')
  const e = d.events[4]
  await assert.rejects(api.post('edit', { ...e, fee: 300 }, admin))
  await assert.rejects(api.post('publish', { code: 'UT07' }, org))
  await assert.rejects(api.post('config', { date: '2027-01-16', title: 'Change' }, admin))
  await assert.rejects(api.post('clock', { clock: d.clock }, admin))
  for (const code of ['T1', 'T2']) await api.post('create', { ...e, code }, org)
  await api.post('publish', { code: 'T1' }, org)
  await api.post(
    'edit',
    { ...e, code: 'T2', opening: e.closing, closing: '2027-01-14T12:00' },
    org,
  )
  await api.post('publish', { code: 'T2' }, org)
  const snapshot = structuredClone(d)
  await assert.rejects(api.post('edit', { ...e, code: 'T2' }, org))
  assert.deepEqual(d, snapshot)
  await api.post('unpublish', { code: 'T2' }, org)
  await api.post('edit', { ...e, code: 'T2' }, org)
  const before = structuredClone(d)
  await assert.rejects(api.post('publish', { code: 'T2' }, org))
  assert.deepEqual(d, before)
  assert.equal((await api.get('data')).data.events.length, 9)
  await api.post('unpublish', { code: 'T1' }, org)
  await api.post('publish', { code: 'T2' }, org)
  await api.post('clock', { clock: e.closing }, admin)
  assert.equal(
    (await api.get('data')).data.events.find((v) => v.code === e.code).state,
    'Closed',
  )
  await assert.rejects(api.post('unpublish', { code: e.code }, org))
  await api.post(
    'edit',
    { code: e.code, title: 'Updated', description: 'Updated details' },
    org,
  )
  await assert.rejects(api.post('edit', { ...e, fee: 10 }, org))
  await api.post('logout', {}, org)
  assert.equal((await api.get('data', org)).data.me, undefined)
})
test('fresh configuration, clock initialization and permanent date lock', async (t) => {
  process.env.FRESH = '1'
  let d = seed()
  delete process.env.FRESH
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
  t.after(() => server.close())
  const api = require('axios').create({
    baseURL: 'http://127.0.0.1:' + server.address().port + '/api/',
  })
  const login = async (key) => ({
    headers: {
      Authorization:
        'Bearer ' +
        (
          await api.post('login', {
            email: key + '@p04.example',
            password: process.env[key.toUpperCase() + '_PASSWORD'],
          })
        ).data.token,
    },
  })
  const admin = await login('admin'),
    org = await login('studio')
  await api.post('config', { title: 'Festival', date: '2027-01-18' }, admin)
  await api.post('clock', { clock: '2027-01-01T00:00' }, admin)
  const event = data.events[4]
  await api.post('create', event, org)
  await assert.rejects(api.post('config', { title: 'Festival', date: '2027-01-11' }, admin))
  await api.post('publish', { code: event.code }, org)
  await api.post('unpublish', { code: event.code }, org)
  await assert.rejects(api.post('config', { title: 'Festival', date: '2027-01-19' }, admin))
  assert.equal(d.date, '2027-01-18')
})
