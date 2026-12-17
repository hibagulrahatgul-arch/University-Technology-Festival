const {MongoMemoryServer}=require('mongodb-memory-server-core')
const fs=require('node:fs')
fs.mkdirSync('private-db',{recursive:true})
MongoMemoryServer.create({instance:{dbPath:require('node:path').resolve('private-db'),storageEngine:'wiredTiger'}}).then(async m=>{
 await require('./server').start(m.getUri(),3000)
 console.log('http://localhost:3000')
})
