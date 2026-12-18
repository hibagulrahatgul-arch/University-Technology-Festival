const jwt = require('jsonwebtoken')
const crypto = require('node:crypto')
const fallback = crypto.randomBytes(48).toString('hex')
function authenticate(festival, token, secret = fallback) {
  let sessionId = token,
    subject
  if (token?.includes('.')) {
    try {
      const claims = jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'P04' })
      sessionId = claims.jti
      subject = claims.sub
    } catch {
      return {}
    }
  }
  const session = festival.sessions.find(
    (s) =>
      s.token === sessionId && s.until > Date.now() && (s.jwt ? subject === s.uid : !subject),
  )
  return { user: festival.users.find((u) => u.id === session?.uid), sessionId }
}
function issue(user, sessionId, secret = fallback) {
  return jwt.sign({}, secret, {
    issuer: 'P04',
    subject: user.id,
    jwtid: sessionId,
    expiresIn: '24h',
  })
}
module.exports = { authenticate, issue }
