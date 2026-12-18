import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import axios from 'axios'
import { BrowserRouter } from 'react-router-dom'
import { Stats, Summary, Controls, RegistrationPages } from './registration'
axios.interceptors.request.use((config) => {
  if (sessionStorage.auth) config.headers.Authorization = 'Bearer ' + sessionStorage.auth
  return config
})
const paths = {
  'My Teams': '/participant/teams',
  'My Entries': '/participant/entries',
  Invitations: '/participant/invitations',
  Notifications: '/participant/notifications',
  Home: '/',
  Events: '/events',
  Register: '/register',
  'Sign In': '/login',
  'Participant Dashboard': '/participant',
  'My Profile': '/profile',
  'Organizer Dashboard': '/organizer',
  'Manage Events': '/manage',
  'Admin Dashboard': '/admin',
  Users: '/users',
  Judge: '/judge',
}
const menus = {
  Participant: [
    'Participant Dashboard',
    'My Profile',
    'My Teams',
    'My Entries',
    'Invitations',
    'Notifications',
  ],
  Organizer: ['Organizer Dashboard', 'Manage Events'],
  Admin: ['Admin Dashboard', 'Users'],
  Judge: ['Judge'],
}
const link = (name) => (
  <a key={name} href={paths[name]}>
    {name}
  </a>
)
const time = (t) => t.replace('T', ' ') + ' PKT'
const states = ['Upcoming', 'Closed', 'Open'],
  formats = ['Workshop', 'Competition']
