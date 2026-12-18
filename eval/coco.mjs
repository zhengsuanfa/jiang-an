import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
const v = process.argv[2] || 'current',
  split = process.argv[3] || 'dev'
const origin = 'http://127.0.0.1:' + (process.env.PORT || 4610)
const hash = (b) => createHash('sha256').update(b).digest('hex')
const extra = split === 'holdout'
const bytes = readFileSync('docs/验收/' + (extra ? '增补盲测' : '样本与题单') + '.json')
if (
  hash(bytes) !==
  (extra
    ? '69256f66e0f04842bb2ed9b4c2a19477417d9f34d290c44405b95e15aa2d9d34'
    : 'bc9266b0e02c8796c039c1301c0924077e4c66bb962efa1e1951a4e9bf5208e9')
)
  throw Error('changed cohort')
const { rows, questions } = JSON.parse(bytes),
  samples = rows.filter((r) => extra || r.split === split)
const src = v === 'baseline' ? './.runtime/base/web/' : './web/'
const bundle = (
  await build({
    stdin: {
      contents: `
 import {infer,loadFile} from '${src}media.mjs'
 import * as logic from '${src}logic.mjs'
 import * as search from '${src}search.mjs'
 window.probe=async function(url,mode){
 const blob=await (await fetch(url)).blob()
 const start=performance.now(),image=await loadFile(blob)
 const r=await infer(image,mode),boxes=logic.mergePeople(r)
 const list=mode===1?boxes:mode===2?[...boxes,...logic.vehicles(r)]:mode===6?
 logic.reportFrame(6,[{...r,boxes}],logic.normalConfig[6],0,false).obs.boxes.filter(x=>x.label==='knife'):null
 if(mode===9){
 ${v === 'baseline' ? '' : "return {...search.indexImage(image,r),cam:0,time:'00:00:00',tags:'',ms:performance.now()-start}"}
 const keys=search.words([...r.objects.map(x=>x.label),...Object.keys(r.labels),...(r.people.length?['person']:[])].join(' '))
 return {...search.describe(image),keys,embedding:r.embedding,concepts:r.concepts,cam:0,time:'00:00:00',tags:'',ms:performance.now()-start}
 }
 return {boxes:list,ms:performance.now()-start}
 }
 window.rank=async function(rows,q){const t=performance.now()
 const results=search.matches(rows,q,0,'00:00','23:59')
 return {ids:results.slice(0,5).map(x=>x.id),ms:performance.now()-t}}
 `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
    logLevel: 'error',
  })
).outputFiles[0].text
const browser = await chromium.launch({ channel: 'chrome', headless: true })
function iou([a, b, c, d], [x, y, w, h]) {
  const inter =
    Math.max(0, Math.min(a + c, x + w) - Math.max(a, x)) *
    Math.max(0, Math.min(b + d, y + h) - Math.max(b, y))
  return inter / (c * d + w * h - inter || 1)
}
function metrics(truth, found) {
  const tp = found.filter(({ rect }) => {
    let best = -1,
      score = 0.499999
    truth.forEach((b, i) => {
      let t = iou(rect, b.rect)
      if (t > score) {
        score = t
        best = i
      }
    })
    if (best < 0) return false
    truth.splice(best, 1)
    return true
  }).length
  return [tp, found.length - tp, truth.length]
}
function summary(groups) {
  const [tp, fp, fn] = [0, 1, 2].map((i) => groups.reduce((s, a) => s + a[i], 0))
  return {
    tp,
    fp,
    fn,
    precision: tp / (tp + fp || 1),
    recall: tp / (tp + fn || 1),
    f1: (2 * tp) / (2 * tp + fp + fn || 1),
  }
}
function category(b) {
  return b.label === 'person'
    ? '人'
    : b.label === 'bicycle'
      ? '非机'
      : ['motorcycle', 'motorbike', 'car', 'truck', 'bus'].includes(b.label)
        ? '机'
        : ''
}
function times(list) {
  if (!list.length) return null
  list.sort((a, b) => a - b)
  return {
    n: list.length,
    median: list[Math.floor(list.length / 2)],
    p95: list[Math.ceil(list.length * 0.95) - 1],
    max: list.at(-1),
    over1s: list.filter((x) => x > 1000).length,
  }
}
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('page error', e.message))
  await page.route('**/*', (r) => {
    const url = r.request().url()
    if (!url.startsWith(origin + '/')) return r.abort()
    const path = url.slice(origin.length)
    if (/^\/image\/\d{12}\.jpg$/.test(path))
      return r.fulfill({
        path: '.runtime/bench/images/' + path.split('/').pop(),
        contentType: 'image/jpeg',
      })
    if (path === '/') return r.fulfill({ body: '<html></html>', contentType: 'text/html' })
    return r.continue()
  })
  await page.goto(origin)
  await page.addScriptTag({ content: bundle })
  const input = [],
    results = []
  for (const { file, id, groups } of samples) {
    if (!existsSync('.runtime/bench/images/' + file)) throw Error('missing ' + file)
    if (
      !readFileSync('docs/验收/' + (extra ? '增补校验' : '图像校验') + '.sha256', 'utf8').includes(
        hash(readFileSync('.runtime/bench/images/' + file)) + '  .runtime/bench/images/' + file,
      )
    )
      throw Error('sample changed')
    const row = { id, groups }
    for (const m of [
      groups.includes('crowd') && 1,
      groups.some((g) => ['car', 'bicycle', 'motorcycle', 'truck', 'bus'].includes(g)) && 2,
      groups.some((g) => ['knife', 'umbrella', 'tennis racket'].includes(g)) && 6,
      9,
    ].filter(Boolean)) {
      const x = await page.evaluate(([url, m]) => window.probe(url, m), ['/image/' + file, m])
      if (m === 9) {
        input.push({ ...x, id })
        row.indexMS = x.ms
      } else row[m] = x
    }
    results.push(row)
  }
  const rank = []
  for (const { text, category: cat } of questions) {
    const result = await page.evaluate(([inRows, q]) => window.rank(inRows, q), [input, text])
    const valid = samples.filter((s) => s.labels.some((x) => x.label === cat)).map((s) => s.id)
    rank.push({ text, ...result, valid: valid.length, hit: result.ids.some((x) => valid.includes(x)) })
  }
  const counts = [],
    traffic = [],
    knives = []
  for (const row of results) {
    const truth = samples.find((s) => s.id === row.id).labels
    if (row[1]) {
      const n = truth.filter((b) => b.label === 'person').length,
        pred = row[1].boxes.length
      counts.push({ id: row.id, n, pred, error: Math.abs(n - pred) / n })
    }
    if (row[2])
      traffic.push(
        Object.fromEntries(
          ['人', '机', '非机'].map((k) => [
            k,
            metrics(
              truth.filter((b) => category(b) === k),
              row[2].boxes.filter((b) => category(b) === k),
            ),
          ]),
        ),
      )
    if (row[6])
      knives.push(
        metrics(
          truth.filter((x) => x.label === 'knife'),
          row[6].boxes,
        ),
      )
  }
  const byClass = Object.fromEntries(
    ['人', '机', '非机'].map((c) => [c, summary(traffic.map((g) => g[c]))]),
  )
  const totals = {
    v,
    split,
    N: samples.length,
    crowd: {
      n: counts.length,
      within: counts.filter((x) => x.error <= 0.1).length,
      mape: counts.reduce((s, r) => s + r.error, 0) / counts.length,
    },
    traffic: summary(traffic.flatMap((r) => Object.values(r))),
    byClass,
    knife: summary(knives),
    queries: rank.filter((x) => x.hit).length,
    ms: Object.fromEntries(
      [1, 2, 6, 9].map((m) => [
        m,
        times(results.map((r) => (m === 9 ? r.indexMS : r[m]?.ms)).filter((x) => x !== undefined)),
      ]),
    ),
  }
  const evidence = {
    date: new Date().toISOString(),
    selection: hash(bytes),
    totals,
    counts,
    traffic,
    knives,
    rank,
    results,
  }
  writeFileSync((process.env.EVAL_DIR || 'docs/验收') + '/' + v + '-' + split + '.json', JSON.stringify(evidence, null, 1))
  console.log(JSON.stringify(totals))
} finally {
  await browser.close()
}
