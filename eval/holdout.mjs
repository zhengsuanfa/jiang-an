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
const used = new Set(JSON.parse(readFileSync('docs/验收/样本与题单.json')).rows.map((r) => r.id))
const data = images
  .filter((r) => r.license === 4 && !used.has(r.id))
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
const by = (name, n, dev, test) => {
  let j = 0
  for (const row of data) {
    if (row.labels.filter((x) => x.label === name).length < n) continue
    if (n > 1) row.groups.push('crowd')
    else row.groups.push(name)
    if (j < dev) row.split = 'dev'
    if (++j === dev + test) break
  }
}
by('person', 8, 0, 30)
for (const name of ['car', 'bicycle', 'motorcycle', 'bus', 'truck']) by(name, 1, 0, 12)
for (const name of ['backpack', 'suitcase', 'umbrella', 'knife', 'handbag', 'tennis racket', 'bottle'])
  by(name, 1, 0, 12)
const rows = data.filter((r) => r.groups.length)
const queries = [
  '有行人的街景',
  '画面里有自行车',
  '有轿车的图片',
  '有人骑摩托车或停放的摩托车',
  '出现公交车',
  '有卡车',
  '有双肩包',
  '有雨伞',
  '有手提包',
  '黄色或其他颜色的拉杆箱',
]
const truth = [
  'person',
  'bicycle',
  'car',
  'motorcycle',
  'bus',
  'truck',
  'backpack',
  'umbrella',
  'handbag',
  'suitcase',
]
const questions = queries.map((text, i) => ({ text, category: truth[i] }))
questions[0].text = '图片里有人'
questions[9].text = '有拉杆箱'
const plan = {
  selection:
    'COCO val2017; license=4; exclude iscrowd; stratified by category before inference; excludes all earlier samples',
  hash: hash(bytes),
  questions,
  rows,
}
const manifest = JSON.stringify(plan, null, 1) + '\n'
const target = 'docs/验收/增补盲测.json'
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
  'docs/验收/增补校验.sha256',
  Object.keys(digests)
    .sort()
    .map((f) => digests[f] + '  ' + root + '/images/' + f + '\n')
    .join(''),
)
console.log('cached', Object.keys(digests).length, 'failed', fails)
if (fails.length) process.exitCode = 1
