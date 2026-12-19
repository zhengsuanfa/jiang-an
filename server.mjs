import { replayData, replaySample } from './native/replay.mjs'
import { fuse, rescue, overlap } from './native/fuse.mjs'
import http from 'node:http'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, readFileSync, mkdirSync, statSync } from 'node:fs'
import { resolve, extname, sep, basename } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { change, stamp, reportStats, templateNarrative } from './web/records.mjs'
import { tokens } from './native/prompts.mjs'
import {
  saigConfig,
  createChat,
  parseQuery,
  planTexts,
  narrate,
  checkNarrative,
} from './native/saig.mjs'
// SAIG settings live in .env (git-ignored). Variables already set in the
// environment win, so tests can disable SAIG with SAIG_API_KEY= .
if (existsSync('.env')) process.loadEnvFile('.env')
const saig = saigConfig()
const chat = createChat(saig)
const port = Number(process.env.PORT || 4610)
const dir = resolve(process.env.BUILD_DIR || 'dist')
mkdirSync('.runtime', { recursive: true, mode: 0o700 })
const db = new DatabaseSync(
  process.env.TEST_DB === '1'
    ? ':memory:'
    : process.env.CLASSROOM === '1'
      ? '.runtime/classroom.sqlite'
      : '.runtime/local.sqlite',
)
db.exec(
  'CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY,demo INTEGER NOT NULL,record TEXT NOT NULL,image BLOB)',
)
db.exec(
  'CREATE TABLE IF NOT EXISTS evidence (event TEXT, idx INTEGER, image BLOB, PRIMARY KEY(event,idx))',
)
const insert = db.prepare('INSERT INTO events VALUES(?,?,?,?)')
const get = db.prepare('SELECT record FROM events WHERE id=?')
const native = existsSync('.runtime/vision') && process.platform === 'darwin'
// Model files can be overridden with environment variables (see README); the
// native workers inherit this environment.
const yolo = native && existsSync(process.env.DETECTOR_MLMODELC || '.runtime/Detector.mlmodelc')
const known = { 'rt.onnx': 'RT-DETR R18', 'clip-vision.onnx': 'CLIP ViT-B/32' }
const modelName = (file, fallback) =>
  known[file] || (file ? file.replace(/\.[a-z]+$/i, '') : fallback)
const engines = {
  detector: modelName(basename(process.env.RTDETR_ONNX || 'models/rt.onnx')),
  clip: modelName(basename(process.env.CLIP_VISION_ONNX || 'models/clip-vision.onnx')),
  yolo: yolo ? 'YOLOv3 FP16 (Core ML)' : null,
}
const kit =
  existsSync('guide-server.mjs') && existsSync('清单.json') ? await import('./guide-server.mjs') : null
const workers = new Set()
function engine(binary) {
  let worker,
    pending = [],
    backlog = 0
  return function (data, mode) {
    if (!native || backlog > 12) throw Error('本机引擎未就绪或繁忙')
    if (!worker) {
      const proc = (worker = spawn(binary, ['--worker'], {
        stdio: ['pipe', 'pipe', 'inherit'],
      }))
      workers.add(proc)
      createInterface({ input: proc.stdout }).on('line', (line) => {
        if (proc !== worker) return
        const req = pending.shift()
        if (req) {
          try {
            const x = JSON.parse(line)
            if (x.error) throw Error()
            req.done(x)
          } catch {
            req.fail(Error('无法分析此图片'))
          }
        }
      })
      function terminate() {
        if (proc !== worker) return
        workers.delete(proc)
        worker = null
        pending.splice(0).forEach((r) => r.fail(Error('本机引擎已停止')))
      }
      proc.on('error', terminate)
      proc.on('exit', terminate)
      proc.stdin.on('error', () => proc.kill())
    }
    backlog++
    return new Promise((done, fail) => {
      const proc = worker,
        timer = setTimeout(() => proc.kill(), 45000)
      pending.push({
        done: (x) => {
          clearTimeout(timer)
          done(x)
        },
        fail: (e) => {
          clearTimeout(timer)
          fail(e)
        },
      })
      proc.stdin.write(mode + (typeof data === 'string' ? data : data.toString('base64')) + '\n')
    }).finally(() => backlog--)
  }
}
const vision = engine('.runtime/vision'),
  plus = engine('.runtime/plus')
