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
