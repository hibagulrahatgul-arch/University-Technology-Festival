const { check, str, state } = require('./policy')
const { uid } = require('./models')
const { notify, expireInvites, membership, teamEntry } = require('./registration')
function teams(d, user, action, b) {
  const invitation = ['accept', 'decline', 'revoke'].includes(action)
    ? d.invitations.find((i) => i._id === b.id)
    : null
  const creating = action === 'create-team'
  if (['accept', 'decline', 'revoke'].includes(action))
    check(invitation?.status === 'Pending', 'Invitation unavailable.')
  const t = creating ? null : d.teams.find((t) => t._id === (invitation?.teamId || b.id))
  const code = creating ? b.code : t?.code
  const event = d.events.find((e) => e.code === code)
  check(
    event?.format === 'Competition' && state(event, d.clock) === 'Open',
    'An open competition is required.',
  )
  const me = user.id
  function ensureFree(id) {
    check(!membership(d, code, id), 'Already on a team in this competition.')
  }
  const expireOthers = () => expireInvites(d, (i) => i.code === code && i.recipient === me)
  if (creating) {
    ensureFree(me)
    const team = {
      _id: uid(),
      code,
      name: str(b.name),
      captain: me,
      members: [me],
      createdAt: d.clock,
    }
    d.teams.push(team)
    expireOthers()
    return { teamId: team._id }
  }
  check(!teamEntry(d, t), 'Roster locked by active entry.')
  if (action === 'leave') {
    check(
      t.members.includes(me) && t.captain !== me,
      'Only members may leave. Transfer captaincy first.',
    )
    t.members = t.members.filter((id) => id !== me)
    return
  }
  if (action === 'accept' || action === 'decline') {
    check(invitation.recipient === me, 'Only the recipient may respond.')
    if (action === 'accept') {
      ensureFree(me)
      check(t.members.length < 5, 'This team already has five members.')
      t.members.push(me)
    }
    invitation.status = action === 'accept' ? 'Accepted' : 'Declined'
    invitation.outcomeAt = d.clock
    if (action === 'accept') expireOthers()
    notify(
      d,
      invitation,
      'Invitation ' + invitation.status.toLowerCase() + ' by ' + user.name,
      [t.captain],
    )
    return
  }
  check(t.captain === me, 'Only the current captain can do this.')
  if (action === 'transfer') {
    check(b.member !== me && t.members.includes(b.member), 'Select another accepted member.')
    t.captain = b.member
  } else if (action === 'revoke') {
    invitation.status = 'Revoked'
    invitation.outcomeAt = d.clock
    notify(d, invitation, 'Invitation revoked', [invitation.recipient])
  } else {
    check(action === 'invite', 'Invalid team action.')
    const email = str(b.email).toLowerCase()
    const recipient = d.users.find((u) => u.email === email && u.role === 'Participant')
    check(recipient, 'Use a registered participant email.')
    ensureFree(recipient.id)
    check(
      !d.invitations.some(
        (i) => i.teamId === t._id && i.recipient === recipient.id && i.status === 'Pending',
      ),
      'Invitation already pending.',
    )
    const i = {
      _id: uid(),
      teamId: t._id,
      teamName: t.name,
      code,
      sender: me,
      recipient: recipient.id,
      sentAt: d.clock,
      status: 'Pending',
    }
    d.invitations.push(i)
    notify(d, i, 'Invitation from ' + user.name, [recipient.id])
    return { invitationId: i._id }
  }
}
module.exports = teams
