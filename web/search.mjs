import { crop, canvas, photo } from './media.mjs'
import { cameras, targets } from './vocab.mjs'
import { appearance as A, search as S } from './tuning.mjs'
export { cameras }
// Rule parser: the fallback when the SAIG text model is not configured or fails
// (the page then shows 「规则解析」). The SAIG path is planMatches() below.
export const lexicon = {
  red: /红/,
  yellow: /黄|金色/,
  blue: /蓝/,
  green: /绿/,
  white: /白/,
  black: /黑|深色/,
  gray: /灰/,
  person: /游客|行人|的人|有人|人员|衣|外套|路人|小孩|大人|人群/,
  motorcycle: /摩托|机车/,
  bus: /公交|巴士|大巴|客车/,
  truck: /货车|卡车|皮卡/,
  handbag: /手提包|挎包|手袋/,
  cat: /猫/,
  dog: /狗|犬/,
  bench: /长椅/,
  bottle: /瓶/,
  chair: /椅子/,
  boat: /船/,
  train: /火车/,
  crowd: /人群|拥挤/,
  backpack: /背包|双肩包|书包/,
  suitcase: /拉杆箱|行李箱|旅行箱|行李/,
  car: /汽车|轿车|车子|(?<!非)机动车/,
  bicycle: /自行车|单车|电动车|电瓶车|非机动车/,
  umbrella: /雨伞|打伞/,
  knife: /刀具|长刀/,
  box: /包裹|纸箱/,
  mask: /面具/,
}
export function parse(q) {
  const match = q.match(
    /(下午|晚上|上午|早上)?\s*([0-9]{1,2}|[一二三四五六七八九十])(?:点|时|:)(\d{1,2})?分?\s*(之后|以后|后|之前|以前|前)?/,
  )
  let time = null
  if (match) {
    let h = Number(match[2]) || '零一二三四五六七八九十'.indexOf(match[2])
    if (match[2] === '0' || match[2] === '00') h = 0
    if (['下午', '晚上'].includes(match[1]) && h < 12) h += 12
    time = { before: match[4]?.includes('前'), minute: h * 60 + Number(match[3] || 0) }
  }
  return { time, keys: Object.keys(lexicon).filter((k) => lexicon[k].test(q)) }
}
export function words(text) {
  const l = text.toLowerCase().split(/[ ,，/]+/)
  return [
    ...new Set([
      ...parse(text).keys,
      ...l.map(
        (k) =>
          ({
            motorbike: 'motorcycle',
            bag: 'backpack',
            luggage: 'suitcase',
            package: 'box',
            cardboard: 'box',
          })[k] || k,
      ),
    ]),
  ]
}
function color(r, g, b) {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b)
  if (max < 65) return 1
  if (max - min < 30) return max > 185 ? 2 : 3
  if (r > g * 1.35 && r > b * 1.2) return 4
  if (r > 130 && g > b * 1.55 && r >= g * 0.85) return 5
  if (b > r * 1.1 && b >= g) return 6
  if (g > r && g > b) return 7
  return 0
}
export function describe(img) {
  // Rule fallback only: coarse, quantized colour names for the regex parser.
  const c = canvas(32, 32),
    ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0, 32, 32)
  const px = ctx.getImageData(0, 0, 32, 32).data,
    h = Array(32).fill(0)
  for (let y = 11; y < 31; y++)
    for (let x = 4; x < 28; x++) {
      const i = 4 * (x + y * 32),
        n = color(px[i], px[i + 1], px[i + 2]),
        weight = x >= 12 && x < 20 ? 4 : 1
      h[n + 8 * ((x >= 16 ? 1 : 0) + (y >= 21 ? 2 : 0))] += weight / 240
    }
  const colors = ['', 'black', 'white', 'gray', 'red', 'yellow', 'blue', 'green'].filter(
    (k, i) => i && h[i] + h[i + 8] + h[i + 16] + h[i + 24] > (i <= 3 ? 0.65 : 0.27),
  )
  return { h, colors }
}
export function cosine(a, b) {
  if (!a?.length || a.length !== b?.length) return null
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}
// Index entry: detector labels, CLIP similarities, and CLIP image embeddings of
// the frame (embedding) and of tight crops of detected people and objects
// (crops). Computed by the local worker, stored only in this browser's
// IndexedDB and never sent out; no face templates.
export function indexImage(img, r, tags = '') {
  const features = r.objects
    .filter((b) => b.score >= 0.35 && b.rect[2] * img.width >= 10 && b.rect[3] * img.height >= 16)
    .slice(0, 48)
    .map((b) => ({
      ...b,
      colors: describe(crop(img, b.rect, 96)).colors,
      ratio: (b.rect[2] * img.width) / (b.rect[3] * img.height),
    }))
  const confidence = {}
  for (const o of r.objects)
    if (o.score >= 0.35) confidence[o.label] = Math.max(confidence[o.label] || 0, o.score)
  for (const [k, v] of Object.entries(r.labels))
    if (v >= 0.35) confidence[k] = Math.max(confidence[k] || 0, v)
  const keys = words([...Object.keys(confidence), tags].join(' '))
  return {
    colors: describe(img).colors,
    ratio: img.width / img.height,
    features,
    keys,
    concepts: r.concepts,
    confidence,
    embedding: r.embedding || null,
    crops: (r.crops || []).map(({ label, score, rect, vec }) => ({ label, score, rect, vec })),
  }
}
const size = (f) => f.score * f.rect[2] * f.rect[3]
// #07: cosine similarity of CLIP image embeddings, person crop to person crops,
// object crop to object crops (any detector label: a wrong label still crops
// the right region). The frame embedding stands in when there is no crop of
// that kind. Similarity is not identity.
export function appearance(ref, row, type) {
  if (!ref) return 0
  const people = type === '人员外观'
  const kind = (c) => c.vec?.length && (c.label === 'person') === people
  const query = (ref.crops || []).filter(kind).sort((a, b) => size(b) - size(a))[0]?.vec || ref.embedding
  const pool = (row.crops || []).filter(kind).map((c) => c.vec)
  if (!pool.length && row.embedding) pool.push(row.embedding)
  return Math.max(0, ...pool.map((v) => cosine(query, v) ?? 0))
}
export const appearanceThreshold = A.threshold
const palette = ['red', 'black', 'white', 'yellow', 'blue', 'gray', 'green']
function rank(r, keys, q) {
  const objects = keys.filter((k) => !palette.includes(k))
  const binding = [
    ...q.matchAll(
      /(红|黑|白|黄|蓝|灰|绿)(?:色)?(?:的)?(外套|上衣|衣服|双肩包|背包|行李箱|拉杆箱|雨伞|汽车|手提包)/g,
    ),
  ]
  let value = 0
  for (const key of keys) {
    const score = r.confidence?.[key] || 0,
      concept = r.concepts?.[key] || 0
    if (palette.includes(key)) {
      const bound = binding.find((b) => parse(b[1]).keys.includes(key))
      const targets = bound ? parse(bound[2]).keys : objects
      const local = r.features?.some(
        (f) => (!targets.length || targets.includes(f.label)) && f.colors.includes(key),
      )
      if (local || r.keys.includes(key)) value += 1
      else if (r.colors.includes(key) && !bound) value += 0.5
      else return -1
    } else if (score || r.keys.includes(key)) value += 1 + score + concept
    else if (concept >= 0.235) value += concept
    else return -1
  }
  return value
}
export function matches(rows, q, cam, start, end) {
  const { keys, time } = parse(q)
  return rows
    .filter((r) => {
      const t = r.time.slice(0, 5),
        mins = Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
      return (
        (!cam || r.cam === cam) &&
        t >= start &&
        t <= end &&
        (!time || (time.before ? mins <= time.minute : mins >= time.minute))
      )
    })
    .map((r) => ({ ...r, hits: rank(r, keys, q) }))
    .filter((r) =>
      keys.length
        ? r.hits >= 0
        : !q.trim() ||
          r.tags.includes(q.trim()) ||
          (time && /^(上午|下午|早上|晚上)?[\d点时:分前后以后之\s]+$/.test(q)),
    )
    .sort((a, b) => b.hits - a.hits || a.time.localeCompare(b.time))
}
// #09 SAIG path. result.plan: validated JSON from the SAIG text model;
// result.vectors: local CLIP text encodings of its English prompts (result.index
// says which vector is which). All matching below runs in this browser.
export function colorScore(vec, palette, color) {
  const sims = Object.entries(palette)
    .map(([c, t]) => [c, (cosine(vec, t) ?? 0) * S.colorScale])
    .sort((a, b) => b[1] - a[1])
  const sum = sims.reduce((s, x) => s + Math.exp(x[1] - sims[0][1]), 0)
  const at = sims.findIndex((x) => x[0] === color)
  // CLIP confuses neighbouring shades (black/gray, red/orange); accept top-k.
  return {
    p: at < 0 ? 0 : Math.exp(sims[at][1] - sims[0][1]) / sum,
    top: at >= 0 && at < S.colorTop,
  }
}
export function rankPlan(r, { plan, index, vectors }) {
  if (!r.embedding || !vectors) return null
  let value = 0
  for (const key of plan.objects) {
    const det = r.confidence?.[key] || 0
    if (det || r.keys?.includes(key)) value += 1 + det
    else {
      // Detector missed it: the whole frame must still match the object phrase.
      const sim = cosine(r.embedding, vectors[index.objects[key]]) ?? 0
      if (sim < S.objectSim) return { hits: -1, prompt: 0 }
      value += sim
    }
  }
  for (const [i, a] of plan.attributes.entries()) {
    const label = targets[a.target].label
    const crops = (r.crops || []).filter((c) => c.label === label && c.vec?.length)
    const pool = crops.length ? crops.map((c) => c.vec) : [r.embedding]
    const palette = Object.fromEntries(
      Object.entries(index.attributes[i]).map(([c, j]) => [c, vectors[j]]),
    )
    const hits = pool.map((v) => colorScore(v, palette, a.color)).filter((x) => x.top)
    if (!hits.length) return { hits: -1, prompt: 0 }
    value += Math.max(...hits.map((x) => x.p))
  }
  const views = [r.embedding, ...(r.crops || []).filter((c) => c.vec?.length).map((c) => c.vec)]
  const prompt = Math.max(
    0,
    ...index.prompts.flatMap((j) => views.map((v) => cosine(v, vectors[j]) ?? 0)),
  )
  return { hits: value + prompt, prompt }
}
export function planMatches(rows, result, q, cam, start, end) {
  const { time, places, open } = result.plan
  const scored = rows
    .filter((r) => {
      const t = r.time.slice(0, 5),
        mins = Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
      return (
        (!cam || r.cam === cam) &&
        (!places.length || places.includes(cameras[r.cam - 1])) &&
        t >= start &&
        t <= end &&
        (!time || (time.before ? mins <= time.minute : mins >= time.minute))
      )
    })
    .map((r) => {
      const x = rankPlan(r, result)
      // An index built before embeddings existed falls back to the rule rank.
      return x ? { ...r, ...x } : { ...r, hits: rank(r, parse(q).keys, q), prompt: null }
    })
    .filter((r) => r.hits >= 0)
  // Conditions beyond objects and colours (pose, action, style, scene) live only
  // in the English prompts: keep frames close to the best CLIP match.
  const best = Math.max(0, ...scored.map((r) => r.prompt ?? 0))
  return scored
    .filter(
      (r) =>
        !open || r.prompt === null || (r.prompt >= S.promptSim && r.prompt >= best - S.promptBand),
    )
    .sort((a, b) => b.hits - a.hits || a.time.localeCompare(b.time))
}
export function gallery(action, data) {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('jiang-an-local', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('photo', { keyPath: 'id' })
    req.onerror = () => fail(Error('图库不可用'))
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('photo', action === 'all' ? 'readonly' : 'readwrite'),
        s = tx.objectStore('photo')
      if (action === 'add') data.forEach((r) => s.put(r))
      if (action === 'clear') s.clear()
      const q = s.getAll()
      tx.oncomplete = () => {
        ok(q.result)
        db.close()
      }
      tx.onabort = () => {
        fail(Error('图库写入失败，请检查存储空间'))
        db.close()
      }
    }
  })
}
