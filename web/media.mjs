import { scanDense } from '../submission01/src/counter.mjs'
import { inspectShape } from './shape.mjs'
import { zipSync } from 'fflate'
const cache = new Map()
export async function api(url, value) {
  const res = await fetch(
    '/api/' + url,
    value
      ? {
          method: 'POST',
          headers: { 'X-Jiang-An': '1' },
          body: value instanceof Blob ? value : JSON.stringify(value),
        }
      : {},
  )
  if (res.status === 503) throw Error(localOnlyText)
  const x = await res.json()
  if (!res.ok) throw Error(x.error || '无法连接本地服务')
  return x
}
export const localOnlyText = '需在 Mac 本机运行'
// The hosted demo answers every POST with 503 (inference runs only on a Mac).
// Probe once with an empty body; the local server answers it with 200.
let hosted = null
export function hostedOnly() {
  hosted ||= fetch('/api/analyze', {
    method: 'POST',
    headers: { 'X-Jiang-An': '1' },
    body: '',
  })
    .then((r) => r.status === 503)
    .catch(() => false)
  return hosted
}
export function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = Math.max(1, Math.round(w))
  el.height = Math.max(1, Math.round(h))
  return el
}
export function photo(key) {
  if (typeof key !== 'string') return Promise.resolve(key)
  if (cache.has(key)) return cache.get(key)
  const p = (async () => {
    const parts = key.match(/^(street|props|archive)(\d)$/)
    if (parts) {
      const img = await photo(parts[1]),
        n = parts[1] === 'archive' ? 3 : 2,
        i = +parts[2]
      const w = img.width / n,
        h = img.height / n,
        c = canvas(w - 6, h - 6)
      c.getContext('2d').drawImage(
        img,
        (i % n) * w + 3,
        Math.floor(i / n) * h + 3,
        w - 6,
        h - 6,
        0,
        0,
        c.width,
        c.height,
      )
      return c
    }
    const img = new Image()
    img.src = /^(data:|blob:|\/)/.test(key) ? key : '/art/' + key + '.png'
    await img.decode()
    return img
  })()
  if (key.startsWith('/api/replay/')) {
    // Limit decoded photo retention on a long replay, including repeated scrubbing.
    const previous = [...cache.keys()].filter((k) => k.startsWith('/api/replay/'))
    if (previous.length >= 32) cache.delete(previous[0])
    p.catch(() => {
      if (cache.get(key) === p) cache.delete(key)
    })
  }
  if (!key.startsWith('data:') && !key.startsWith('blob:')) cache.set(key, p)
  return p
}
export function crop(img, [x, y, w, h] = [0, 0, 1, 1], max = 1600) {
  let W = img.width * w,
    H = img.height * h,
    k = Math.min(1, max / Math.max(W, H)),
    c = canvas(W * k, H * k)
  c.getContext('2d').drawImage(img, x * img.width, y * img.height, W, H, 0, 0, c.width, c.height)
  return c
}
export async function loadFile(file) {
  if (file.size > 25e6 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('请选择 25 MB 以内的 PNG、JPG 或 WebP 图片')
  const url = URL.createObjectURL(file)
  try {
    return crop(await photo(url))
  } finally {
    URL.revokeObjectURL(url)
  }
}
export function jpeg(c) {
  return new Promise((res, rej) =>
    c.toBlob((blob) => (blob ? res(blob) : rej(Error('图片编码失败'))), 'image/jpeg', 0.92),
  )
}
export async function infer(img, mode) {
  const start = performance.now()
  const result = await api('analyze?mode=' + mode, await jpeg(img))
  if (mode === 1 && result.proposals) {
    const detect = async (patch) => api('analyze?mode=1&tile=1', await jpeg(patch))
    const dense = await scanDense(img, { ...result.proposals, elapsed: result.elapsed }, detect)
    result.objects = dense.boxes
    result.elapsed = dense.elapsed
    result.denseTiles = dense.denseTiles
    delete result.proposals
  }
  if (mode === 6) result.shapes = inspectShape(img, mode)
  return { ...result, total: Math.round(performance.now() - start) }
}
export function download(name, content, type = 'application/octet-stream') {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(new Blob([content], { type }))
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
export async function exportImages(list) {
  const files = {}
  for (const [i, r] of list.entries()) {
    let img = crop(await photo(r.pic))
    files[String(i + 1) + '-CAM' + r.cam + '-' + r.time.replaceAll(':', '') + '.jpg'] = new Uint8Array(
      await (await jpeg(img)).arrayBuffer(),
    )
  }
  download('江岸智巡-候选图片.zip', zipSync(files, { level: 0 }), 'application/zip')
}
export function normalize(points) {
  return points.map(([x, y]) => [Math.max(0, Math.min(x, 1)), Math.max(0, Math.min(y, 1))])
}
export function heat(ctx, points, w, h) {
  if (!points.length) return
  const a = canvas(220, Math.max(40, Math.round((220 * h) / w))),
    c = a.getContext('2d', { willReadFrequently: true }),
    radius = Math.max(5, Math.min(23, a.height * 0.075 * Math.min(1, Math.sqrt(60 / points.length))))
  for (const [x, y] of points) {
    let px = x * a.width,
      py = y * a.height,
      g = c.createRadialGradient(px, py, 0, px, py, radius)
    g.addColorStop(0, '#00000025')
    g.addColorStop(1, '#00000000')
    c.fillStyle = g
    c.fillRect(px - radius, py - radius, 2 * radius, 2 * radius)
  }
  const pixels = c.getImageData(0, 0, a.width, a.height),
    d = pixels.data
  let max = 1
  for (let i = 3; i < d.length; i += 4) max = Math.max(max, d[i])
  const colors = [
    [22, 71, 255],
    [0, 208, 255],
    [5, 250, 163],
    [255, 241, 36],
    [255, 58, 0],
    [255, 0, 30],
  ]
  for (let i = 0; i < d.length; i += 4) {
    let v = d[i + 3] / max,
      l = v * 4.99,
      j = Math.floor(l)
    for (let k = 0; k < 3; k++) d[i + k] = colors[j][k] + (colors[j + 1][k] - colors[j][k]) * (l - j)
    d[i + 3] = 195 * Math.min(1, v * 2.75)
  }
  c.putImageData(pixels, 0, 0)
  ctx.drawImage(a, 0, 0, w, h)
}
export function render(
  img,
  { points = [], zones = [], boxes = [], draw = [], showHeat = false, thin = false } = {},
) {
  const c = crop(img),
    ctx = c.getContext('2d'),
    w = c.width,
    h = c.height,
    u = Math.max(w, h) / 840
  const line = (p) => p.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * w, y * h))
  function tag(label, x, y, color) {
    ctx.font = 'bold ' + 14 * u + 'px sans-serif'
    let width = ctx.measureText(label).width + 15 * u
    x = Math.max(0, Math.min(w - width, x))
    y = Math.max(0, y - 23 * u)
    ctx.fillStyle = color
    ctx.fillRect(x, y, width, 23 * u)
    ctx.fillStyle = '#03101d'
    ctx.fillText(label, x + 7 * u, y + 16 * u)
  }
  if (showHeat) heat(ctx, points, w, h)
  for (const [poly, color, label] of [...zones, [draw, '#fbfcff']]) {
    if (!poly?.length) continue
    ctx.beginPath()
    line(poly)
    if (poly.length > 2) ctx.closePath()
    ctx.strokeStyle = color
    ctx.lineWidth = 1.6 * u
    ctx.stroke()
    ctx.fillStyle = color + '17'
    ctx.fill()
    for (const [x, y] of poly) {
      ctx.beginPath()
      ctx.arc(x * w, y * h, 3 * u, 0, Math.PI * 2)
      ctx.fillStyle = '#fff'
      ctx.fill()
    }
    if (label) tag(label, poly[0][0] * w, poly[0][1] * h, color)
  }
  if (!showHeat)
    for (const [x, y] of points) {
      ctx.fillStyle = '#47fbee'
      ctx.beginPath()
      ctx.arc(x * w, y * h, 3 * u, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#003855'
      ctx.lineWidth = u
      ctx.stroke()
    }
  for (const {
    rect: [x, y, b, d],
    name,
    color = '#ffad48',
  } of boxes) {
    ctx.strokeStyle = color
    ctx.lineWidth = thin ? Math.max(1, u * 0.76) : u * 2
    ctx.strokeRect(x * w, y * h, b * w, d * h)
    if (name) tag(name, x * w, y * h, color)
  }
  return c
}
