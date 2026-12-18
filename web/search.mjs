import { crop, canvas, photo } from './media.mjs'
export const cameras = ['街口', '咖啡店', '砖墙', '江边']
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
  // Coarse, quantized color blocks below the upper third; no face embeddings.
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
export function similarity(a, b) {
  return a.reduce((s, n, i) => s + Math.min(n, b[i]), 0) / 4
}
// Object-local colour descriptors, never keypoints or face templates.
export function indexImage(img, r, tags = '') {
  const features = r.objects
    .filter((b) => b.score >= 0.35 && b.rect[2] * img.width >= 10 && b.rect[3] * img.height >= 16)
    .slice(0, 48)
    .map((b) => {
      const d = describe(crop(img, b.rect, 96))
      return { ...b, ...d, ratio: (b.rect[2] * img.width) / (b.rect[3] * img.height) }
    })
  const confidence = {}
  for (const o of r.objects)
    if (o.score >= 0.35) confidence[o.label] = Math.max(confidence[o.label] || 0, o.score)
  for (const [k, v] of Object.entries(r.labels))
    if (v >= 0.35) confidence[k] = Math.max(confidence[k] || 0, v)
  const keys = words([...Object.keys(confidence), tags].join(' '))
  return {
    ...describe(img),
    ratio: img.width / img.height,
    features,
    keys,
    concepts: r.concepts,
    confidence,
  }
}
export function appearance(ref, row, type) {
  if (!ref) return 0
  const people = type === '人员外观'
  const types = ['backpack', 'suitcase', 'handbag', 'umbrella', 'box', 'bicycle', 'motorcycle']
  const candidates = (row.features || []).filter((f) =>
    people ? f.label === 'person' : types.includes(f.label),
  )
  const reference = ref.features
    ?.filter((f) => (people ? f.label === 'person' : types.includes(f.label)))
    .sort((a, b) => b.score * b.rect[2] * b.rect[3] - a.score * a.rect[2] * a.rect[3])[0]
  const query = reference || ref
  if (people) return Math.max(0, ...candidates.map((f) => similarity(query.h, f.h)))
  const semantic = types
    .filter((k) => (ref.concepts?.[k] || 0) >= 0.225)
    .sort((a, b) => ref.concepts[b] - ref.concepts[a])[0]
  const label = reference?.label || semantic
  const bag = (k) => ['backpack', 'suitcase', 'handbag'].includes(k)
  const scores = candidates.map((f) => {
    const aspect = Math.exp(-Math.abs(Math.log((query.ratio || 1) / (f.ratio || 1))))
    const color = similarity(query.h, f.h)
    if (!label) return 0.86 * color + 0.14 * aspect
    const strength = f.label === label ? 1 : bag(label) && bag(f.label) ? 0.36 : 0
    return 0.54 * color + 0.12 * aspect + 0.34 * strength
  })
  if (label && row.concepts?.[label] > 0.23)
    scores.push(0.5 * similarity(query.h, row.h) + Math.min(0.42, row.concepts[label] * 1.4))
  if (!label && !scores.length) return similarity(query.h, row.h)
  return Math.max(0, ...scores)
}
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
