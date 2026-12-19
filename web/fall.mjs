// #03: anonymous, per-frame posture cues. No names, face landmarks or appearance IDs.
// Similarities are uncalibrated; don't present them as probabilities.
const area = ([, , w, h]) => w * h
function common([x, y, w, h], [a, b, c, d]) {
  return (
    Math.max(0, Math.min(x + w, a + c) - Math.max(x, a)) *
    Math.max(0, Math.min(y + h, b + d) - Math.max(y, b))
  )
}
function iou(a, b) {
  const u = common(a, b)
  return u / (area(a) + area(b) - u || 1)
}
const smallerOverlap = (a, b) => common(a, b) / (Math.min(area(a), area(b)) || 1)
function centerDistance(a, b) {
  return Math.hypot(a[0] + a[2] / 2 - b[0] - b[2] / 2, a[1] + a[3] / 2 - b[1] - b[3] / 2)
}
const labels = {
  down: '水平倒地',
  sit: '坐下',
  squat: '蹲下',
  bend: '系鞋带',
  photoPose: '蹲姿拍照',
  walk: '站立或行走',
  unknown: '动作待核',
}
const terms = {
  down: ['down', 'prone'],
  sit: ['sit', 'seated'],
  squat: ['squat', 'crouch'],
  bend: ['bend', 'tie'],
  photoPose: ['photoPose', 'camera'],
  walk: ['walk', 'upright'],
}

function semantics(global, region, multi) {
  const scores = {}
  for (const [name, keys] of Object.entries(terms)) {
    const score = (c) => Math.max(...keys.map((k) => c?.[k] ?? 0))
    // Never transfer the same scene-level action to everyone in a crowd.
    scores[name] = region
      ? (multi ? 0.9 : 0.65) * score(region) + (multi ? 0.1 : 0.35) * score(global)
      : multi
        ? 0
        : score(global)
  }
  return scores
}
function personEvidence(person, pose, frame, multi) {
  const { rect } = person
  const [x, y, w, h] = rect
  const ratio = (w * (frame.aspect || frame.imageAspect || 1)) / h
  const g = pose?.geometry || {}
  const near = frame.regions?.find((r) => iou(r.rect, rect) > 0.72)
  const s = semantics(frame.concepts, near?.concepts, multi)
  const objects = frame.objects || []
  const overlaps = (names, part) =>
    objects.some((o) => names.includes(o.label) && o.score >= 0.4 && smallerOverlap(part, o.rect) > 0.3)
  const seat = overlaps(['bench', 'chair', 'couch'], [x, y + h * 0.48, w, h * 0.36])
  const device = overlaps(['cell phone'], [x, y, w, h * 0.53])
  const supine = g.tilt < 32 && (g.footDrop === undefined || Math.abs(g.footDrop) < 0.9)
  const vertical = g.tilt > 57 && g.footDrop > 0.65
  // Looking straight at the camera, projected knee angles can be nearly
  // straight in a squat. Cross-check hip height against knees and ankles.
  const tucked = g.footDrop > 0 && g.footDrop < 0.85 && g.kneeDrop < 0.16 && g.tilt > 40
  const folded = tucked || (g.knee < 85 && (g.kneeDrop < 0.2 || g.footDrop < 0.85))
  const reaches = g.handFoot < 0.7 && g.handHigh < -0.6
  const bentOver = g.tilt < 50 && g.footDrop > 0.8 && (g.hip < 110 || reaches)
  const camera = g.handHigh > -0.32 && (folded || g.knee < 112 || device)
  const stretched = g.hip > 127 && (g.knee === undefined || g.knee > 113)
  const wide = ratio > 2.05
  const lyingPose = pose?.label === 'horizontal' || (supine && stretched)
  const normalMax = Math.max(s.bend, s.sit, s.walk, s.photoPose, s.squat)
  const gap = s.down - normalMax
  const resting =
    overlaps(['couch', 'bed'], rect) &&
    ((near?.concepts || frame.concepts)?.reclining ?? 0) > s.down + 0.008
  // Don't allow a high semantic score alone to make a fall. Include diagonal
  // views when the skeleton supports them; use a stricter shape without it.
  // A limb cut by the image boundary or uncertain person box must not
  // qualify on aspect ratio alone. Missing similarities are not a tie.
  const clipped = x < 0.012 || y < 0.012 || x + w > 0.988 || y + h > 0.988
  const shapeReliable =
    s.down > 0.18 &&
    (person.score ?? 1) >= (clipped ? 0.7 : 0.5) &&
    (!clipped || (near && s.down >= normalMax - 0.012))
  const supported =
    !vertical &&
    !bentOver &&
    !resting &&
    ((lyingPose &&
      (wide || ratio > 1.12 || (!near && !frame.boxes?.length)) &&
      (gap > -0.04 || stretched)) ||
      (shapeReliable &&
        wide &&
        !folded &&
        (gap > -0.018 || (ratio >= 2.8 && gap > -0.038) || (supine && stretched))) ||
      (ratio > 1.25 && (supine || (g.tilt < 45 && stretched)) && gap > -0.013))
  let key = 'unknown',
    reason = '动作证据不足，不强制分类'
  if (supported) {
    key = 'down'
    reason = lyingPose ? '躯干横向，结合肢体与人体框核对' : '宽幅人体框与局部姿态线索'
  } else if (!resting && !wide) {
    const cues = {
      walk: vertical && g.knee > 137 && g.hip > 128 && !seat ? 0.043 : 0,
      sit:
        seat && !folded && !bentOver
          ? 0.034
          : g.tilt > 54 && g.kneeDrop < 0.38 && g.footDrop > 0.85
            ? 0.015
            : 0,
      squat: folded && !camera && !bentOver ? 0.027 : 0,
      bend: (reaches && !folded && g.tilt < 58) || bentOver ? 0.046 : 0,
      photoPose: camera && s.photoPose >= normalMax - 0.025 ? 0.029 : 0,
    }
    const ranking = Object.keys(cues).sort((a, b) => s[b] + cues[b] - (s[a] + cues[a]))
    const [a, b] = ranking
    const best = s[a] + cues[a]
    if (best > 0.18 && best - Math.max(s[b] + cues[b], s.down) > 0.005 && !(a === 'bend' && camera)) {
      key = a
      reason =
        cues[a] > 0
          ? {
              walk: '躯干直立，腿部伸展',
              sit: seat ? '髋部附近有座椅' : '坐姿角度与腿部支撑',
              squat: '膝关节屈曲，髋部靠近膝部',
              bend: '躯干前倾或手腕靠近脚踝',
              photoPose: '手腕抬高，结合拍照语义',
            }[a]
          : '图文相似度参考，缺少明确骨骼证据'
    }
  }
  return { rect, key, name: labels[key], geometry: g, reason, local: !!near, ratio }
}
export function postures(frame) {
  const people = (frame.boxes || [])
    .filter((b) => area(b.rect) > 0.0005)
    .sort((a, b) => area(b.rect) - area(a.rect))
    .slice(0, 40)
  const poses = frame.poses || []
  const pairs = []
  for (const [i, b] of people.entries())
    for (const [j, p] of poses.entries()) {
      const overlap = smallerOverlap(b.rect, p.rect)
      if (overlap > 0.45)
        pairs.push({ i, j, fit: overlap + iou(b.rect, p.rect) - centerDistance(b.rect, p.rect) })
    }
  const assigned = new Map(),
    used = new Set()
  for (const { i, j } of pairs.sort((a, b) => b.fit - a.fit)) {
    if (assigned.has(i) || used.has(j)) continue
    assigned.set(i, poses[j])
    used.add(j)
  }
  // Vision sometimes sees a prone torso when the object detector does not.
  for (const [j, p] of poses.entries())
    if (
      !used.has(j) &&
      area(p.rect) > 0.001 &&
      !people.some((b) => smallerOverlap(b.rect, p.rect) > 0.55)
    ) {
      assigned.set(people.length, p)
      people.push(p)
    }
  const prominent = people.filter((p) => area(p.rect) > 0.12 * area(people[0].rect)).length
  return people.map((p, i) => personEvidence(p, assigned.get(i), frame, prominent > 1))
}

