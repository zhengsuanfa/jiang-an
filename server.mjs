import { replayData, replaySample } from './native/replay.mjs'
import { fuse, rescue } from './native/fuse.mjs'
import http from 'node:http'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, readFileSync, mkdirSync, statSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { change, stamp } from './web/records.mjs'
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
const yolo = native && existsSync('.runtime/Detector.mlmodelc')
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
      proc.stdin.write(mode + data.toString('base64') + '\n')
    }).finally(() => backlog--)
  }
}
const vision = engine('.runtime/vision'),
  plus = engine('.runtime/plus')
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
    const combined = rescue(mode, objects, a)
    const elapsed = Math.round(performance.now() - start)
    stats.ready = true
    if (mode !== '0') {
      stats.done++
      stats.recent = [{ m: +mode, ms: elapsed, n: combined.length }, ...stats.recent].slice(0, 24)
    }
    return {
      ...a,
      elapsed,
      model: 'RT-DETR R18',
      people: [],
      objects: [...combined, ...extras],
      concepts: b.concepts,
      ...(mode === '3' ? {regions:b.regions || []} : {}),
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
