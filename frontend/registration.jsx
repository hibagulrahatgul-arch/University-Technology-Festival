import React, { useState } from 'react'
import { Routes, Route } from 'react-router-dom'

const stamp = (t) => (t ? t.replace('T', ' ') + ' PKT' : '—')
const badge = (status) => <b className={'badge ' + status}>{status}</b>
const eventLink = (e) => (
  <a href={'/events/' + e.code}>
    {e.code} · {e.title}
  </a>
)
export function Stats({ event: e }) {
  return (
    <div className="stats">
      <span>Capacity {e.capacity}</span>
      <span>Occupancy {e.occupancy}</span>
      <span>Vacancies {e.vacancies}</span>
      <span>Queue {e.queueSize}</span>
      {e.myStatus && (
        <span>
          {e.myTeam && e.myTeam + ' · '}
          {e.myStatus}
        </span>
      )}
    </div>
  )
}
export function Summary({ data: d }) {
  const confirmed = d.entries.filter((x) => x.status === 'Confirmed')
  const count = (format) => confirmed.filter((x) => x.format === format).length
  return (
    <section className="metrics">
      {Object.entries({
        Confirmed: confirmed.length + ' / 3',
        'Remaining allowance': d.remaining,
        Waiting: d.entries.filter((x) => x.status === 'Waiting').length,
        Workshops: count('Workshop'),
        Competitions: count('Competition'),
        'Active teams': d.teams.filter((t) =>
          d.events.some((e) => e.code === t.code && e.state === 'Open'),
        ).length,
        'Pending invitations': d.invitations.filter(
          (i) => i.recipient === d.me.id && i.status === 'Pending',
        ).length,
        'Unread notices': d.unread,
      }).map(([label, value]) => (
        <article key={label}>
          {label}
          <h2>{value}</h2>
        </article>
      ))}
    </section>
  )
}
function Withdraw({ entry: x, organizer, act }) {
  if (!x.canWithdraw) return null
  return (
    <button
      className="withdraw"
      onClick={() => {
        const reason = organizer ? prompt('Reason for withdrawing ' + x._id) : undefined
        if (organizer && reason === null) return
        if (confirm('Withdraw entry for ' + x.code + '? This may promote another claim.'))
          act('withdraw', { id: x._id, reason })
      }}
    >
      Withdraw Entry
    </button>
  )
}
function Entry({ entry: x, organizer, act }) {
  return (
    <article>
      <header>
        {eventLink(x)}
        {badge(x.status)}
      </header>
      <h3>{x.teamName || x.roster[0].name}</h3>
      <p>
        {x.format} · Division {x.division} · Entry ID {x._id}
      </p>
      {x.teamId && (
        <p>
          Team ID {x.teamId} · Original captain{' '}
          {x.roster.find((m) => m.id === x.captain)?.name}
        </p>
      )}
      Original roster · {x.roster.map((m) => m.name + ' (' + m.division + ')').join(', ')}
      <p>
        Submitted {stamp(x.submittedAt)}
        <br />
        Confirmed {stamp(x.confirmedAt)}
      </p>
      {x.withdrawnAt && (
        <p>
          Withdrawn {stamp(x.withdrawnAt)} {x.reason && ' · ' + x.reason}
        </p>
      )}
      {x.expiredAt && <p>Expired {stamp(x.expiredAt)}</p>}
      {x.position && (
        <p>
          Queue position #{x.position}{' '}
          {organizer &&
            (x.blockers.length
              ? ' · Blocked by ' +
                x.blockers.map((m) => m.name + ' (' + m.count + '/3)').join(', ')
              : ' · Eligible')}
        </p>
      )}
      <Withdraw entry={x} organizer={organizer} act={act} />
    </article>
  )
}
function Entries({ data: d, act, event }) {
  const [query, Q] = useState(''),
    [status, S] = useState(''),
    [format, F] = useState('')
  const owned = event ? d.entries.filter((x) => x.code === event.code) : d.entries
  const states = ['Confirmed', 'Waiting', 'Withdrawn', 'Expired']
  const list = owned.filter(
    (x) =>
      (!status || x.status === status) &&
      (!format || x.format === format) &&
      (x.code + ' ' + x.title).toLowerCase().includes(query.trim().toLowerCase()),
  )
  if (event)
    list.sort(
      (a, b) =>
        states.indexOf(a.status) - states.indexOf(b.status) ||
        (a.position || 0) - (b.position || 0),
    )
  return (
    <>
      {event && (
        <article>
          <h2>{eventLink(event)}</h2>
          {event.format} · {event.state}
          <Stats event={event} />
          <div className="stats">
            {states.map((s) => (
              <span key={s}>
                {s} {owned.filter((x) => x.status === s).length}
              </span>
            ))}
          </div>
        </article>
      )}
      <section>
        <label>
          Event code or title
          <input type="search" value={query} onChange={(e) => Q(e.target.value)} />
        </label>
        <label>
          Entry status
          <select onChange={(e) => S(e.target.value)}>
            <option value="">All statuses</option>
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {!event && (
          <label>
            Event format
            <select onChange={(e) => F(e.target.value)}>
              <option value="">All formats</option>
              <option>Workshop</option>
              <option>Competition</option>
            </select>
          </label>
        )}
      </section>
      {list.length ? (
        list.map((x) => <Entry key={x._id} entry={x} organizer={!!event} act={act} />)
      ) : (
        <p>No matching entries.</p>
      )}
    </>
  )
}
// Captain aur member ko unki permissions ke mutabiq buttons dikhte hain.
function Team({ team: t, event: e, act, data: d }) {
  const captain = t.captain === d.me.id
  const editable = !t.locked && e.state === 'Open'
  const entry = d.entries.find((x) => x._id === t.entryId)
  return (
    <article>
      <header>
        {eventLink(e)}
        {badge(t.status)}
      </header>
      <h2>{t.name}</h2>
      {e.state} · {t.locked ? 'Locked' : 'Unlocked'} · {t.members.length}/5 members
      <h3>Accepted roster</h3>
      <table>
        <thead>
          <tr>
            <th>Member</th>
            <th>Division</th>
            <th>Role</th>
          </tr>
        </thead>
        <tbody>
          {t.roster.map((m) => (
            <tr key={m.id}>
              <td>{m.name}</td>
              <td>{m.division}</td>
              <td>{m.id === t.captain ? 'Captain' : 'Member'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Outstanding invitations</h3>
      {!t.pending.length && <p>None pending.</p>}
      {t.pending.map((i) => (
        <section key={i._id}>
          {i.recipientName} · {stamp(i.sentAt)}
          {captain && editable && (
            <button onClick={() => act('revoke', { id: i._id })}>Revoke</button>
          )}
        </section>
      ))}
      {editable && captain && (
        <>
          <form
            onSubmit={(ev) => {
              ev.preventDefault()
              act('invite', { id: t._id, email: ev.target.email.value })
            }}
          >
            <label>
              Participant email
              <input required type="email" name="email" />
            </label>
            <button>Invite Member</button>
          </form>
          {t.members.length > 1 && (
            <form
              onSubmit={(ev) => {
                ev.preventDefault()
                if (confirm('Transfer team leadership?'))
                  act('transfer', { id: t._id, member: ev.target.member.value })
              }}
            >
              <label>
                New captain
                <select name="member">
                  {t.roster
                    .filter((m) => m.id !== t.captain)
                    .map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </label>
              <button>Transfer Captaincy</button>
            </form>
          )}
          {t.members.length < 3 ? (
            <p>At least three accepted members are required to enter.</p>
          ) : e.vacancies && !t.canSubmit ? (
            <p>A member has reached the three-entry limit.</p>
          ) : (
            <button
              onClick={() => {
                if (confirm('Submit the full roster and lock this team?'))
                  act('submit', { code: e.code })
              }}
            >
              {e.vacancies ? 'Submit Team Entry' : 'Join Waiting List'}
            </button>
          )}
        </>
      )}
      {editable && !captain && (
        <button
          onClick={() => {
            if (confirm('Leave this team?')) act('leave', { id: t._id })
          }}
        >
          Leave Team
        </button>
      )}
      {entry && <Withdraw entry={entry} act={act} />}
    </article>
  )
}
export function Controls({ event: e, data: d, act }) {
  if (!d.me)
    return (
      <a className="cta" href="/login">
        Sign In
      </a>
    )
  if (d.me.role === 'Organizer' && e.owner === d.me.id)
    return <a href={'/organizer/events/' + e.code + '/entries'}>View Entries</a>
  if (d.me.role !== 'Participant') return null
  const team = d.teams.find((t) => t.code === e.code)
  if (team) return <Team event={e} team={team} data={d} act={act} />
  if (e.state !== 'Open') return null
  if (e.format === 'Competition')
    return (
      <form
        onSubmit={(ev) => {
          ev.preventDefault()
          act('create-team', {
            code: e.code,
            name: ev.target.elements.namedItem('name').value,
          })
        }}
      >
        <label>
          Team name
          <input name="name" required />
        </label>
        <button>Create Team</button>
      </form>
    )
  const entry = d.entries.find((x) => x.code === e.code && x.active)
  if (entry) return <Withdraw entry={entry} act={act} />
  if (e.vacancies && !d.remaining) return <p>Your three confirmed places are in use.</p>
  return (
    <button onClick={() => act('submit', { code: e.code })}>
      {e.vacancies ? 'Request Place' : 'Join Waiting List'}
    </button>
  )
}
function Invitations({ data: d, act }) {
  return ['Received', 'Sent'].map((section) => {
    const received = section === 'Received'
    const items = d.invitations
      .filter((i) => (received ? i.recipient : i.sender) === d.me.id)
      .reverse()
    return (
      <div key={section}>
        <h2>{section} Invitations</h2>
        {!items.length && <p>No invitations yet.</p>}
        {items.map((i) => (
          <article key={i._id}>
            <header>
              <a href={'/events/' + i.code}>
                {i.code} · {i.teamName}
              </a>
              {badge(i.status)}
            </header>
            <p>
              From {i.senderName} to {i.recipientName}
              <br />
              Sent {stamp(i.sentAt)} · Outcome {stamp(i.outcomeAt)}
            </p>
            {i.status === 'Pending' && received && (
              <section>
                <button disabled={!i.canAccept} onClick={() => act('accept', { id: i._id })}>
                  Accept
                </button>
                <button onClick={() => act('decline', { id: i._id })}>Decline</button>
                {!i.canAccept && 'Team full'}
              </section>
            )}
            {i.canRevoke && (
              <button onClick={() => act('revoke', { id: i._id })}>Revoke</button>
            )}
          </article>
        ))}
      </div>
    )
  })
}
function Notices({ data: d, act }) {
  return (
    <>
      <section>
        {d.unread} unread
        <button disabled={!d.unread} onClick={() => act('read-all')}>
          Mark All as Read
        </button>
      </section>
      {!d.notices.length && <p>No notifications yet.</p>}
      {d.notices.map((n) => (
        <article key={n._id}>
          <header>
            <a href={'/events/' + n.code}>{n.title}</a>
            {stamp(n.time)}
          </header>
          <p>{n.message}</p>
          {n.read ? (
            'Read'
          ) : (
            <button onClick={() => act('read', { id: n._id })}>Mark as Read</button>
          )}
        </article>
      ))}
    </>
  )
}
export function RegistrationPages({ data: d, act }) {
  const props = { data: d, act }
  const owned = d.events.find(
    (e) =>
      e.owner === d.me?.id && location.pathname === '/organizer/events/' + e.code + '/entries',
  )
  return (
    <Routes>
      {d.me?.role === 'Participant' && (
        <>
          <Route
            path="/participant/teams"
            element={
              <>
                {!d.teams.length && (
                  <p>
                    No teams yet. <a href="/events">Browse open competitions</a>
                  </p>
                )}
                {d.teams.map((t) => (
                  <Team
                    key={t._id}
                    team={t}
                    event={d.events.find((e) => e.code === t.code)}
                    {...props}
                  />
                ))}
              </>
            }
          />
          <Route path="/participant/entries" element={<Entries {...props} />} />
          <Route path="/participant/invitations" element={<Invitations {...props} />} />
          <Route path="/participant/notifications" element={<Notices {...props} />} />
        </>
      )}
      {owned && d.me?.role === 'Organizer' && (
        <Route
          path="/organizer/events/:code/entries"
          element={<Entries event={owned} {...props} />}
        />
      )}
      <Route path="*" element={<p>Access denied.</p>} />
    </Routes>
  )
}
