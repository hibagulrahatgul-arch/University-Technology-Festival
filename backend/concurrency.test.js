const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const app = require('./server')
const { storage } = require('./storage')
const { MongoClient } = require('mongodb')
test(
  'Atlas: serialized requests, atomic notices and roster constraints',
  { skip: process.env.TEST_ATLAS !== '1' },
  async (t) => {
    const name = 'p04_test_' + randomUUID().replaceAll('-', '').slice(0, 20)
    const uri = process.env.MONGODB_URI
    const cleanup = new MongoClient(uri)
    let store, server
    t.after(async () => {
      server?.close()
      await store?.close()
      if (/^p04_test_[a-f0-9]{20}$/.test(name)) await cleanup.db(name).dropDatabase()
      await cleanup.close()
    })
    const ids = ['admin', 'x', 'y', 'z', 'p', 'q', 'r', 's', 't', 'v']
    const users = ids.map((id, i) => ({
      id,
      name: id,
      email: id + '@example.org',
      role: i ? 'Participant' : 'Admin',
      division: 'B',
    }))
    const sessions = ids.map((uid) => ({
      uid,
      token: randomUUID(),
      until: Date.now() + 3600000,
    }))
    const events = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'].map((code) => ({
      code,
      owner: code,
      title: code,
      format: 'FGH'.includes(code) ? 'Competition' : 'Workshop',
      opening: '2027-01-01T00:00',
      closing: '2027-01-09T00:00',
      published: true,
      capacity: 1,
      fee: 0,
    }))
    const seed = () => ({
      _id: 'P04',
      version: 0,
      date: '2027-01-10',
      clock: '2027-01-02T00:00',
      users,
      sessions,
      events,
    })
    store = await storage(uri, seed, name)
    server = app.listenWithStore(store)
    await require('events').once(server, 'listening')
    async function post(uid, action, b) {
      const response = await fetch(
        'http://127.0.0.1:' + server.address().port + '/api/' + action,
        {
          method: 'POST',
          headers: {
            authorization: 'Bearer ' + sessions.find((s) => s.uid === uid).token,
            'content-type': 'application/json',
          },
          body: JSON.stringify(b),
        },
      )
      const data = await response.json()
      if (response.status >= 500) throw Error('Storage failure: ' + action)
      return data
    }
    const submit = (u, code) => post(u, 'submit', { code })
    const race = async (...requests) => {
      const results = await Promise.all(requests)
      assert.equal(results.filter((r) => !r.error).length, 1, JSON.stringify(results))
      return results.find((r) => !r.error)
    }
    const pair = await Promise.all([submit('x', 'A'), submit('y', 'A')])
    assert.deepEqual(pair.map((r) => r.decision).sort(), ['Confirmed', 'Waiting'])
    const first = pair.findIndex((r) => r.decision === 'Confirmed')
    const withdraw = () => post(['x', 'y'][first], 'withdraw', { id: pair[first].entryId })
    await race(withdraw(), withdraw())
    await race(submit('z', 'B'), submit('z', 'B'))
    assert.equal((await submit('z', 'C')).decision, 'Confirmed')
    await race(submit('z', 'D'), submit('z', 'E'))
    const create = (u, code) => post(u, 'create-team', { code, name: u })
    const invite = (id, u) =>
      post('p', 'invite', { id, email: u + '@example.org' }).then((r) => r.invitationId)
    const accept = (u, id) => post(u, 'accept', { id })
    const team = (await create('p', 'F')).teamId
    for (const u of ['q', 'r', 's']) assert.ok(!(await accept(u, await invite(team, u))).error)
    const [a, b] = await Promise.all([invite(team, 't'), invite(team, 'v')])
    await race(accept('t', a), accept('v', b))
    const g = (await create('p', 'G')).teamId
    const h = (await create('q', 'G')).teamId
    await race(
      accept('r', await invite(g, 'r')),
      accept('r', (await post('q', 'invite', { id: h, email: 'r@example.org' })).invitationId),
    )
    const [entry, clock] = await Promise.all([
      submit('s', 'J'),
      post('admin', 'clock', { clock: '2027-01-09T00:00' }),
    ])
    assert.ok(!clock.error)
    assert.ok(entry.error || entry.decision === 'Confirmed')
    await store.run(false, (d) => {
      assert.equal(d.notices.filter((n) => n.type === 'Promoted to confirmed').length, 1)
      assert.equal(d.entries.filter((x) => x.code === 'A' && x.active).length, 1)
      assert.equal(d.entries.filter((x) => x.roster[0].id === 'z').length, 3)
      assert.equal(d.teams.find((t) => t._id === team).members.length, 5)
      assert.equal(d.teams.filter((t) => t.code === 'G' && t.members.includes('r')).length, 1)
    })
  },
)
