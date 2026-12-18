// Run only from the project root. Never change an existing account's password.
require('dotenv').config({ quiet: true })
const app = require('./server')
const { storage } = require('./storage')
async function main() {
  const email = process.env.PARTICIPANT_EMAIL,
    password = process.env.PARTICIPANT_PASSWORD
  if (!email || !password) throw Error('Missing participant environment variables')
  const db = await storage(process.env.MONGODB_URI, app.seed)
  try {
    const existing = await db.run(false, (d) => d.users.some((x) => x.email === email))
    if (!existing)
      await db.run(true, (d) =>
        app.account(
          d,
          {
            name: 'Festival Participant',
            email,
            password,
            division: 'B',
            university: 'University Technology Festival',
          },
          'Participant',
        ),
      )
    console.log(existing ? 'Participant already exists' : 'Participant created')
  } finally {
    await db.close()
  }
}
main().catch((e) => {
  console.error('Participant setup failed', e.name, e.code)
  process.exitCode = 1
})
