const { MongoMemoryReplSet } = require('mongodb-memory-server-core')
const fs = require('node:fs')
fs.mkdirSync('private-db', { recursive: true })
MongoMemoryReplSet.create({
  instanceOpts: [{ dbPath: require('node:path').resolve('private-db') }],
  replSet: { count: 1, storageEngine: 'wiredTiger' },
}).then(async (replica) => {
  await require('./server').start(replica.getUri(), 3000)
  console.log('http://localhost:3000')
})
