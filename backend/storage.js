const mongoose = require('mongoose')
const { models } = require('./models')
const { randomBytes } = require('node:crypto')
const { isDeepStrictEqual } = require('node:util')
async function storage(uri, seed, dbName = 'tech_festival_p04') {
  const conn = await mongoose.createConnection(uri, { dbName, autoCreate: false }).asPromise()
  try {
    const profile = conn.db.collection('users'),
      guard = conn.db.collection('festival_guard'),
      tables = models(conn)
    const key = { _id: 'P04' }
    for (const table of Object.values(tables)) await table.createIndexes()
    if (!(await profile.findOne(key, { projection: { _id: 1 } })))
      await profile.updateOne(key, { $setOnInsert: seed() }, { upsert: true })
    const secret = await guard.findOneAndUpdate(
      key,
      { $setOnInsert: { secret: randomBytes(48).toString('hex'), revision: 0 } },
      { upsert: true, returnDocument: 'after' },
    )
    return {
      secret: process.env.JWT_SECRET || secret.secret,
      close: () => conn.close(),
      async run(write, execute) {
        // Guard pehle update hota hai. Write conflict par driver poori transaction dobara chalata hai.
        return conn.transaction(
          async (session) => {
            if (write) await guard.updateOne(key, { $inc: { revision: 1 } }, { session })
            const festival = await profile.findOne(key, { session })
            const original = {}
            for (const [name, table] of Object.entries(tables)) {
              festival[name] = await table.find({}).session(session).lean()
              original[name] = new Map(
                festival[name].map((row) => [row._id, structuredClone(row)]),
              )
            }
            const result = execute(festival)
            if (write) {
              for (const [name, table] of Object.entries(tables)) {
                const ops = []
                for (const item of festival[name]) {
                  const prev = original[name].get(item._id)
                  if (!prev) ops.push({ insertOne: { document: item } })
                  else if (!isDeepStrictEqual(prev, item))
                    ops.push({ replaceOne: { filter: { _id: item._id }, replacement: item } })
                }
                if (ops.length) await table.bulkWrite(ops, { session })
                delete festival[name]
              }
              const version = festival.version++
              if (
                !(await profile.replaceOne({ ...key, version }, festival, { session }))
                  .matchedCount
              )
                throw Error('Concurrent profile change')
            }
            return result
          },
          {
            readConcern: { level: 'snapshot' },
            writeConcern: { w: 'majority' },
            readPreference: 'primary',
          },
        )
      },
    }
  } catch (error) {
    await conn.close()
    throw error
  }
}
module.exports = { storage }
