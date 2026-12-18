const cache=new Map()
// Anonymous person boxes only. All merging happens in full-image coordinates.
function clip(b) {
  const [x, y, w, h] = b.rect
  const l = Math.max(0, x),
    t = Math.max(0, y),
    r = Math.min(1, x + w),
    d = Math.min(1, y + h)
  if (!(l < r && t < d)) return null
  return { ...b, rect: [l, t, r - l, d - t] }
}
export function sameBox(a, b) {
  const [x, y, w, h] = a.rect,
    [l, t, u, v] = b.rect
  const intersect =
    Math.max(0, Math.min(x + w, l + u) - Math.max(x, l)) *
    Math.max(0, Math.min(y + h, t + v) - Math.max(y, t))
  const minArea = Math.min(w * h, u * v),
    maxArea = Math.max(w * h, u * v)
  if (intersect / (w * h + u * v - intersect) > 0.38) return true
  // A contained torso and a full-body box can be the same detection even
  // with low IoU. Do not erase a much smaller, unrelated person behind it.
  if (intersect > 0.74 * minArea && minArea > 0.18 * maxArea) return true
  const dx = Math.abs(x + w / 2 - l - u / 2),
    dy = Math.abs(y - t)
  return (
    dx < 0.33 * Math.min(w, u) && dy < 0.18 * Math.min(h, v) && Math.min(w, u) > 0.53 * Math.max(w, u)
  )
}
export function distinct(list) {
  const out = []
  for (const item of list.slice().sort((a, b) => b.score - a.score)) {
    if (!out.some((c) => sameBox(c, item))) out.push(item)
  }
  return out
}
export function smallPeople(list, aspect) {
  return distinct(
    list.filter(
      ({ label, rect: [x, y, w, h] }) =>
        label === 'person' && w > 0 && w < 0.11 && h > 0 && h < 0.26 && w * aspect < h * 1.15,
    ),
  )
}
export function denseMerge(primary, additions, aspect, minScore = 0.45) {
  const extra = additions.filter((b) => b.label === 'person' && b.score >= minScore)
  const candidates = [...primary.filter((b) => b.label === 'person'), ...extra].map(clip).filter(Boolean)
  // Reject oversized proposals covering a group, particularly whole-tile boxes.
  return distinct(
    candidates.filter(({ rect: [x, y, w, h] }) => {
      if (w * aspect > h * 1.25 || w * h > 0.085) return false
      if (w * h < 0.015) return true
      const contained = extra.filter(
        ({ rect: [l, t, a, b] }) =>
          a * b < 0.3 * w * h &&
          l + a * 0.5 > x &&
          l + a * 0.5 < x + w &&
          t + 0.5 * b > y &&
          t + 0.5 * b < y + h,
      )
      return contained.length < 4
    }),
  )
}

export function overlap({ rect: [x, y, w, h] }, { rect: [a, b, c, d] }) {
  const area =
    Math.max(0, Math.min(x + w, a + c) - Math.max(x, a)) *
    Math.max(0, Math.min(y + h, b + d) - Math.max(y, b))
  return area / (w * h + c * d - area || 1)
}
const category = (b) => b.label
function suppress(boxes) {
  const out = []
  for (const b of [...boxes].sort((x, y) => y.score - x.score)) {
    if (!out.some((o) => category(o) === category(b) && overlap(b, o) > 0.55)) out.push(b)
  }
  return out
}
export function fuse({ objects, other = [] }, threshold = 0.35) {
  const ordered = suppress(objects),
    rest = suppress(other)
  if (!other.length) return ordered.filter((x) => x.score >= threshold)
  const out = []
  for (const b of ordered) {
    let best = 0.45,
      i = -1
    rest.forEach((o, j) => {
      const io = overlap(o, b)
      if (category(o) === category(b) && io > best) {
        i = j
        best = io
      }
    })
    if (i === -1) {
      out.push({ ...b, score: b.score * 0.75 })
      continue
    }
    const [o] = rest.splice(i, 1),
      sum = b.score + o.score
    out.push({
      ...b,
      label: b.score >= o.score ? b.label : o.label,
      score: sum / 2,
      rect: b.rect.map((x, j) => (x * b.score + o.rect[j] * o.score) / sum),
    })
  }
  return suppress([...out, ...rest.map((b) => ({ ...b, score: b.score * 0.75 }))]).filter(
    (x) => x.score >= threshold,
  )
}

export function inside([x, y], p) {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i],
      [c, d] = p[j]
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit
  }
  return hit
}
export function validPoly(poly) {
  if (poly.length < 3) return false
  const det = ([x, y], [a, b], [c, d]) => (a - x) * (d - y) - (b - y) * (c - x)
  return (
    Math.abs(poly.reduce((s, p, i) => s + det([0, 0], p, poly[(i + 1) % poly.length]), 0)) > 0.002 &&
    !poly.some((a, i) =>
      poly.some((c, j) => {
        const b = poly[(i + 1) % poly.length],
          d = poly[(j + 1) % poly.length]
        return det(a, b, c) * det(a, b, d) < 0 && det(c, d, a) * det(c, d, b) < 0
      }),
    )
  )
}

export const foot = ({ rect: [x, y, w, h] }) => [x + w * 0.5, Math.min(1 - 1e-7, y + h)]
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

export const level = (d, limits) => limits.filter((t) => d >= t).length

export function forecast(values, seconds) {
  // Median pairwise slope avoids extrapolating a single detector dropout.
  if (values.length < 3 || seconds <= 0 || (values.length - 1) * seconds < 30) return []
  const vs = values.slice(-Math.max(3, Math.floor(300 / seconds) + 1)),
    slopes = []
  for (let i = 0; i < vs.length; i++)
    for (let j = i + 1; j < vs.length; j++) slopes.push((vs[j] - vs[i]) / ((j - i) * seconds))
  slopes.sort((a, b) => a - b)
  const rate = slopes[Math.floor(slopes.length / 2)],
    last = vs.at(-1)
  return Array.from({ length: 5 }, (_, i) => Math.max(0, Math.round(last + 120 * (i + 1) * rate)))
}
// Greedy nearest-neighbour association within two adjacent frames, without persistent person IDs.
// A drawn gate counts crossings only through the finite line segment.
function side([a, b], p) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
}
export function crossing(seq, zone, seconds, gate = [], observe = null) {
  let enter = 0,
    exit = 0,
    speed = 0
  for (let i = 1; i < seq.length; i++) {
    const pairs = []
    for (const [l, a] of seq[i - 1].entries())
      for (const [r, b] of seq[i].entries()) if (dist(a, b) < 0.24) pairs.push([dist(a, b), l, r, a, b])
    const from = new Set(),
      to = new Set()
    for (const [d, l, r, a, b] of pairs.sort((a, b) => a[0] - b[0])) {
      if (from.has(l) || to.has(r)) continue
      from.add(l)
      to.add(r)
      observe?.(a, b, d)
      if (gate.length === 2) {
        const before = side(gate, a),
          after = side(gate, b)
        if (before >= 0 !== after >= 0 && side([a, b], gate[0]) * side([a, b], gate[1]) <= 0)
          after >= 0 ? enter++ : exit++
      } else if (inside(a, zone) !== inside(b, zone)) inside(b, zone) ? enter++ : exit++
      if (inside(b, zone)) speed = Math.max(speed, d / seconds)
    }
  }
  return { enter, exit, speed }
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

export function download(name, content, type = 'application/octet-stream') {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(new Blob([content], { type }))
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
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
