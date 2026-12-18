import fs from 'node:fs'
import { fuse } from '../native/fuse.mjs'
const samples = JSON.parse(fs.readFileSync('docs/验收/样本与题单.json')).rows.filter((row) =>
  row.groups.includes('crowd'),
)
const data = []
for (const row of samples) {
  const res = await fetch('http://127.0.0.1:4631/count', {
    method: 'POST',
    body: fs.readFileSync('.runtime/bench/images/' + row.file),
    headers: { Origin: 'http://127.0.0.1:4631', 'Content-Type': 'image/jpeg', 'X-JA01': '1' },
  })
  if (!res.ok) throw Error('Failed ' + res.status)
  data.push({ n: row.labels.filter((x) => x.label === 'person').length, r: await res.json() })
}
fs.writeFileSync('.runtime/submit01/dev.json', JSON.stringify(data))
for (let t = 25; t <= 60; t += 5) {
  const errors = data.map(({ n, r }) => Math.abs(n - fuse(r, t / 100).length) / n)
  console.log(
    t,
    'MAPE',
    ((errors.reduce((a, b) => a + b, 0) * 100) / errors.length).toFixed(2),
    'hit',
    errors.filter((x) => x <= 0.1).length,
    '/',
    errors.length,
  )
}
console.log('max', Math.max(...data.map((x) => x.r.elapsed)))