const labels = {
  date: 'First Date',
  clock: 'Festival Clock',
  division: 'Academic Division',
  fee: 'Entry Fee',
  opening: 'Opening Time',
  closing: 'Closing Time',
}
// Ek hi helper se input, dropdown aur description ka box banta hai.
function field(fieldName, initialValue = '', options, disabled = false) {
  const type = ['fee', 'capacity'].includes(fieldName)
    ? 'number'
    : ['opening', 'closing', 'clock'].includes(fieldName)
      ? 'datetime-local'
      : ['date', 'password', 'email'].includes(fieldName)
        ? fieldName
        : 'text'
  const props = {
    name: fieldName,
    defaultValue: initialValue,
    required: true,
    disabled,
  }
  return (
    <label key={fieldName}>
      {labels[fieldName] || fieldName[0].toUpperCase() + fieldName.slice(1)}
      {options ? (
        <select {...props}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : fieldName === 'description' ? (
        <textarea {...props} />
      ) : (
        <input
          type={type}
          {...props}
          min={fieldName === 'capacity' ? 1 : fieldName === 'fee' ? 0 : undefined}
          max={fieldName === 'capacity' ? 26 : fieldName === 'fee' ? 4000 : undefined}
        />
      )}
    </label>
  )
}
function picker(label, values, value, set) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {values.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}
const search = (label, value, set) => (
  <label>
    {label}
    <input type="search" value={value} onChange={(e) => set(e.target.value)} />
  </label>
)
const matches = (s, q) => s.toLowerCase().includes(q.trim().toLowerCase())
const detail = (e) => <a href={'/events/' + e.code}>{e.title} ↗</a>
function Cards({ list, manage }) {
  return list.length ? (
    <div className="cards">
      {list.map((e) => (
        <article key={e.code}>
          <header>
            {e.code} · {e.format}
            <b className={e.state}>{e.state}</b>
          </header>
          <h3>{detail(e)}</h3>
          <strong>PKR {e.fee.toLocaleString('en-US')}</strong>
          <p>
            Closing Time
            <br />
            {time(e.closing)}
          </p>
          <Stats event={e} />
          {manage?.(e)}
        </article>
      ))}
    </div>
  ) : (
    <p>No matching events.</p>
  )
}
const compare = (a, b) => (a === b ? 0 : a < b ? -1 : 1)
const byClose = (a, b) => compare(a.closing, b.closing) || compare(b.code, a.code)
// Events screen: pehle search aur filters, phir sorting, phir har page par 6 records.
function Catalog({ list }) {
  const saved = history.state?.catalog || {}
  const [searchText, setSearchText] = useState(saved.q || ''),
    [formatFilter, setFormatFilter] = useState(saved.f || 'All formats'),
    [stateFilter, setStateFilter] = useState(saved.s || 'All states'),
    [sortOrder, setSortOrder] = useState(saved.o || 'Default'),
    [pageNumber, setPageNumber] = useState(saved.p || 1)
  // Back dabane par isi page ki search aur filters wapas milte hain.
  useEffect(() => {
    history.replaceState(
      {
        ...history.state,
        catalog: {
          q: searchText,
          f: formatFilter,
          s: stateFilter,
          o: sortOrder,
          p: pageNumber,
        },
      },
      '',
    )
  }, [searchText, formatFilter, stateFilter, sortOrder, pageNumber])
  function update(fn) {
    return (v) => {
      fn(v)
      setPageNumber(1)
    }
  }
  const result = list.filter(
    (e) =>
      matches(e.title, searchText) &&
      (formatFilter === 'All formats' || e.format === formatFilter) &&
      (stateFilter === 'All states' || e.state === stateFilter),
  )
  const key = sortOrder.startsWith('Fee') ? 'fee' : 'closing'
  result.sort((a, b) =>
    sortOrder === 'Default'
      ? states.indexOf(a.state) - states.indexOf(b.state) || byClose(a, b)
      : compare(a[key], b[key]) * (sortOrder.endsWith('↓') ? -1 : 1) ||
        compare(b.code, a.code),
  )
  return (
    <>
      <section>
        {search('Title', searchText, update(setSearchText))}
        {picker('Format', ['All formats', ...formats], formatFilter, update(setFormatFilter))}
        {picker('State', ['All states', ...states], stateFilter, update(setStateFilter))}
        {picker(
          'Sort',
          ['Default', 'Fee ↑', 'Fee ↓', 'Closing Time ↑', 'Closing Time ↓'],
          sortOrder,
          update(setSortOrder),
        )}
        <button
          onClick={() => {
            setSearchText('')
            setFormatFilter('All formats')
            setStateFilter('All states')
            setSortOrder('Default')
            setPageNumber(1)
          }}
        >
          Clear Filters
        </button>
      </section>
      <h2>{result.length} results</h2>
      <Cards list={result.slice(6 * pageNumber - 6, pageNumber * 6)} />
      {result.length > 6 && (
        <section>
          <button disabled={pageNumber === 1} onClick={() => setPageNumber(pageNumber - 1)}>
            Previous
          </button>
          Page {pageNumber} of {Math.ceil(result.length / 6)}
          <button
            disabled={6 * pageNumber >= result.length}
            onClick={() => setPageNumber(pageNumber + 1)}
          >
            Next
          </button>
        </section>
      )}
    </>
  )
}
// React yahan se shuru hota hai. URL se screen aur login se menu decide hota hai.
function App() {
  const [festivalData, setFestivalData] = useState(),
    [error, setError] = useState(''),
    [editingEvent, setEditingEvent] = useState(null),
    [searchText, setSearchText] = useState(''),
    [role, setRoleFilter] = useState('All roles')
  const [flash] = useState(() => sessionStorage.flash)
  useEffect(() => {
    sessionStorage.removeItem('flash')
    const refresh = (e) => {
      if (e.persisted) location.reload()
    }
    window.addEventListener('pageshow', refresh)
    return () => window.removeEventListener('pageshow', refresh)
  }, [])

  const [saving, setSaving] = useState(false)
  const fail = (e) => setError(e.response?.data?.error || e.message)
  // Screen khulte hi Axios backend se festival aur user ka data mangwata hai.
  useEffect(() => {
    axios
      .get('/api/data')
      .then((r) => setFestivalData(r.data))
      .catch(fail)
  }, [])
  // Save ya Sign In par POST request jati hai. Login ka token isi browser tab mein rehta hai.
  async function sendRequest(action, payload = {}, redirectTo) {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const { data } = await axios.post('/api/' + action, payload)
      if (data.token) sessionStorage.auth = data.token
      if (action === 'logout') sessionStorage.removeItem('auth')
      sessionStorage.flash = data.decision || 'Saved successfully'
      location.replace(redirectTo || location.pathname)
    } catch (e) {
      setSaving(false)
      fail(e)
    }
  }
  // Form ki values text hoti hain. Fee aur capacity ko number bana kar bhejte hain.
  function handleSubmit(action, redirectTo, extra = {}) {
    return (ev) => {
      ev.preventDefault()
      const b = Object.fromEntries(new FormData(ev.currentTarget))
      for (const k of ['fee', 'capacity']) if (k in b) b[k] = Number(b[k])
      sendRequest(
        action,
        {
          ...b,
          ...extra,
        },
        redirectTo,
      )
    }
  }
  if (!festivalData) return <main>{error || 'Loading festival…'}</main>
  const { me: currentUser, events, users, clock, date, title, locked } = festivalData
  const publishedEvents = events.filter((e) => e.published),
    ownedEvents = events.filter((e) => e.owner === currentUser?.id)
  const menu = currentUser ? menus[currentUser.role] : ['Register', 'Sign In']
  const path = location.pathname
  const page = /^\/organizer\/events\/[A-Z0-9]+\/entries$/.test(path)
    ? 'Event Entries'
    : path.startsWith('/events/')
      ? 'Event Details'
      : Object.keys(paths).find((k) => paths[k] === path)
  const selected = events.find((e) => path === '/events/' + e.code)
  const identity = currentUser && (
    <article>
      <h2>{currentUser.name}</h2>
      {currentUser.email} · {currentUser.role}
      {currentUser.university && (
        <p>
          {currentUser.university} · Academic Division {currentUser.division}
        </p>
      )}
    </article>
  )
  const counts = (list) => (
    <section>
      {[...states, 'Draft'].map((s) => (
        <article key={s}>
          {s}
          <h2>{list.filter((e) => e.state === s).length}</h2>
        </article>
      ))}
    </section>
  )
  const account = (
    <>
      {field('name')}
      {field('email')}
      {field('password')}
    </>
  )
  // Har case ek screen dikhata hai. Backend bhi permissions alag se check karta hai.
  function content() {
    if (
      ['My Teams', 'My Entries', 'Invitations', 'Notifications', 'Event Entries'].includes(
        page,
      )
    )
      return <RegistrationPages data={festivalData} act={sendRequest} />
    if (!['Home', 'Events', 'Event Details', ...menu].includes(page))
      return <p>Access denied or page unavailable. {link('Home')}</p>
    switch (page) {
      case 'Home':
        return (
          <>
            <div className="hero">
              <small>UNIVERSITY PROGRAM / P04</small>
              <h1>{title}</h1>
              <p>
                {date} — {new Date(Date.parse(date) + 172800000).toISOString().slice(0, 10)} ·{' '}
                {publishedEvents.length} published events
              </p>
              <a className="cta" href="/events">
                Browse Events →
              </a>
            </div>
            <h2>Next registration deadlines</h2>
            <Cards
              list={publishedEvents
                .filter((e) => e.closing > clock)
                .sort(byClose)
                .slice(0, 3)}
            />
          </>
        )
      case 'Events':
        return <Catalog list={publishedEvents} />
      case 'Event Details':
        return selected ? (
          <article>
            <header>
              {selected.code} · {selected.format}
              <b>{selected.state}</b>
            </header>
            <h2>{selected.title}</h2>
            <p>{selected.description}</p>
            <p>Organizer · {selected.organizer}</p>Capacity · {selected.capacity}{' '}
            {selected.format === 'Workshop' ? 'attendees' : 'teams'}
            <p>Entry Fee · PKR {selected.fee}</p>Opening Time · {time(selected.opening)}
            <p>Closing Time · {time(selected.closing)}</p>
            <Stats event={selected} />
            <Controls event={selected} data={festivalData} act={sendRequest} />
          </article>
        ) : (
          <p>Event unavailable or access denied.</p>
        )
      case 'Sign In':
        return (
          <form onSubmit={handleSubmit('login', '/')}>
            {field('email')}
            {field('password')}
            <button>Sign In</button>
          </form>
        )
      case 'Register':
        return (
          <form onSubmit={handleSubmit('register', '/participant')}>
            {account}
            {field('university')}
            {field('division', 'A', ['A', 'B', 'C'])}
            <button>Register</button>
          </form>
        )
      case 'Judge':
        return identity
      case 'Participant Dashboard':
        return (
          <>
            {identity}
            <Summary data={festivalData} />
            <h2>Open events</h2>
            <Cards list={publishedEvents.filter((e) => e.state === 'Open')} />
          </>
        )
      case 'My Profile':
        return (
          <>
            {identity}
            <form onSubmit={handleSubmit('profile')}>
              {field('name', currentUser.name)}
              {field('university', currentUser.university)}
              <button>Save</button>
            </form>
          </>
        )
      case 'Organizer Dashboard':
        return (
          <>
            {identity}
            {counts(ownedEvents)}
            {link('Manage Events')}
          </>
        )
      case 'Manage Events': {
        const fixed = editingEvent?.published && editingEvent.state !== 'Upcoming'
        return (
          <>
            {editingEvent ? (
              <form
                onSubmit={handleSubmit(
                  editingEvent.code ? 'edit' : 'create',
                  null,
                  editingEvent.code
                    ? {
                        code: editingEvent.code,
                      }
                    : {},
                )}
              >
                {field('code', editingEvent.code, null, !!editingEvent.code)}
                {field('title', editingEvent.title)}
                {field('description', editingEvent.description)}
                {field('format', editingEvent.format, formats, fixed)}
                {['capacity', 'fee', 'opening', 'closing'].map((k) =>
                  field(k, editingEvent[k], null, fixed),
                )}
                <button>Save</button>
                <button type="button" onClick={() => setEditingEvent(null)}>
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <section>
                  {search('Title or Code', searchText, setSearchText)}
                  <button onClick={() => setEditingEvent({})}>Create Event</button>
                </section>
                <Cards
                  list={ownedEvents.filter(
                    (e) => matches(e.code, searchText) || matches(e.title, searchText),
                  )}
                  manage={(e) => (
                    <section>
                      <a href={'/organizer/events/' + e.code + '/entries'}>View Entries</a>
                      <button onClick={() => setEditingEvent(e)}>Edit</button>
                      <button
                        onClick={() =>
                          sendRequest(e.published ? 'unpublish' : 'publish', {
                            code: e.code,
                          })
                        }
                      >
                        {e.published ? 'Unpublish' : 'Publish'}
                      </button>
                    </section>
                  )}
                />
              </>
            )}
          </>
        )
      }
      case 'Admin Dashboard':
        return (
          <>
            <h2>Accounts</h2>
            <section>
              {['Admin', 'Organizer', 'Participant', 'Judge'].map((r) => (
                <article key={r}>
                  {r} · {users.filter((v) => v.role === r).length}
                </article>
              ))}
            </section>
            <h2>Events</h2>
            {counts(events)}
            <form
              onSubmit={handleSubmit(
                'config',
                null,
                locked
                  ? {
                      date,
                    }
                  : {},
              )}
            >
              {field('title', title)}
              {field('date', date, null, locked)}
              {locked && 'Dates locked after publication.'}
              <button>Save</button>
            </form>
            <form onSubmit={handleSubmit('clock')}>
              {festivalData.initial && (
                <p>
                  Set the initial festival clock in Pakistan time. After this, you can only
                  advance it.
                </p>
              )}
              {field('clock', clock)}
              <button>Advance Clock</button>
            </form>
            <h2>All records</h2>
            <Cards list={events} />
          </>
        )
      case 'Users':
        return (
          <>
            <form onSubmit={handleSubmit('user')}>
              {account}
              {field('role', 'Organizer', ['Organizer', 'Judge'])}
              <button>Create User</button>
            </form>
            <section>
              {search('Name or Email', searchText, setSearchText)}
              {picker(
                'Role',
                ['All roles', 'Admin', 'Participant', 'Organizer', 'Judge'],
                role,
                setRoleFilter,
              )}
            </section>
            {users
              .filter(
                (v) =>
                  (role === 'All roles' || role === v.role) &&
                  (matches(v.name, searchText) || matches(v.email, searchText)),
              )
              .map((v) => (
                <article key={v.id}>
                  {v.name} · {v.email} · {v.role}
                </article>
              ))}
          </>
        )
    }
  }
  return (
    <>
      <nav>
        <strong>◈ UTF / P04</strong>
        {['Home', 'Events', ...menu].map((name) =>
          name === 'Notifications' ? (
            <a key={name} href={paths[name]}>
              Notifications ({festivalData.unread})
            </a>
          ) : (
            link(name)
          ),
        )}
        {currentUser && (
          <button onClick={() => sendRequest('logout', {}, '/')}>Sign Out</button>
        )}
      </nav>
      <main>
        {saving && <p role="status">Saving…</p>}
        {flash && !error && (
          <p className="flash" role="status">
            {flash}
          </p>
        )}
        <header>
          <strong>{page}</strong> Festival Clock · {time(clock)}
        </header>
        {error && (
          <aside role="alert">
            {error} <button onClick={() => setError('')}>Dismiss</button>
          </aside>
        )}
        {page !== 'Home' && (
          <>
            <button
              type="button"
              className="back"
              onClick={() => {
                if (editingEvent) {
                  setEditingEvent(null)
                  setError('')
                  return
                }
                if (history.length > 1 && document.referrer.startsWith(location.origin + '/'))
                  history.back()
                else location.assign(page === 'Event Details' ? '/events' : '/')
              }}
            >
              ← Back
            </button>
            <h1>{page}</h1>
          </>
        )}
        {content()}
      </main>
    </>
  )
}
createRoot(document.querySelector('#root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
