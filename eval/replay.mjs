// Offline generation. No images uploaded or downloaded. No review/event writes.
import { local } from '../tests/harness.mjs'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const hash = (data) => createHash('sha256').update(data).digest('hex')
const ai = []
for (const [sheet, n] of [
  ['plaza', 16],
  ['drill', 16],
  ['controls', 16],
]) {
  const digest = hash(fs.readFileSync('public/art/' + sheet + '.png'))
  for (let i = 0; i < n; i++)
    ai.push({
      id: sheet + '-' + i,
      source: 'ai',
      mode: sheet === 'plaza' && i >= 4 && i < 8 ? 2 : 1,
      sheet,
      cell: i,
      digest,
    })
}
for (const [sheet, n] of [
  ['archive', 9],
  ['street', 4],
  ['props', 4],
  ['crowd', 1],
]) {
  const digest = hash(fs.readFileSync('public/art/' + sheet + '.png'))
  for (let i = 0; i < n; i++)
    ai.push({ id: sheet + (n > 1 ? i : ''), source: 'ai', mode: sheet === 'street' ? 2 : 1, digest })
}
ai.splice(3, 0, ai.pop())
const allow = process.argv.includes('--coco')
const allowed = new Map()
if (allow) {
  for (const [name, lock] of [
    ['样本与题单', '图像校验'],
    ['增补盲测', '增补校验'],
    ['动作对照', '对照校验'],
  ]) {
    const sums = new Map(
      fs
        .readFileSync('docs/验收/' + lock + '.sha256', 'utf8')
        .trim()
        .split('\n')
        .map((line) => line.split(/\s+/).reverse()),
    )
    for (const { id, file, license, credit, groups } of JSON.parse(
      fs.readFileSync('docs/验收/' + name + '.json'),
    ).rows) {
      assert.equal(license, 'CC BY 2.0')
      assert.equal(file, String(id).padStart(12, '0') + '.jpg')
      const key = file.slice(0, 12),
        path = '.runtime/bench/images/' + file
      const digest = hash(fs.readFileSync(path))
      assert.equal(digest, sums.get(path))
      if (!allowed.has(key)) {
        const mode = groups.includes('crowd')
          ? 1
          : groups.some((x) => ['car', 'bicycle', 'motorcycle', 'truck', 'bus'].includes(x))
            ? 2
            : 1
        allowed.set(key, { source: 'coco', id: key, license, credit, mode, digest })
      }
    }
  }
}
const coco = [...allowed.values()]
console.log('Queue:', ai.length, 'AI +', coco.length, 'COCO')
const bundle = (
  await build({
    stdin: {
      contents: `
import {measure} from './web/replay-data.mjs'
import {photo} from './web/media.mjs'
window.evaluateSample=async ({item,url})=>measure(item,url?await photo(url):null)
`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
  })
).outputFiles[0].text
fs.mkdirSync('.runtime/replay', { recursive: true })
await local(async (p, ctx) => {
  await p.evaluate(bundle)
  await p.route('**/__input/*.jpg', (route) => {
    const id = route.request().url().split('/').pop().slice(0, 12)
    if (!allowed.has(id)) return route.abort()
    return route.fulfill({ path: '.runtime/bench/images/' + id + '.jpg', contentType: 'image/jpeg' })
  })
  for (const [batch, file] of [
    [ai, 'public/replay-ai.json'],
    [coco, '.runtime/replay/coco.json'],
  ]) {
    if (!batch.length) continue
    const rows = []
    const start = new Date().toISOString()
    for (const item of batch) {
      const url = item.source === 'coco' ? '/__input/' + item.id + '.jpg' : null
      const result = await p.evaluate((o) => window.evaluateSample(o), { item, url })
      assert.ok(result.ms > 0)
      rows.push({ ...item, ...result })
      if (item.id === 'crowd' || rows.length % 20 === 0)
        console.log(
          item.id,
          rows.length,
          '/',
          batch.length,
          'last:',
          result.boxes.length,
          'boxes',
          result.ms,
          'ms',
        )
    }
    const packet = { start, finish: new Date().toISOString(), rows }
    fs.writeFileSync(file + '.part', JSON.stringify(packet) + '\n')
    fs.renameSync(file + '.part', file)
    console.log(
      file,
      rows.length,
      'samples',
      rows.reduce((s, r) => s + r.boxes.length, 0),
      'boxes',
    )
  }
})