// #07/#09 appearance index: CLIP image embeddings of the whole frame and of
// detected people and objects (tight crops, any detector label, score >= 0.3),
// computed by the local worker. They are returned only to this loopback page,
// which keeps them in its own IndexedDB; nothing is sent to an external service.
async function embed(raw, combined, detected) {
  const iou = (a, b) => overlap(a, b)
  const picked = []
  for (const o of [...combined, ...fuse({ objects: detected }, 0.3)]
    .filter((o) => o.score >= 0.3 && o.rect[2] > 0.008 && o.rect[3] > 0.012)
    .sort((a, b) => b.score - a.score))
    if (!picked.some((p) => iou(p, o) > 0.7)) picked.push(o)
  picked.sort((a, b) => b.score * b.rect[2] * b.rect[3] - a.score * a.rect[2] * a.rect[3])
  const crops = picked.slice(0, 16).map(({ label, score, rect }) => ({ label, score, rect }))
  const rects = [[0, 0, 1, 1], ...crops.map((c) => c.rect)].map((r) =>
    r.map((v) => Math.round(v * 1e4) / 1e4),
  )
  const { embeds } = await plus(JSON.stringify(rects) + ' ' + raw.toString('base64'), 'E')
  return {
    embedding: embeds[0]?.length === 512 ? embeds[0] : null,
    crops: crops
      .map((c, i) => ({ ...c, vec: embeds[i + 1] }))
      .filter((c) => c.vec?.length === 512),
  }
}
async function encodeTexts(texts) {
  if (!native) return null
  const { texts: vectors } = await plus(
    Buffer.from(JSON.stringify(texts.map(tokens))).toString('base64'),
    'T',
  )
  return vectors
}
// #09: SAIG reads the sentence (text only) and writes a JSON plan plus English
// CLIP prompts; the local CLIP text encoder turns those prompts into vectors.
const understood = new Map(),
  asking = new Map()
