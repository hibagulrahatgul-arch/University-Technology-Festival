const test = require('node:test')
const assert = require('node:assert/strict')
const { mutate, view } = require('./controller')
const { closeEvents, queue, remaining, blockers, teamEntry } = require('./registration')
const { read } = require('./routes')
function setup() {
  const users = 'abcdefghijklmno'
    .split('')
    .map((id, i) => ({
      id,
      name: id,
      role: 'Participant',
      division: 'ABC'[i % 3],
      email: id + '@test.example',
    }))
  users.push(
    { id: 'owner', role: 'Organizer' },
    { id: 'other', role: 'Organizer' },
    { id: 'admin', role: 'Admin' },
  )
  const events = ['1', '10', '2', '3', '4', '5', '6', '7', 'X', 'Y', 'Z'].map((code) => ({
    code,
    title: code,
    owner: 'owner',
    format: 'XYZ'.includes(code) ? 'Competition' : 'Workshop',
    published: true,
    capacity: 1,
    opening: '2027-01-01T00:00',
    closing: '2027-01-10T00:00',
  }))
  const d = {
    users,
    events,
    clock: '2027-01-02T00:00',
    notices: [],
    entries: [],
    teams: [],
    invitations: [],
  }
  const user = (id) => users.find((u) => u.id === id)
  const run = (id, a, b) => mutate(d, user(id), a, b)
  const enter = (id, code) => run(id, 'submit', { code })
  const form = (id, code = 'X') => run(id, 'create-team', { code, name: 'Team ' + id }).teamId
  const invite = (captain, id, u) =>
    run(captain, 'invite', { id, email: ' ' + u.toUpperCase() + '@test.example ' })
      .invitationId
  const join = (c, t, u) => run(u, 'accept', { id: invite(c, t, u) })
  const withdraw = (u, x, reason) => run(u, 'withdraw', { id: x.entryId, reason })
  return { d, user, run, enter, form, invite, join, withdraw }
}
test('workshop eligibility and permanent allowance across closed events', () => {
  const { d, enter, withdraw } = setup()
  d.events[0].published = false
  d.events[1].opening = '2027-01-04T00:00'
  d.events[2].closing = d.clock
  for (const code of ['1', '10', '2']) assert.throws(() => enter('a', code))
  const x = enter('a', '3')
  assert.equal(x.occupancy, 1)
  assert.throws(() => enter('a', '3'))
  enter('a', '4')
  enter('a', '5')
  d.events[3].closing = d.clock
  assert.throws(() => withdraw('a', x))
  assert.equal(remaining(d, 'a'), 0)
  assert.throws(() => enter('a', '6'))
  enter('b', '6')
  const wait = enter('a', '6')
  assert.equal(wait.decision, 'Waiting')
  withdraw('a', wait)
  assert.equal(remaining(d, 'a'), 0)
})
test('B C A, stable ties, skipped claims, promotion time, owner reason and fresh priority', () => {
  const { d, enter, withdraw } = setup()
  const first = enter('f', '1')
  for (const code of ['2', '3', '4']) enter('b', code)
  const requests = ['a', 'b', 'c', 'e'].map((u) => enter(u, '1'))
  const order = () => queue(d, '1').map((x) => x.roster[0].id)
  assert.deepEqual(order(), ['b', 'e', 'c', 'a'])
  assert.throws(() => withdraw('other', first, 'mistake'))
  assert.throws(() => withdraw('owner', first, ' '))
  d.clock = '2027-01-02T01:00'
  withdraw('owner', first, 'resigned')
  const promoted = d.entries.find((x) => x._id === requests[3].entryId)
  assert.equal(promoted.confirmedAt, d.clock)
  assert.equal(promoted.submittedAt, '2027-01-02T00:00')
  assert.deepEqual(order(), ['b', 'c', 'a'])
  const before = structuredClone(d)
  assert.throws(() => withdraw('owner', first, 'again'))
  assert.deepEqual(d, before)
  const old = requests[0]
  withdraw('a', old)
  assert.notEqual(enter('a', '1').entryId, old.entryId)
})
test('festival-wide textual ordering awards only the last available allowance', () => {
  const { enter, withdraw, d } = setup()
  const x = enter('a', '3')
  enter('a', '4')
  enter('a', '5')
  for (const code of ['2', '10']) {
    const seat = enter('b', code)
    enter('a', code)
    withdraw('b', seat)
  }
  withdraw('a', x)
  assert.equal(queue(d, '10').length, 0)
  assert.equal(queue(d, '2').length, 1)
})
test('invitation permissions, outcomes, roster size and per-competition membership', () => {
  const { d, invite, run, form, join, enter, user } = setup()
  assert.throws(() => form('a', '1'))
  d.events.at(-1).opening = '2027-01-03T00:00'
  assert.throws(() => form('a', 'Z'))
  const t = form('a'),
    other = form('b')
  form('a', 'Y')
  assert.throws(() => form('a'))
  assert.throws(() => enter('a', 'X'))
  assert.throws(() => invite('a', t, 'owner'))
  assert.throws(() => invite('b', t, 'd'))
  const id = invite('a', t, 'd')
  assert.throws(() => invite('a', t, 'd'))
  for (const action of ['accept', 'decline', 'revoke'])
    assert.throws(() => run('b', action, { id }))
  run('a', 'revoke', { id })
  run('d', 'decline', { id: invite('a', t, 'd') })
  const expired = invite('b', other, 'd')
  join('a', t, 'd')
  assert.equal(d.invitations.find((i) => i._id === expired).status, 'Expired')
  assert.throws(() => invite('b', other, 'd'))
  invite('b', other, 'e')
  form('e')
  assert.equal(d.invitations.at(-1).status, 'Expired')
  assert.ok(d.notices.some((n) => n.recipient === 'a' && n.type.includes('declined')))
  assert.ok(d.notices.some((n) => n.recipient === 'a' && n.type.includes('accepted')))
  const pending = invite('a', t, 'k')
  for (const u of ['f', 'g', 'h']) join('a', t, u)
  assert.throws(() => run('k', 'accept', { id: pending }))
  assert.throws(() => enter('d', 'X'))
  const x = enter('a', 'X')
  assert.equal(x.occupancy, 1)
  assert.equal(d.invitations.find((i) => i._id === pending).status, 'Expired')
  assert.throws(() => invite('a', t, 'l'))
  assert.throws(() => run('k', 'accept', { id: pending }))
  for (const u of ['a', 'd', 'f', 'g', 'h']) {
    assert.equal(remaining(d, u), 2)
    assert.equal(view(d, user(u)).notices.filter((n) => n.entryId === x.entryId).length, 1)
  }
})
test('locked teams, withdrawal, captain transfer, immutable history and every blocker', () => {
  const { d, invite, run, form, join, enter, user, withdraw } = setup()
  const t = form('a')
  join('a', t, 'b')
  join('a', t, 'c')
  const x = enter('a', 'X')
  const s = form('d')
  join('d', s, 'e')
  join('d', s, 'f')
  for (const u of ['e', 'f'])
    for (const code of ['1', '2', '3']) {
      d.events.find((e) => e.code === code).capacity = 2
      enter(u, code)
    }
  enter('d', 'X')
  assert.equal(blockers(d, queue(d, 'X')[0]).length, 2)
  assert.throws(() => withdraw('b', x))
  assert.throws(() => run('d', 'transfer', { id: s, member: 'e' }))
  assert.throws(() => run('b', 'leave', { id: t }))
  withdraw('a', x)
  assert.throws(() => run('a', 'leave', { id: t }))
  run('a', 'transfer', { id: t, member: 'b' })
  run('a', 'leave', { id: t })
  const old = view(d, user('a')).entries[0]
  assert.equal(old.captain, 'a')
  assert.equal(old.roster.length, 3)
  assert.equal(view(d, user('other')).entries.length, 0)
  assert.throws(() => read('owned/X', { me: user('other'), events: d.events }))
})
test('multiple closing boundaries, waiting team expiry, notices and read isolation', () => {
  const { d, form, join, invite, enter, user, run, withdraw } = setup()
  d.events.at(-2).closing = '2027-01-06T17:30'
  invite('a', form('a', 'Y'), 'b')
  const team = form('a')
  join('a', team, 'b')
  join('a', team, 'c')
  const x = enter('a', 'X')
  const t = form('d')
  join('d', t, 'e')
  join('d', t, 'f')
  enter('d', 'X')
  closeEvents(d, '2027-01-12T00:00')
  d.clock = '2027-01-10T00:00'
  assert.equal(d.invitations[0].outcomeAt, '2027-01-06T17:30')
  assert.equal(d.entries[1].expiredAt, d.clock)
  assert.equal(teamEntry(d, d.teams[1]).status, 'Confirmed')
  assert.ok(!teamEntry(d, d.teams[2]))
  assert.throws(() => run('e', 'leave', { id: t }))
  assert.throws(() => withdraw('a', x))
  assert.throws(() => enter('b', '1'))
  for (const u of ['d', 'e', 'f'])
    assert.equal(
      view(d, user(u)).notices.filter((n) => n.type === 'Waiting list expired').length,
      1,
    )
  const id = view(d, user('f')).notices[0]._id
  assert.throws(() => run('a', 'read', { id }))
  run('f', 'read', { id })
  assert.throws(() => run('f', 'read', { id }))
  run('f', 'read-all', {})
  assert.equal(view(d, user('f')).unread, 0)
})
