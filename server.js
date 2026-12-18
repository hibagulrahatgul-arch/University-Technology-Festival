// Vercel entry point and local launcher.
const app = require('./backend/server')
const express = require('express')
const handler = express()
handler.use(app)
module.exports = handler
if (require.main === module && !process.env.VERCEL) {
  const port = process.env.PORT || 3000
  app.start(process.env.MONGODB_URI, port).then((server) => {
    server.once('listening', () =>
      console.log('Open http://localhost:' + server.address().port),
    )
  })
}