function understand(q) {
  const hit = understood.get(q)
  if (hit && (hit.source === 'saig' || Date.now() - hit.at < 60000)) return hit
  // The same sentence asked twice at once shares one SAIG call.
  if (!asking.has(q)) asking.set(q, ask(q).finally(() => asking.delete(q)))
  return asking.get(q)
}
async function ask(q) {
  let out
  try {
    if (!saig) throw Error('未配置 SAIG')
    const plan = await parseQuery(q, chat)
    const { texts, index } = planTexts(plan)
    const vectors = await encodeTexts(texts)
    out = { source: 'saig', model: plan.model, plan, index, vectors, at: Date.now() }
  } catch (e) {
    out = { source: 'rule', reason: String(e.message || '解析失败').slice(0, 60), at: Date.now() }
  }
  if (understood.size > 200) understood.delete(understood.keys().next().value)
  understood.set(q, out)
  return out
}
// #10: deterministic counts go to SAIG (numbers and category names only); the
// narrative is kept only if every number in it matches the counts.
const narratives = new Map()
async function narrative(stats) {
  const key = JSON.stringify(stats),
    hit = narratives.get(key)
  if (hit && (hit.source === 'saig' || !saig || Date.now() - hit.at < 60000)) return { ...hit, stats }
  let out = { source: 'template', text: templateNarrative(stats) }
  if (!saig) out.reason = '未配置 SAIG'
  else
    try {
      const { text, model } = await narrate(stats, chat)
      const check = checkNarrative(text, stats)
      if (check.ok) out = { source: 'saig', model, text }
      else out.reason = 'SAIG 叙述未通过数字核对：' + check.reason
    } catch (e) {
      out.reason = String(e.message || 'SAIG 失败').slice(0, 60)
    }
  if (narratives.size > 100) narratives.delete(narratives.keys().next().value)
  narratives.set(key, { ...out, at: Date.now() })
  return { ...out, stats }
}
const streams = new Set()
const stats = { done: 0, failed: 0, busy: 0, recent: [], ready: false }
const publish = (changed = false) => {
  const msg = 'data: ' + JSON.stringify({ ...stats, changed }) + '\n\n'
  for (const res of streams) res.write(msg)
}
setInterval(() => {
  for (const res of streams) res.write(': keepalive\n\n')
}, 15000).unref()
async function analyze(raw, mode, tile = false) {
  const start = performance.now()
  if (mode !== '0') {
    stats.busy++
    publish()
  }
  try {
    const portable = mode === '1' && !yolo
    if (portable && tile) {
      const { objects } = await plus(raw, '1')
      return {
        objects: objects.filter((x) => x.label === 'person'),
        elapsed: Math.round(performance.now() - start),
      }
    }
    const [a, b] = await Promise.all([
      '01234568'.includes(mode)
        ? vision(raw, mode)
        : { poses: [], labels: {}, reachPairs: 0, objects: [] },
      plus(raw, portable ? '2' : mode),
    ])
    const extras = a.objects.filter(
      (x) => x.label === 'largeRectangle' || (mode === '6' && x.label === 'knife'),
    )
    const objects = fuse(b, mode === '2' ? 0.42 : mode === '6' ? 0.125 : 0.35).filter((x) => {
      if (mode === '2' && x.label === 'person') return x.score >= 0.5
      return mode !== '6' || x.label === 'knife' || x.score >= 0.35
    })
    for (const o of objects) o.source ||= engines.detector
    const combined = rescue(mode, objects, a)
    for (const o of extras) o.source ||= o.label === 'largeRectangle' ? 'Apple Vision' : 'Vision/CoreML'
    const index =
      mode === '7' || mode === '9' ? await embed(raw, combined, b.objects).catch(() => null) : null
    const embedding = index?.embedding
    const used = new Set([...combined, ...extras].map((o) => o.source))
    if ('01234568'.includes(mode)) used.add('Apple Vision')
    if (a.detector) used.add(engines.yolo || 'YOLOv3 (Core ML)')
    if (Object.keys(b.concepts || {}).length || embedding) used.add(engines.clip)
    used.add(engines.detector)
    const elapsed = Math.round(performance.now() - start)
    stats.ready = true
    if (mode !== '0') {
      stats.done++
      stats.recent = [{ m: +mode, ms: elapsed, n: combined.length }, ...stats.recent].slice(0, 24)
    }
    return {
      ...a,
      elapsed,
      model: [...used].join(' + '),
      people: [],
      objects: [...combined, ...extras],
      concepts: b.concepts,
      ...(index ? { embedding: index.embedding, crops: index.crops } : {}),
      ...(mode === '3' || mode === '8' ? { regions: b.regions || [] } : {}),
      proposals: portable
        ? {
            objects: b.objects.filter((x) => x.label === 'person'),
            other: b.other.filter((x) => x.label === 'person'),
          }
        : undefined,
    }
  } catch (e) {
    stats.ready = false
    if (mode !== '0') stats.failed++
    throw e
  } finally {
    if (mode !== '0') stats.busy--
    publish()
  }
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
}
const server = http.createServer(async (req, res) => {
  function reply(code, value, type = 'application/json') {
    res.writeHead(code, { 'Content-Type': type })
    res.end(type === 'application/json' ? JSON.stringify(value) : value)
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  )
  try {
    const h = req.headers.host
    if (
      !['127.0.0.1:' + port, 'localhost:' + port].includes(h) ||
      (req.headers.origin && req.headers.origin !== 'http://' + h)
    )
      return reply(403, { error: '只允许本机访问' })
    const url = new URL(req.url, 'http://' + h),
      path = url.pathname
    // A link from chat is a cross-site navigation, not an API call. Only the
    // top-level app shell may be opened that way, never records or images.
    const entry =
      path === '/' || path === '/index.html' || path === '/admin.html' || (kit && path === '/guide')
    const openingPage =
      entry &&
      req.method === 'GET' &&
      req.headers['sec-fetch-mode'] === 'navigate' &&
      req.headers['sec-fetch-dest'] === 'document'
    if (req.headers['sec-fetch-site'] === 'cross-site' && !openingPage)
      return reply(403, { error: '只允许本机访问' })
    if (entry && req.method === 'HEAD') {
      const file = resolve(dir, 'index.html')
      return reply(existsSync(file) ? 200 : 404, '', mime['.html'])
    }
    if (req.method === 'GET') {
      if (path === '/favicon.ico') return reply(204, '', 'image/x-icon')
      if (kit && path === '/guide')
        return reply(200, readFileSync(resolve(dir, 'guide.html')), mime['.html'])
      if (kit && path.startsWith('/kit/')) return await kit.serve(path, res)
      if (path === '/api/replay') return reply(200, replayData())
      const sample = path.match(/^\/api\/replay\/(\d{12})\.jpg$/)
      if (sample) {
        const bytes = replaySample(sample[1])
        return bytes ? reply(200, bytes, 'image/jpeg') : reply(404, { error: '样本不存在或校验失败' })
      }
      if (path === '/api/validation') {
        const read = (name) => JSON.parse(readFileSync(resolve('docs/验收', name + '.json')))
        const batches = ['v21-holdout', 'v21-test', 'baseline-test']
        if (existsSync('docs/验收/classroom-holdout.json')) batches.unshift('classroom-holdout')
        const runs = batches.map((name) => {
          const { date, totals, rank } = read(name)
          return { name, date, ...totals, searchMS: Math.max(...rank.map((v) => v.ms)) }
        })
        return reply(200, { runs, additional: read('补充实测').summary })
      }
      if (path === '/api/live') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' })
        streams.add(res)
        res.on('close', () => streams.delete(res))
        res.write('data: ' + JSON.stringify({ ...stats, changed: true }) + '\n\n')
        return
      }
      if (path === '/api/events') {
        const demo = url.searchParams.get('demo') === '1' ? 1 : 0
        const rows = db
          .prepare('SELECT record FROM events WHERE demo=? ORDER BY rowid DESC')
          .all(demo)
          .map((r) => JSON.parse(r.record))
          .filter((r) => !demo || r.version === 2)
        return reply(200, {
          rows,
          native,
          yolo,
          kit: !!kit,
          classroom: process.env.CLASSROOM === '1',
          version: 2,
          detector: native && existsSync('.runtime/plus'),
          engines,
          saig: saig ? { model: saig.model, calls: chat.calls() } : null,
        })
      }
      if (path.startsWith('/api/image/')) {
        const [id, num] = path.slice(11).split('/')
        const row = num
          ? db.prepare('SELECT image FROM evidence WHERE event=? AND idx=?').get(id, +num)
          : db.prepare('SELECT image FROM events WHERE id=?').get(id)
        if (row?.image) return reply(200, row.image, 'image/jpeg')
        return reply(404, { error: '图片不存在' })
      }
      const f = resolve(dir, '.' + (path === '/' ? '/index.html' : path)),
        type = mime[extname(f)]
      if (f.startsWith(dir + sep) && type && existsSync(f) && statSync(f).isFile()) {
        if (type === 'image/png') res.setHeader('Cache-Control', 'private,max-age=3600')
        return reply(200, readFileSync(f), type)
      }
      return reply(404, { error: '不存在' })
    }
    if (
      req.method !== 'POST' ||
      req.headers.origin !== 'http://' + h ||
      req.headers['x-jiang-an'] !== '1'
    )
      return reply(403, { error: '请求已拒绝' })
    let size = 0,
      parts = []
    for await (const part of req) {
      size += part.length
      if (size > 6e6) return reply(413, { error: '图片过大' })
      parts.push(part)
    }
    const raw = Buffer.concat(parts)
    if (path === '/api/analyze') {
      // Empty POST: the page checks it is talking to this Mac, not the hosted demo (503).
      if (!raw.length) return reply(200, { local: true })
      const mode = url.searchParams.get('mode')
      if (!/^[0-9]$/.test(mode) || raw[0] !== 255 || raw[1] !== 216) throw Error('仅支持 JPEG 输入')
      return reply(200, await analyze(raw, mode, url.searchParams.get('tile') === '1'))
    }
    const x = JSON.parse(raw)
    if (path === '/api/add') {
      if (
        !Number.isInteger(x.m) ||
        x.m < 1 ||
        x.m > 9 ||
        !x.place?.trim() ||
        !x.info?.trim() ||
        !x.image?.startsWith('data:image/jpeg;base64,')
      )
        throw Error('缺少图片或信息')
      const date = stamp(),
        image = Buffer.from(x.image.split(',')[1], 'base64')
      const demo = x.demo === true
      const lesson = demo && x.lesson === date.slice(0, 10) + '-' + x.m ? x.lesson : null
      if (lesson) {
        const original = db
          .prepare("SELECT record FROM events WHERE demo=1 AND json_extract(record,'$.lesson')=?")
          .get(lesson)
        if (original) return reply(200, JSON.parse(original.record))
      }
      const id =
        (demo ? 'D' : 'J') +
        String(
          db.prepare('SELECT count(*) n FROM events WHERE demo=?').get(demo ? 1 : 0).n + 1,
        ).padStart(4, '0')
      const extra = Array.isArray(x.supporting) ? x.supporting.slice(0, 10) : []
      const evidence = extra.map((v, i) => ({
        time: String(v.time).slice(0, 8),
        offset: Number(v.offset),
        pic: '/api/image/' + id + '/' + i,
      }))
      const row = {
        version: 2,
        lesson,
        capture: /^\d\d:\d\d:\d\d$/.test(x.capture) ? x.capture : null,
        series:
          [1, 5].includes(x.m) && Array.isArray(x.series)
            ? x.series.slice(0, 90).filter(Number.isInteger)
            : [],
        id,
        date,
        slot: Number.isInteger(x.slot) && x.slot >= 1 && x.slot <= 9 ? x.slot : x.m,
        place: x.place.trim().slice(0, 50),
        m: x.m,
        s: 0,
        info: x.info.slice(0, 200),
        pic: '/api/image/' + id,
        demo,
        evidence,
        rev: 0,
        log: [
          {
            date,
            by: lesson ? '本机分析' : '值班岗',
            msg: (lesson ? '教学候选 · ' : '提交复核 · ') + (x.detail || '').slice(0, 500),
          },
        ],
      }
      db.exec('BEGIN IMMEDIATE')
      try {
        insert.run(id, demo ? 1 : 0, JSON.stringify(row), image)
        extra.forEach((v, i) => {
          if (!v.image.startsWith('data:image/jpeg;base64,')) throw Error('附图无效')
          db.prepare('INSERT INTO evidence VALUES(?,?,?)').run(
            id,
            i,
            Buffer.from(v.image.split(',')[1], 'base64'),
          )
        })
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
      publish(true)
      return reply(200, row)
    }
    if (path === '/api/query') {
      const q = String(x.q || '')
        .trim()
        .slice(0, 200)
      if (!q) throw Error('请输入查询')
      const { at, ...out } = await understand(q)
      return reply(200, out)
    }
    if (path === '/api/report') {
      const day = String(x.day || '')
      if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw Error('日期无效')
      const demo = x.demo === true
      const rows = db
        .prepare('SELECT record FROM events WHERE demo=?')
        .all(demo ? 1 : 0)
        .map((r) => JSON.parse(r.record))
        .filter((r) => !demo || r.version === 2)
      return reply(200, await narrative(reportStats(rows, day)))
    }
    if (path === '/api/update') {
      let row = JSON.parse(get.get(x.id).record)
      if (x.rev !== row.rev) return reply(409, { error: '记录已更新，请刷新后重试' })
      const dt = stamp()
      const updated = change(row, x.action, x.note, dt)
      db.prepare('UPDATE events SET record=? WHERE id=?').run(JSON.stringify(updated), x.id)
      publish(true)
      return reply(200, updated)
    }
    reply(404, { error: '接口不存在' })
  } catch (e) {
    reply(400, { error: e.message?.slice(0, 100) || '请求失败' })
  }
})
server.listen(port, '127.0.0.1', () => {
  console.log('江岸智巡 http://127.0.0.1:' + port)
  if (native && process.env.WARMUP !== '0') {
    const demo = readFileSync(resolve(dir, 'art/crowd.png'))
    analyze(demo, '0')
      .then(() => console.log('Vision 预热完成'))
      .catch((e) => console.error('预热失败：', e.message))
  }
})
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    for (const proc of workers) proc.kill()
    server.close()
    db.close()
    process.exit()
  })
