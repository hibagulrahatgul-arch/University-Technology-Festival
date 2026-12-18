const { seed, listenWithStore } = require('./server')
let data = seed()
listenWithStore(
  {
    async findOne() {
      return structuredClone(data)
    },
    async replaceOne({ version }, next) {
      if (data.version !== version) return { matchedCount: 0 }
      data = next
      return { matchedCount: 1 }
    },
  },
  3100,
)
console.log('Temporary preview http://127.0.0.1:3100')
