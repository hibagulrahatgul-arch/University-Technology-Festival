const { check, str, state } = require('./policy')
const { uid } = require('./models')
const active = (e) => ['Confirmed', 'Waiting'].includes(e.status)
const includes = (entry, id) => entry.roster.some((m) => m.id === id)
const remaining = (d, id) =>
  3 - d.entries.filter((x) => x.status === 'Confirmed' && includes(x, id)).length
const blockers = (d, e) =>
  e.roster
    .filter((m) => remaining(d, m.id) <= 0)
    .map((m) => ({ ...m, count: 3 - remaining(d, m.id) }))
// Team ki lock state active entry se derive hoti hai. Is se withdrawal par stale lock nahi rehta.
const teamEntry = (d, t) => d.entries.find((e) => e.teamId === t._id && active(e))
const membership = (d, code, id) =>
  d.teams.find((t) => t.code === code && t.members.includes(id))
const person = (d, id) => {
  const { name, division } = d.users.find((u) => u.id === id)
  return { id, name, division }
}
const queue = (d, code) =>
  d.entries
    .filter((e) => e.code === code && e.status === 'Waiting')
    .sort(
      (a, b) =>
        'BCA'.indexOf(a.division) - 'BCA'.indexOf(b.division) || a.sequence - b.sequence,
    )
function stats(d, event) {
  const occupancy = d.entries.filter(
    (x) => x.code === event.code && x.status === 'Confirmed',
  ).length
  return {
    occupancy,
    vacancies: event.capacity - occupancy,
    queueSize: queue(d, event.code).length,
  }
}
function notify(d, record, type, recipients, time = d.clock) {
  const event = d.events.find((e) => e.code === record.code)
  for (const recipient of new Set(recipients)) {
    const key = [record._id, type, recipient].join('/')
    check(!d.notices.some((n) => n.key === key), 'This change was already recorded.')
    d.noticeSeq = (d.noticeSeq || 0) + 1
    d.notices.push({
      _id: uid(),
      recipient,
      type,
      code: event.code,
      title: event.title,
      teamId: record.teamId,
      teamName: record.teamName,
      entryId: record.roster ? record._id : undefined,
      message: [
        event.code,
        type,
        record.teamName,
        record.roster ? record._id : record.teamId,
        record.reason,
      ]
        .filter(Boolean)
        .join(' · '),
      time,
      sequence: d.noticeSeq,
      read: false,
      key,
    })
  }
}
function announce(d, e, type, time) {
  notify(
    d,
    e,
    type,
    e.roster.map((m) => m.id),
    time,
  )
}
function expireInvites(d, match, time = d.clock) {
  for (const i of d.invitations)
    if (i.status === 'Pending' && match(i)) {
      i.status = 'Expired'
      i.outcomeAt = time
    }
}
function closeEvents(d, next) {
  const crossed = d.events
    .filter((e) => e.published && d.clock < e.closing && e.closing <= next)
    .sort((a, b) => a.closing.localeCompare(b.closing))
  for (const { code, closing } of crossed) {
    expireInvites(d, (i) => i.code === code, closing)
    for (const x of queue(d, code)) {
      Object.assign(x, { active: false, status: 'Expired', expiredAt: closing })
      announce(d, x, 'Waiting list expired', closing)
    }
  }
}
// Pehle event code, phir B/C/A aur phir request sequence. Blocked claim ko remove nahi karna.
function settle(d) {
  const open = d.events
    .filter((e) => state(e, d.clock) === 'Open')
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
  for (const event of open) {
    let seats = stats(d, event).vacancies
    for (const x of queue(d, event.code)) {
      if (!seats) break
      if (blockers(d, x).length) continue
      x.status = 'Confirmed'
      x.confirmedAt = d.clock
      announce(d, x, 'Promoted to confirmed')
      seats--
    }
  }
}
function submit(d, user, event) {
  const competition = event.format === 'Competition'
  const team = competition ? membership(d, event.code, user.id) : null
  if (competition) {
    check(team?.captain === user.id, 'Only the current captain can submit a team.')
    check(!teamEntry(d, team), 'Team already registered.')
    check(
      team.members.length >= 3 && team.members.length <= 5,
      'A team needs 3 to 5 accepted members.',
    )
  }
  const members = team ? team.members : [user.id]
  check(
    !d.entries.some(
      (e) => active(e) && e.code === event.code && members.some((id) => includes(e, id)),
    ),
    'An active entry already exists.',
  )
  settle(d)
  const available = stats(d, event).vacancies > 0
  check(
    !available || members.every((id) => remaining(d, id) > 0),
    'Confirmed limit reached by one or more members (3 entries).',
  )
  d.entrySeq = (d.entrySeq || 0) + 1
  const entry = {
    _id: uid(),
    code: event.code,
    format: event.format,
    teamId: team?._id,
    teamName: team?.name,
    roster: members.map((id) => person(d, id)),
    captain: team?.captain,
    division: user.division,
    sequence: d.entrySeq,
    submittedAt: d.clock,
    active: true,
    status: available ? 'Confirmed' : 'Waiting',
  }
  if (available) entry.confirmedAt = d.clock
  d.entries.push(entry)
  if (team) expireInvites(d, (i) => i.teamId === team._id)
  announce(d, entry, available ? 'Entry confirmed' : 'Added to waiting list')
  return { decision: entry.status, entryId: entry._id, ...stats(d, event) }
}
function withdraw(d, user, body) {
  const x = d.entries.find((e) => e._id === body.id)
  check(x && active(x), 'Entry unavailable or already withdrawn.')
  const event = d.events.find((e) => e.code === x.code)
  check(state(event, d.clock) === 'Open', 'Registration is closed.')
  if (user.role === 'Organizer') {
    check(event.owner === user.id, 'Access denied.')
    check(
      typeof body.reason === 'string' && body.reason.trim(),
      'A withdrawal reason is required.',
    )
    x.reason = str(body.reason)
  } else
    check(
      user.role === 'Participant' && user.id === (x.captain || x.roster[0].id),
      'Only the entrant or recorded captain can withdraw.',
    )
  Object.assign(x, {
    status: 'Withdrawn',
    active: false,
    withdrawnAt: d.clock,
    withdrawnBy: user.id,
  })
  announce(d, x, 'Entry withdrawn')
  settle(d)
  return { decision: 'Withdrawn', ...stats(d, event) }
}
module.exports = {
  submit,
  withdraw,
  closeEvents,
  notify,
  expireInvites,
  stats,
  queue,
  person,
  remaining,
  blockers,
  teamEntry,
  membership,
  includes,
  active,
  settle,
}
