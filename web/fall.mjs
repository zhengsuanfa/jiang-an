import { fall as F } from './tuning.mjs'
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
    objects.some(
      (o) => names.includes(o.label) && o.score >= F.objectScore && smallerOverlap(part, o.rect) > F.seatOverlap,
    )
  const seat = overlaps(['bench', 'chair', 'couch'], [x, y + h * 0.48, w, h * 0.36])
  const device = overlaps(['cell phone'], [x, y, w, h * 0.53])
  const supine =
    g.tilt < F.supineTilt && (g.footDrop === undefined || Math.abs(g.footDrop) < F.supineFootDrop)
  const vertical = g.tilt > F.verticalTilt && g.footDrop > F.verticalFootDrop
  // Looking straight at the camera, projected knee angles can be nearly
  // straight in a squat. Cross-check hip height against knees and ankles.
  const tucked =
    g.footDrop > 0 &&
    g.footDrop < F.tuckedFootDrop &&
    g.kneeDrop < F.tuckedKneeDrop &&
    g.tilt > F.tuckedTilt
  const folded =
    tucked ||
    (g.knee < F.foldedKnee && (g.kneeDrop < F.foldedKneeDrop || g.footDrop < F.foldedFootDrop))
  const reaches = g.handFoot < F.reachHandFoot && g.handHigh < F.reachHandHigh
  const bentOver =
    g.tilt < F.bentTilt && g.footDrop > F.bentFootDrop && (g.hip < F.bentHip || reaches)
  const camera = g.handHigh > F.cameraHandHigh && (folded || g.knee < F.cameraKnee || device)
  const stretched = g.hip > F.stretchedHip && (g.knee === undefined || g.knee > F.stretchedKnee)
  const wide = ratio > F.wideRatio
  const lyingPose = pose?.label === 'horizontal' || (supine && stretched)
  const normalMax = Math.max(s.bend, s.sit, s.walk, s.photoPose, s.squat)
  const gap = s.down - normalMax
  const resting =
    overlaps(['couch', 'bed'], rect) &&
    ((near?.concepts || frame.concepts)?.reclining ?? 0) > s.down + F.restingMargin
  // Don't allow a high semantic score alone to make a fall. Include diagonal
  // views when the skeleton supports them; use a stricter shape without it.
  // A limb cut by the image boundary or uncertain person box must not
  // qualify on aspect ratio alone. Missing similarities are not a tie.
  const clipped = x < F.edge || y < F.edge || x + w > 1 - F.edge || y + h > 1 - F.edge
  const shapeReliable =
    s.down > F.downMin &&
    (person.score ?? 1) >= (clipped ? F.scoreClipped : F.scoreNormal) &&
    (!clipped || (near && s.down >= normalMax + F.clippedGap))
  const supported =
    !vertical &&
    !bentOver &&
    !resting &&
    ((lyingPose &&
      (wide || ratio > F.lyingRatio || (!near && !frame.boxes?.length)) &&
      (gap > F.lyingGap || stretched)) ||
      (shapeReliable &&
        wide &&
        !folded &&
        (gap > F.wideGap ||
          (ratio >= F.veryWideRatio && gap > F.veryWideGap) ||
          (supine && stretched))) ||
      (ratio > F.diagonalRatio &&
        (supine || (g.tilt < F.diagonalTilt && stretched)) &&
        gap > F.diagonalGap))
  let key = 'unknown',
    reason = '动作证据不足，不强制分类'
  if (supported) {
    key = 'down'
    reason = lyingPose ? '躯干横向，结合肢体与人体框核对' : '宽幅人体框与局部姿态线索'
  } else if (!resting && !wide) {
    const cues = {
      walk: vertical && g.knee > F.walkKnee && g.hip > F.walkHip && !seat ? F.walkCue : 0,
      sit:
        seat && !folded && !bentOver
          ? F.sitCue
          : g.tilt > F.sitTilt && g.kneeDrop < F.sitKneeDrop && g.footDrop > F.sitFootDrop
            ? F.sitWeakCue
            : 0,
      squat: folded && !camera && !bentOver ? F.squatCue : 0,
      bend: (reaches && !folded && g.tilt < F.bendTilt) || bentOver ? F.bendCue : 0,
      photoPose: camera && s.photoPose >= normalMax + F.photoGap ? F.photoCue : 0,
    }
    const ranking = Object.keys(cues).sort((a, b) => s[b] + cues[b] - (s[a] + cues[a]))
    const [a, b] = ranking
    const best = s[a] + cues[a]
    if (
      best > F.labelMin &&
      best - Math.max(s[b] + cues[b], s.down) > F.labelMargin &&
      !(a === 'bend' && camera)
    ) {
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