// One-to-one spatial association only, never link by identity. Reject gaps,
// position jumps, repeated times and return-to-ground after a recovery.
export function fallEvidence(frames, seconds) {
  let active = [],
    time = null,
    people = []
  for (const frame of frames) {
    people = postures(frame)
    const now = frame.at
    const down = people.filter((p) => p.key === 'down')
    const candidates = []
    if (Number.isFinite(time) && Number.isFinite(now) && now > time && now - time <= 5) {
      for (const [i, p] of down.entries())
        for (const [j, last] of active.entries()) {
          const a = p.rect,
            b = last.body.rect
          const fit = iou(a, b)
          const reach = Math.min(0.17, 0.46 * Math.max(a[2], a[3]))
          if (
            fit > 0.21 &&
            centerDistance(a, b) < reach &&
            centerDistance(a, last.origin) < reach &&
            Math.min(area(a), area(b)) / Math.max(area(a), area(b)) > 0.35
          )
            candidates.push({ i, j, fit })
        }
    }
    const used = new Set(),
      prev = new Map()
    for (const { i, j } of candidates.sort((a, b) => b.fit - a.fit)) {
      if (prev.has(i) || used.has(j)) continue
      used.add(j)
      prev.set(i, active[j])
    }
    active = down.map((body, i) => ({
      body,
      origin: prev.get(i)?.origin ?? body.rect,
      start: prev.get(i)?.start ?? now,
    }))
    time = now
  }
  active.sort((a, b) => a.start - b.start)
  const current = active[0]
  const duration = current ? time - current.start : 0
  const flag = duration > seconds
  const focus = current?.body || people[0]
  const boxes = people.slice(0, 8).map((b) => ({
    rect: b.rect,
    name: b.name,
    color:
      b.key === 'down'
        ? flag && b === focus
          ? '#ff9848'
          : '#ffd580'
        : b.key === 'unknown'
          ? '#a2b5c8'
          : '#46e8db',
  }))
  if (focus && !people.slice(0, 8).includes(focus)) boxes.unshift({ rect: focus.rect, name: focus.name })
  return { duration, flag, focus, boxes, people: people.length }
}
