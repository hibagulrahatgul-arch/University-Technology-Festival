const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { seed, listenWithStore } = require('./server')
test('participant-only registration, shared email uniqueness and judge isolation', async (t) => {
  for (const key of ['ADMIN', 'STUDIO', 'LABS']) process.env[key + '_PASSWORD'] = randomUUID()
  delete process.env.FRESH
  let data = seed()
  const server = listenWithStore({
    async findOne() {
      return structuredClone(data)
    },
    async replaceOne(_, next) {
      data = next
      return { matchedCount: 1 }
    },
  })
  await require('node:events').once(server, 'listening')
  t.after(() => server.close())
  const api = require('axios').create({
    baseURL: 'http://127.0.0.1:' + server.address().port + '/api/',
  })
  const auth = async (path, body) => ({
    headers: { Authorization: 'Bearer ' + (await api.post(path, body)).data.token },
  })
  const admin = await auth('login', {
    email: 'admin@p04.example',
    password: process.env.ADMIN_PASSWORD,
  })
  const judge = {
    name: 'Judge One',
    email: 'judge@example.org',
    password: randomUUID(),
    role: 'Judge',
  }
  await api.post('user', judge, admin)
  const student = {
    ...judge,
    email: 'student@example.org',
    role: 'Admin',
    division: 'B',
    university: 'Campus',
  }
  await assert.rejects(
    api.post('register', { ...student, email: ' JUDGE@example.org ' }),
    (e) => e.response.data.error.includes('already'),
  )
  const participant = await auth('register', student)
  assert.equal((await api.get('data', participant)).data.me.role, 'Participant')
  const session = await auth('login', judge)
  const view = (await api.get('data', session)).data
  assert.equal(view.me.name, judge.name)
  assert.equal(view.me.role, 'Judge')
  assert.equal(view.users, undefined)
  const before = structuredClone(data)
  for (const path of ['user', 'create', 'config', 'profile', 'clock', 'unpublish']) {
    await assert.rejects(
      api.post(path, judge, session),
      (e) => e.response.data.error === 'Access denied.',
    )
  }
  assert.deepEqual(data, before)
})
