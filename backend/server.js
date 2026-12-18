require('dotenv').config({
  quiet: true,
})
const express = require('express'),
  crypto = require('node:crypto')
const { storage } = require('./storage')
const { authenticate, issue } = require('./auth')
const controller = require('./controller')
const routes = require('./routes')
const { closeEvents } = require('./registration')
const { check, str, state, validate, change } = require('./policy')
const app = express()
const id = () => crypto.randomBytes(24).toString('hex')
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex')
// Email ko trim aur lowercase karte hain taake duplicate account na ban sake.
function account(festival, details, role) {
  const email = str(details.email).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Invalid email.')
  check(!festival.users.some((u) => u.email === email), 'Email already registered.')
  str(details.password)
  const newUser = {
    id: id(),
    name: str(details.name),
    email,
    role,
  }
  newUser.hash = hash(details.password, newUser.id)
  if (role === 'Participant') {
    check(['A', 'B', 'C'].includes(details.division), 'Invalid academic division.')
    Object.assign(newUser, {
      division: details.division,
      university: str(details.university),
    })
  }
  festival.users.push(newUser)
  return newUser
}
// Naye database ke liye festival, test accounts aur sample events banate hain.
function seed() {
  const festival = {
    _id: 'P04',
    version: 0,
    title: 'University Technology Festival',
    date: '2027-01-15',
    clock: '2027-01-05T12:00',
    locked: false,
    events: [],
    users: [],
    sessions: [],
  }
  const [admin, firstOrganizer, secondOrganizer] = ['admin', 'studio', 'labs'].map((key, i) =>
    account(
      festival,
      {
        name: ['Festival Admin', 'Ayesha Khan', 'Ali Shah'][i],
        email: key + '@p04.example',
        password: process.env[key.toUpperCase() + '_PASSWORD'],
      },
      i ? 'Organizer' : 'Admin',
    ),
  )
  if (process.env.FRESH === '1')
    return {
      ...festival,
      initial: true,
    }
  const titles = [
    'Robot Rally',
    'Design Systems',
    'Code Sprint',
    'Cloud Studio',
    'Data Quest',
    'Creative Coding',
    'Circuit Race',
    'Web Accessibility',
  ]
  titles.forEach((title, i) => {
    const time = (n) => '2027-01-' + String(n).padStart(2, '0') + 'T10:00'
    change(festival, i % 4 < 2 ? firstOrganizer : secondOrganizer, 'create', {
      code: 'UT0' + (i + 1),
      title,
      description: [
        'Build and race an autonomous rover.',
        'Create a reusable interface library.',
        'Solve timed algorithm challenges.',
        'Deploy a small cloud service.',
        'Find patterns in a campus dataset.',
        'Draw generative art with JavaScript.',
        'Assemble a working sensor circuit.',
        'Test a web page with keyboard navigation.',
      ][i],
      format: i % 2 ? 'Workshop' : 'Competition',
      capacity: 12 + i,
      fee: i * 400,
      opening: time([1, 2, 3, 4, 6, 7, 8, 9][i]),
      closing: time([4, 5, 8, 9, 11, 12, 13, 14][i]),
    })
    festival.events[i].published = true
  })
  festival.locked = true
  validate(festival)
  return festival
}
const safe = ({ hash, ...rest }) => rest
app.use(
  express.json({
    limit: '32kb',
  }),
)
// React ki /api requests yahan aati hain. Token se pata chalta hai kis ne login kiya hai.
app.use('/api', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  if (!db) await connect(process.env.MONGODB_URI)
  const write = req.method === 'POST'
  const result = await db.run(write, (festival) => {
    for (const name of ['entries', 'teams', 'invitations', 'notices']) festival[name] ??= []
    const { user, sessionId } = authenticate(
      festival,
      req.get('Authorization')?.slice(7),
      db.secret,
    )
    let currentUser = user,
      response = {}
    const requireRole = (r) => check(currentUser?.role === r, 'Access denied.')
    const body = req.body || {},
      action = req.path.slice(1)
    if (req.method === 'POST') {
      festival.sessions = festival.sessions.filter((s) => s.until > Date.now())
      if (routes.actions.includes(action)) {
        check(currentUser, 'Please sign in.')
        response = controller.mutate(festival, currentUser, action, body) || {}
      } else if (action === 'login' || action === 'register') {
        if (action === 'register') currentUser = account(festival, body, 'Participant')
        else {
          currentUser = festival.users.find((v) => v.email === str(body.email).toLowerCase())
          str(body.password)
          check(
            currentUser && hash(body.password, currentUser.id) === currentUser.hash,
            'Incorrect email or password.',
          )
        }
        const t = id()
        festival.sessions.push({
          token: t,
          jwt: true,
          uid: currentUser.id,
          until: Date.now() + 86400000,
        })
        response.token = issue(currentUser, t, db.secret)
      } else if (action === 'logout')
        festival.sessions = festival.sessions.filter((s) => s.token !== sessionId)
      else if (action === 'profile') {
        requireRole('Participant')
        currentUser.name = str(body.name)
        currentUser.university = str(body.university)
      } else if (action === 'user') {
        requireRole('Admin')
        check(['Organizer', 'Judge'].includes(body.role), 'Invalid role.')
        account(festival, body, body.role)
      } else if (action === 'config' || action === 'clock') {
        requireRole('Admin')
        if (action === 'clock') {
          check(
            festival.initial || body.clock > festival.clock,
            'Select a later festival time.',
          )
          festival.initial = false
          closeEvents(festival, body.clock)
          festival.clock = body.clock
        } else {
          check(
            !festival.locked || festival.date === body.date,
            'Festival dates locked after first publication.',
          )
          festival.title = str(body.title)
          festival.date = body.date
        }
        validate(festival)
      } else {
        requireRole('Organizer')
        check(!festival.initial, 'Administrator must set the initial clock first.')
        check(['create', 'edit', 'publish', 'unpublish'].includes(action), 'Unknown action.')
        change(festival, currentUser, action, body)
      }
      return response
    }
    const { title, date, clock, locked } = festival
    return routes.read(action, {
      ...controller.view(festival, currentUser),
      title,
      date,
      clock,
      locked,
      initial: festival.initial,
      me: currentUser && safe(currentUser),
      users: currentUser?.role === 'Admin' ? festival.users.map(safe) : undefined,
      events: festival.events
        .filter(
          (e) => e.published || currentUser?.role === 'Admin' || e.owner === currentUser?.id,
        )
        .map((e) => ({
          ...e,
          ...controller.eventStats(festival, e, currentUser),
          state: state(e, clock),
          organizer: festival.users.find((v) => v.id === e.owner).name,
        })),
    })
  })
  res.json(result)
})
app.use(express.static(__dirname + '/../public'))
app.get('/{*path}', (req, res) =>
  res.sendFile(require('node:path').resolve(__dirname, '../public/index.html')),
)
app.use((err, req, res, next) =>
  res.status(err.status || 500).json({
    error: err.status ? err.message : 'Storage error. Try again.',
  }),
)
let db, pending
// Ek hi waqt mein aane wali requests MongoDB ka ek hi connection share karti hain.
function connect(uri) {
  if (!pending)
    pending = openDatabase(uri).catch((error) => {
      pending = null
      throw error
    })
  return pending
}
async function openDatabase(uri) {
  db = await storage(uri, seed)
}
async function start(uri, port, host) {
  await connect(uri)
  return app.listen(port, host)
}
module.exports = app
module.exports.start = start
module.exports.seed = seed
module.exports.listenWithStore = function (store, port = 0) {
  db = store.run
    ? store
    : {
        async run(write, execute) {
          const d = await store.findOne({ _id: 'P04' })
          const result = execute(d)
          if (write) {
            const version = d.version++
            check((await store.replaceOne({ _id: 'P04', version }, d)).matchedCount, 'Retry')
          }
          return result
        },
      }
  return app.listen(port, '127.0.0.1')
}
module.exports.account = account
