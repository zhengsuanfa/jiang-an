// Opt-in fetch of photographs for machine evaluation only. Nothing is placed in public/.
import { createHash } from 'node:crypto'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const root = '.runtime/bench',
  meta = root + '/instances_val2017.json',
  run = promisify(execFile)
const hash = (b) => createHash('sha256').update(b).digest('hex')
mkdirSync(root + '/images', { recursive: true })
const fetchTo = (url, path) =>
  run('curl', ['--proto', '=https', '-fsSL', '--max-time', '80', '--retry', '2', '-o', path, url])
if (!existsSync(meta))
  await fetchTo(
    'https://huggingface.co/datasets/merve/coco/resolve/main/annotations/instances_val2017.json',
    meta,
  )
const bytes = readFileSync(meta)
if (hash(bytes) !== 'e8c7f7908f1d7278341fae127d0da654f102f11bd7b21d8aeefa635b8c810b6f')
  throw Error('unexpected annotation file')
const { images, categories, annotations } = JSON.parse(bytes)
const data = images
  .filter((r) => r.license === 4)
  .map(({ id, width, height, file_name, flickr_url }) => {
    const ann = annotations.filter((a) => a.image_id === id)
    if (!ann.length || ann.some((a) => a.iscrowd)) return null
    const labels = ann.map(({ category_id, bbox: [x, y, w, h] }) => ({
      label: categories.find((c) => c.id === category_id).name,
      rect: [x / width, y / height, w / width, h / height],
    }))
    return {
      id,
      width,
      height,
      file: file_name,
      credit: flickr_url,
      license: 'CC BY 2.0',
      url: 'https://s3.amazonaws.com/images.cocodataset.org/val2017/' + file_name,
      labels,
      groups: [],
      split: 'test',
    }
  })
  .filter(Boolean)
  .sort((a, b) => hash('JA-v2-' + a.id).localeCompare(hash('JA-v2-' + b.id)))
if (!existsSync(root + '/captions_val2017.json'))
  await fetchTo(
    'https://huggingface.co/datasets/merve/coco/resolve/main/annotations/captions_val2017.json',
    root + '/captions_val2017.json',
  )
const capBytes = readFileSync(root + '/captions_val2017.json')
if (hash(capBytes) !== 'afe3b30e403dd7f228e2373023abbd60042a6e10ec6874d3652df034d289ebb9')
  throw Error('captions mismatch')
const captions = JSON.parse(capBytes).annotations
for (const row of data) row.captions = captions.filter((c) => c.image_id === row.id)
function select(key, n, people, re) {
  for (const row of data) {
    if (row.labels.filter((x) => x.label === 'person').length < people) continue
    const ids = row.captions.filter((c) => re.test(c.caption)).map((c) => c.id)
    if (!ids.length) continue
    row.groups.push(key)
    row.matched = { ...row.matched, [key]: ids }
    if (!--n) break
  }
}
select(
  'seated',
  24,
  1,
  /\b(?:woman|man|men|women|person|people|child|boy|girl|lady|guy|kids|children)\b.{0,30}\b(?:sitting|sits|squatting|kneeling|crouching|seated)\b/i,
)
select(
  'sport',
  24,
  2,
  /\b(?:(?:playing|play|plays) (?:tennis|soccer|baseball|frisbee|football|a game)|dancing|hugging|embracing)\b/i,
)
select('hat', 24, 1, /\b(?:cap|hats?|costume|mask)\b/i)
select('lying', 12, 1, /\b(?:fallen|lying)\b/i)
for (const r of data) delete r.captions
const rows = data.filter((r) => r.groups.length)
const plan = {
  selection: 'COCO val2017, license 4, non-crowd, caption regex only. Not event labels.',
  hash: hash(bytes),
  captions: hash(capBytes),
  rows,
}
const manifest = JSON.stringify(plan, null, 1) + '\n'
const target = 'docs/验收/动作对照.json'
if (existsSync(target) && hash(readFileSync(target)) !== hash(manifest))
  throw Error('refuse to alter locked selection')
writeFileSync(target, manifest)
console.log('locked', hash(manifest), rows.length, 'dev', rows.filter((r) => r.split === 'dev').length)
const digests = {},
  fails = []
let next = 0
await Promise.all(
  Array.from({ length: 5 }, async () => {
    while (next < rows.length) {
      const r = rows[next++],
        path = root + '/images/' + r.file
      try {
        if (!existsSync(path)) await fetchTo(r.url, path)
        const buf = readFileSync(path)
        if (buf[0] !== 255 || buf[1] !== 216 || buf.at(-2) !== 255 || buf.at(-1) !== 217)
          throw Error('invalid jpeg')
        digests[r.file] = hash(buf)
      } catch (e) {
        fails.push(r.file)
      }
    }
  }),
)
writeFileSync(
  'docs/验收/对照校验.sha256',
  Object.keys(digests)
    .sort()
    .map((f) => digests[f] + '  ' + root + '/images/' + f + '\n')
    .join(''),
)
console.log('cached', Object.keys(digests).length, 'failed', fails)
if (fails.length) process.exitCode = 1
