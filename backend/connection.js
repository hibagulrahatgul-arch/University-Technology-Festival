const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true })
const app = require('./server')

app
  .start(process.env.MONGODB_URI, 5000, '127.0.0.1')
  .then((server) => {
    server.once('listening', () => {
      console.log('MongoDB connected')
      console.log('Backend API: http://localhost:5000/api/data')
    })
    server.once('error', (error) => {
      console.error('Backend could not listen on port 5000:', error.code)
      process.exit(1)
    })
  })
  .catch((error) => {
    console.error('Check MONGODB_URI and Atlas network access.', error.name, error.code)
    process.exit(1)
  })
