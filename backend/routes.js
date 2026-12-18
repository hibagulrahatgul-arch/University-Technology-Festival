const { check } = require('./policy')
const actions = [
  'create-team',
  'invite',
  'accept',
  'decline',
  'revoke',
  'leave',
  'transfer',
  'submit',
  'withdraw',
  'read',
  'read-all',
]
function read(action, data) {
  const { me, events, teams, entries, invitations, notices, unread } = data
  if (action === 'data') return data
  const [resource, key, extra] = action.split('/')
  check(!extra, 'Unknown endpoint.')
  if (resource === 'stats') {
    const event = events.find((e) => e.code === key)
    check(event, 'Event unavailable.')
    return event
  }
  if (resource === 'owned') {
    check(me?.role === 'Organizer', 'Access denied.')
    const event = events.find((e) => e.owner === me.id && e.code === key)
    check(event, 'Access denied.')
    return { event, entries: entries.filter((x) => x.code === key) }
  }
  check(me?.role === 'Participant', 'Access denied.')
  if (resource === 'teams' && key) {
    const team = teams.find((t) => t._id === key)
    check(team, 'Access denied.')
    return team
  }
  const pages = {
    teams,
    entries,
    notices,
    unread: { unread },
    received: invitations.filter((i) => i.recipient === me.id),
    sent: invitations.filter((i) => i.sender === me.id),
  }
  check(!key && Object.hasOwn(pages, resource), 'Unknown endpoint.')
  return pages[resource]
}
module.exports = { actions, read }
