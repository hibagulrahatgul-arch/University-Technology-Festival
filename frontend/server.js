const express = require('express')
const http = require('node:http')
const path = require('node:path')
require('./build')

const app = express()
const assets = path.resolve(__dirname, '../public')

// Forward Axios requests to the local Express backend.
app.use('/api', (req, res) => {
  const upstream = http.request(
    {
      hostname: '127.0.0.1',
      port: 5000,
      method: req.method,
      path: req.originalUrl,
      headers: req.headers,
    },
    (response) => {
      res.writeHead(response.statusCode, response.headers)
      response.pipe(res)
    },
  )
  upstream.on('error', () => {
    if (!res.headersSent) res.status(502).json({ error: 'Start the backend on port 5000.' })
    else res.end()
  })
  req.pipe(upstream)
})
app.use(express.static(assets))
app.get('/{*path}', (req, res) => res.sendFile(path.join(assets, 'index.html')))
app
  .listen(5173, '127.0.0.1', () => {
    console.log('React frontend: http://localhost:5173')
  })
  .on('error', (error) => {
    console.error('Frontend could not listen on port 5173:', error.code)
    process.exit(1)
  })
