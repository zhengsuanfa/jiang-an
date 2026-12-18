import { denseMerge, smallPeople } from '../web/dense.mjs'
export function overlap({ rect: [x, y, w, h] }, { rect: [a, b, c, d] }) {
  const area =
    Math.max(0, Math.min(x + w, a + c) - Math.max(x, a)) *
    Math.max(0, Math.min(y + h, b + d) - Math.max(y, b))
  return area / (w * h + c * d - area || 1)
}
const category = (b) => (['car', 'truck', 'bus'].includes(b.label) ? 'auto' : b.label)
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
// Sparse frames use conservative rescue. Crowds require multiscale fusion
// before the number of detections from the overview can stop that rescue.
function related(a, b) {
  const [x, y, w, h] = a.rect,
    [l, t, u, v] = b.rect
  const inside =
    Math.max(0, Math.min(x + w, l + u) - Math.max(x, l)) *
    Math.max(0, Math.min(y + h, t + v) - Math.max(y, t))
  return overlap(a, b) > 0.32 || inside > 0.72 * Math.min(w * h, u * v)
}
export function rescue(mode, primary, aux) {
  if (!['1', '2', '5'].includes(mode)) return primary
  if (mode === '1' && (aux.denseTiles || smallPeople(aux.objects, aux.imageAspect || 1).length >= 32)) {
    return [
      ...primary.filter((b) => b.label !== 'person'),
      ...denseMerge(primary, aux.objects, aux.imageAspect || 1),
    ]
  }
  const traffic = mode === '2'
  const candidates = [...aux.objects, ...aux.people].filter(
    (x) =>
      x.score >= (traffic ? 0.58 : 0.42) &&
      (x.label === 'person' ||
        (traffic && ['motorbike', 'motorcycle', 'bicycle', 'truck', 'bus', 'car'].includes(x.label))),
  )
  const out = primary.slice()
  if (!traffic && out.filter((x) => x.label === 'person').length >= 3) return out
  for (const x of candidates.sort((a, b) => b.score - a.score)) {
    if (x.rect[2] * x.rect[3] <= 0) continue
    if (out.some((y) => (y.label === 'person') === (x.label === 'person') && related(x, y))) continue
    out.push({ ...x, source: 'Vision/CoreML' })
  }
  return out
}
