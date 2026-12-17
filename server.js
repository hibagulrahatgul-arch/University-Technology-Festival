// Vercel entry point and local launcher.
const app = require('./backend/server')
module.exports = app
if (require.main === module && !process.env.VERCEL) {
  app.start(process.env.MONGODB_URI, process.env.PORT || 3000)
}
