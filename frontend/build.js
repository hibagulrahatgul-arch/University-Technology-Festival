const fs = require('node:fs')
const path = require('node:path')
const output = path.resolve(__dirname, '../public')
fs.mkdirSync(output, { recursive: true })
for (const file of ['style.css', 'index.html']) {
  fs.copyFileSync(path.join(__dirname, file), path.join(output, file))
}
require('esbuild').buildSync({
  entryPoints: [path.join(__dirname, 'client.jsx')],
  outfile: path.join(output, 'festival.js'),
  bundle: true,
  minify: true,
})
