const { check, state } = require('./policy')
const reg = require('./registration')
const teams = require('./teams')
function mutate(d, user, action, body) {
  if (action === 'withdraw') return reg.withdraw(d, user, body)
  check(user.role === 'Participant', 'Access denied.')
  if (action === 'read' || action === 'read-all') {
    const notices = d.notices.filter(
      (n) => n.recipient === user.id && (action === 'read-all' || n._id === body.id),
    )
    check(action === 'read-all' || notices.length, 'Notice unavailable.')
    const unread = notices.filter((n) => !n.read)
    check(unread.length, 'Already read.')
    for (const n of unread) {
      n.read = true
      n.readAt = d.clock
    }
    return
  }
  if (action === 'submit') {
    const event = d.events.find((e) => e.code === body.code)
    check(event && state(event, d.clock) === 'Open', 'Choose an open event.')
    return reg.submit(d, user, event)
  }
  return teams(d, user, action, body)
}
function view(d, user) {
  const id = user?.id
  const name = (uid) => d.users.find((u) => u.id === uid)?.name
  const event = (code) => d.events.find((e) => e.code === code)
  const participant = user?.role === 'Participant'
  const owned = user?.role === 'Organizer'
  const entries = d.entries
    .filter((x) => (participant ? reg.includes(x, id) : owned && event(x.code).owner === id))
    .sort((a, b) => b.sequence - a.sequence)
    .map((x) => {
      const waiting = x.status === 'Waiting'
      return {
        ...x,
        title: event(x.code).title,
        position: waiting ? reg.queue(d, x.code).findIndex((q) => q._id === x._id) + 1 : null,
        blockers: waiting && owned ? reg.blockers(d, x) : undefined,
        canWithdraw:
          reg.active(x) &&
          state(event(x.code), d.clock) === 'Open' &&
          (owned || id === (x.captain || x.roster[0].id)),
      }
    })
  if (!participant) return owned ? { entries } : {}
  const decorate = (i) => ({
    ...i,
    senderName: name(i.sender),
    recipientName: name(i.recipient),
    canRevoke:
      i.status === 'Pending' && d.teams.find((t) => t._id === i.teamId).captain === id,
    canAccept:
      i.status === 'Pending' && d.teams.find((t) => t._id === i.teamId).members.length < 5,
  })
  const invitations = d.invitations
    .filter((i) => i.sender === id || i.recipient === id)
    .map(decorate)
  const teams = d.teams
    .filter((t) => t.members.includes(id))
    .map((t) => {
      const x = reg.teamEntry(d, t)
      return {
        ...t,
        roster: t.members.map((m) => reg.person(d, m)),
        locked: !!x,
        entryId: x?._id,
        status: x?.status || 'Not entered',
        canSubmit: t.members.every((m) => reg.remaining(d, m) > 0),
        pending: d.invitations
          .filter((i) => i.teamId === t._id && i.status === 'Pending')
          .map(decorate),
      }
    })
  const notices = d.notices
    .filter((n) => n.recipient === id)
    .sort((a, b) => b.sequence - a.sequence)
  return {
    teams,
    entries,
    invitations,
    notices,
    unread: notices.filter((n) => !n.read).length,
    remaining: reg.remaining(d, id),
  }
}
function eventStats(d, e, user) {
  const stats = reg.stats(d, e)
  if (user?.role !== 'Participant') return stats
  const entry = d.entries
    .filter((x) => x.code === e.code && reg.includes(x, user.id))
    .sort((a, b) => b.sequence - a.sequence)[0]
  const team = reg.membership(d, e.code, user.id)
  return { ...stats, myStatus: entry?.status || 'Not entered', myTeam: team?.name }
}
module.exports = { mutate, view, eventStats }
