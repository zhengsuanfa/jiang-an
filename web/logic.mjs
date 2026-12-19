import { fallEvidence, postures } from './fall.mjs'
import { conflict as CF, knife as K, cover as CV } from './tuning.mjs'
export const area = [
  [0.27, 0.51],
  [0.69, 0.56],
  [0.95, 0.97],
  [0.06, 0.97],
]
export const street = [
  [0.24, 0.3],
  [0.7, 0.3],
  [0.96, 0.98],
  [0.04, 0.98],
]
export const restricted = [
  [0.4, 0.45],
  [0.63, 0.45],
  [0.8, 0.9],
  [0.27, 0.9],
]
export const gathering = [
  [0.28, 0.37],
  [0.66, 0.32],
  [0.8, 0.61],
  [0.65, 0.9],
  [0.35, 0.89],
  [0.23, 0.65],
]
export const queue = [
  [0.74, 0.14],
  [0.98, 0.15],
  [0.99, 0.52],
  [0.73, 0.31],
]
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
export function mergePeople(r) {
  if (r.model) return r.objects.filter((x) => x.label === 'person')
  let boxes = []
  for (const b of [...r.people, ...r.objects.filter((o) => o.label === 'person')].sort(
    (a, b) => b.score - a.score,
  )) {
    const [x, y, w, h] = b.rect
    if (w * h > 0.28 && r.objects.length > 12) continue
    if (w <= 0 || h <= 0 || b.score < 0.32) continue
    if (
      !boxes.some(({ rect: [l, t, u, v] }) => {
        const z =
          Math.max(0, Math.min(x + w, l + u) - Math.max(x, l)) *
          Math.max(0, Math.min(y + h, t + v) - Math.max(y, t))
        return z / (w * h + u * v - z) > 0.38 || z / Math.min(w * h, u * v) > 0.8
      })
    )
      boxes.push(b)
  }
  return boxes
}
export const center = ({ rect: [x, y, w, h] }) => [x + w * 0.5, y + h * 0.55]
export const foot = ({ rect: [x, y, w, h] }) => [x + w * 0.5, Math.min(1 - 1e-7, y + h)]
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const kind = (b) =>
  b.label === 'bicycle'
    ? '非机动车'
    : ['bus', 'truck', 'car', 'motorbike', 'motorcycle'].includes(b.label)
      ? '机动车'
      : ''
export const vehicles = (r) => r.objects.filter(kind)
export const level = (d, limits) => limits.filter((t) => d >= t).length
export const inWindow = (now, a, b) => (a <= b ? now >= a && now < b : now >= a || now < b)
export function timeOf(t) {
  const [hours, minutes, seconds = 0] = t.split(':').map(Number)
  return hours * 3600 + minutes * 60 + seconds
}
export function duration(frames, test) {
  const end = frames.at(-1)
  if (!end || frames.length < 2) return 0
  let a = frames.length - 1
  if (!test(end)) return 0
  while (a > 0 && test(frames[a - 1])) a--
  return end.at - frames[a].at
}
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
export const normalConfig = {
  1: { area, gate: [], meters: 60, limits: [1.5, 2.5, 3.5] },
  2: { street, restricted, fast: 15 },
  3: { seconds: 10 },
  4: {},
  5: {
    gathering,
    queue,
    show: [],
    exempt: true,
    performance: false,
    activity: false,
    start: '18:00',
    end: '20:00',
    minPeople: 10,
    increase: 20,
    stay: 10,
  },
  6: { confidence: 50 },
  8: { enabled: false, start: '18:00', end: '20:00', stay: 120 },
}
function margin(r, positive, negative) {
  const c = r.concepts || {}
  return (c[positive] || 0) - Math.max(0, ...negative.map((k) => c[k] || 0))
}
export function isLying(r) {
  return postures(r).some((p) => p.key === 'down')
}
// Spatial continuity around the current anchor, not an accumulated count or a persistent identity.
function sustained(frames, get, limit) {
  const last = frames.at(-1)
  let seconds = 0
  for (const current of get(last)) {
    let prev = last
    for (let i = frames.length - 2; i >= 0; i--) {
      const f = frames[i]
      if (
        prev.at <= f.at ||
        prev.at - f.at > limit ||
        !get(f).some(
          (b) =>
            dist(center(b), center(current)) < Math.min(0.12, 0.5 * Math.max(...current.rect.slice(2))),
        )
      )
        break
      seconds = Math.max(seconds, last.at - f.at)
      prev = f
    }
  }
  return seconds
}
export function conflict(f) {
  const contact = f.reachPairs > 0 || closePair(f.boxes)
  return (
    contact &&
    margin(f, 'fight', ['hug', 'dance', 'perform', 'play', 'walk', 'sports']) >
      (f.reachPairs > 0 ? CF.marginReach : CF.marginClose)
  )
}
export function closePair(boxes) {
  return boxes.some(({ rect: [x, y, w, h] }, i) =>
    boxes
      .slice(i + 1)
      .some(
        ({ rect: [a, b, c, d] }) =>
          Math.abs(x + w / 2 - a - c / 2) < (w + c) * 0.75 &&
          Math.abs(y + h - b - d) < 0.25 * Math.max(h, d),
      ),
  )
}
function iou(a, b) {
  const [x, y, w, h] = a,
    [l, t, u, v] = b
  const inter =
    Math.max(0, Math.min(x + w, l + u) - Math.max(x, l)) *
    Math.max(0, Math.min(y + h, t + v) - Math.max(y, t))
  return inter / (w * h + u * v - inter || 1)
}
const parcelNegatives = ['walk', 'suitcase', 'backpack', 'fullMask', 'medical']
// #08 bulky parcel: no colour rule. A person box with the proportion of someone
// carrying a bulky item, plus CLIP parcel semantics on the whole frame and on
// that person's own crop (regions from the native worker).
export function parcelCues(r) {
  if (!(margin(r, 'parcel', parcelNegatives) > CV.parcelMargin)) return []
  const aspect = r.aspect || r.imageAspect || 1
  return (r.boxes || []).filter(({ rect }) => {
    const [, , w, h] = rect
    if (h < CV.parcelHeight || (w * aspect) / h < CV.parcelWidthRatio) return false
    const near = r.regions?.find((g) => iou(g.rect, rect) > CV.parcelRegionIoU)
    return !!near && margin(near, 'parcel', parcelNegatives) > CV.parcelRegionMargin
  })
}
function containment(a, b) {
  const [x, y, w, h] = a.rect,
    [l, t, u, v] = b.rect
  const inter =
    Math.max(0, Math.min(x + w, l + u) - Math.max(x, l)) *
    Math.max(0, Math.min(y + h, t + v) - Math.max(y, t))
  return inter / Math.min(w * h, u * v)
}
export function contrast(r, keys) {
  const values = keys
    .filter((k) => r.concepts?.[k] !== undefined)
    .sort((a, b) => r.concepts[b] - r.concepts[a])
  const names = {
    down: '水平倒地',
    sit: '坐下',
    bend: '系鞋带',
    squat: '蹲下',
    photoPose: '蹲姿拍照',
    walk: '站立或行走',
    fight: '激烈肢体动作',
    hug: '拥抱',
    dance: '跳舞',
    play: '玩闹',
    perform: '舞台表演',
    sports: '体育活动',
    knife: '刀类',
    food: '长面包',
    fan: '折扇',
    stick: '自拍杆',
    umbrella: '雨伞',
  }
  return names[values[0]] || '—'
}
export function reportFrame(m, frames, cfg, idx) {
  if (frames[idx]?.independent && frames.length > 1) return reportFrame(m, [frames[idx]], cfg, 0)
  const r = frames[idx],
    span = frames.slice(0, idx + 1),
    seconds = span.length > 1 ? span[1].at - span[0].at : 0
  let obs = { points: [], zones: [], boxes: [] },
    title = '',
    stats = [],
    hint = '',
    values = [],
    pred = [],
    flag = false,
    detail = '',
    block = false
  const cyan = '#45f6eb',
    orange = '#ffae46'
  if (m === 1 || m === 5) {
    const reg = m === 1 ? cfg.area : cfg.gathering
    const valid = (p) =>
      inside(p, reg) &&
      (m === 1 || !((cfg.exempt && inside(p, cfg.queue)) || (cfg.performance && inside(p, cfg.show))))
    const at = (f) => f.points.filter(valid)
    values = span.map((f) => at(f).length)
    const n = values.at(-1)
    obs.points = at(r)
    obs.zones = [[reg, cyan]]
    if (m === 1) {
      let d = n / cfg.meters,
        l = level(d, cfg.limits)
      title = ['蓝色', '黄色', '橙色', '红色'][l] + '预警'
      flag = l >= 2
      const moves = crossing(
        span.map((f) => f.points),
        reg,
        seconds,
        cfg.gate,
      )
      if (cfg.gate?.length === 2) obs.zones.push([cfg.gate, orange, '出入口 A → B'])
      stats = [
        ['区域人数', n + ' 人'],
        ['全图检出', r.points.length + ' 人'],
        ['当前密度', d.toFixed(2) + ' 人/㎡'],
        [
          cfg.gate?.length === 2 ? '过线进入 / 离开' : '进入 / 离开',
          span.length > 1 ? moves.enter + ' / ' + moves.exit : '—',
        ],
      ]
      pred = forecast(values, seconds)
      hint =
        cfg.gate?.length === 2
          ? '按线段 A→B 右侧为进入，反向为离开。' +
            (pred.length ? '虚线为十分钟外推。' : '需至少 3 张且跨度 ≥30 秒才预测。')
          : pred.length
            ? '按相邻图片估算进出；虚线为近期中位斜率外推，不是实测。'
            : '进出需同点位连续图片；预测需至少 3 张且跨度 ≥30 秒。密度需标定面积。'
      if (r.denseTiles)
        hint = '密集分块补检 · 跨块去重。' + '仅计框底中心在区域内的目标；远景和遮挡可能漏检。' + hint
    } else {
      if (cfg.exempt) obs.zones.push([cfg.queue, '#53ed9b', '排队区'])
      if (cfg.performance) obs.zones.push([cfg.show, '#61c4ff', '表演区'])
      const muted = (f) => cfg.activity && inWindow(f.time.slice(0, 5), cfg.start, cfg.end)
      block = muted(r)
      const history = span.slice(span.findLastIndex(muted) + 1)
      const recent = history.filter((f) => r.at - f.at <= 120)
      const maxRise = n - Math.min(n, ...recent.map((f) => at(f).length))
      const minimum = cfg.minPeople || 10
      const stay = seconds <= 60 ? duration(history, (f) => at(f).length >= minimum) : 0
      const surge = maxRise >= cfg.increase,
        hold = stay >= cfg.stay * 60
      flag = !block && (surge || hold)
      title = block
        ? '白名单时段 · 不提示'
        : [surge ? '人数突增' : '', hold ? '持续围聚' : ''].filter(Boolean).join(' · ') ||
          '未触发聚集规则'
      stats = [
        ['区域人数', n + ' 人'],
        ['近两分钟净增', '+' + maxRise],
        ['持续 ≥ ' + minimum + ' 人', stay + ' 秒'],
      ]
      hint =
        '已排除启用的白名单区域。' +
        (span.length < 2
          ? '单图无法判断突增或滞留。'
          : '固定机位时序估算。持续围聚要求采集间隔 ≤60 秒。')
    }
  } else if (m === 2) {
    const cars = vehicles(r),
      two = cars.filter((b) => kind(b) === '非机动车')
    const hit = cars.filter((b) => inside(foot(b), cfg.restricted))
    const moves = ['非机动车', '机动车'].map((type) =>
      crossing(
        span.map((f) =>
          vehicles(f)
            .filter((b) => kind(b) === type)
            .map(foot),
        ),
        cfg.restricted,
        seconds,
      ),
    )
    const enter = moves[0].enter + moves[1].enter,
      exit = moves[0].exit + moves[1].exit
    const last = span.slice(-2)
    const justEntered =
      last.length === 2 &&
      ['机动车', '非机动车'].some(
        (type) =>
          crossing(
            last.map((f) =>
              vehicles(f)
                .filter((b) => kind(b) === type)
                .map(foot),
            ),
            cfg.restricted,
            seconds,
          ).enter > 0,
      )
    // Use the swept path instead of just one endpoint. Exclude the
    // nearest rider's foot and require multiple nearby pedestrian detections.
    let nearby = 0,
      peak = 0
    if (seconds > 0 && seconds <= 3)
      crossing(
        last.map((f) =>
          vehicles(f)
            .filter((b) => kind(b) === '非机动车')
            .map(foot),
        ),
        cfg.street,
        seconds,
        [],
        (a, b, d) => {
          if (!inside(b, cfg.street) || d === 0) return
          const radius = 0.26
          const pts = r.points.filter((p) => inside(p, cfg.street))
          const rider = pts.filter((p) => dist(p, b) < 0.18).sort((p, q) => dist(p, b) - dist(q, b))[0]
          const count = pts.filter((p) => {
            if (p === rider) return false
            const t = Math.min(
              1,
              Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (d * d)),
            )
            return dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]) < radius
          }).length
          if (count >= 2 && d / seconds > peak) {
            peak = d / seconds
            nearby = count
          }
        },
      )
    const fast = peak * 100 >= cfg.fast
    flag = justEntered || fast || !!hit.length
    title =
      [
        justEntered ? '疑似驶入禁行区' : hit.length ? '区内有车 · 非驶入判定' : '',
        fast ? '疑似快速穿行' : '',
      ]
        .filter(Boolean)
        .join(' · ') || '未发现区域命中'
    stats = [
      ['机动车', cars.length - two.length],
      ['非机动车', two.length],
      ['行人', r.points.length],
      ['累计车流（过界）', span.length > 1 ? enter + exit + ' 车次' : '—'],
      [
        '快速穿行',
        seconds > 0 && seconds <= 3 ? (fast ? '待核 · ' : '') + (peak * 100).toFixed(1) + '% / 秒' : '—',
      ],
      ['累计驶入 / 驶出', span.length > 1 ? enter + ' / ' + exit : '—'],
    ]
    obs.zones = [
      [cfg.street, cyan, '步行区'],
      [cfg.restricted, orange, '禁行区'],
    ]
    obs.boxes = [...cars, ...r.boxes].map((b) => ({
      ...b,
      name: kind(b) || '行人',
      color: hit.includes(b) ? orange : cyan,
    }))
    hint =
      '自行车归非机动车，摩托归机动车；电动车类别需人工确认。' +
      (span.length > 1
        ? seconds > 3
          ? '采样间隔超过 3 秒，暂停速度判断。'
          : '按邻帧位移估算，路径附近 ' + nearby + ' 人；非物理测速。'
        : '单图不可测速。')
  } else if (m === 3) {
    const evidence = fallEvidence(span, cfg.seconds)
    const { duration: dur, focus, boxes } = evidence
    flag = evidence.flag
    const down = focus?.key === 'down'
    title = flag
      ? '疑似持续倒地'
      : down
        ? '水平姿态待核时'
        : !focus
          ? '未检出可用人体'
          : focus.key === 'unknown'
            ? '动作待人工核对'
            : '未见明显水平姿态'
    stats = [
      ['持续时长', span.length > 1 ? dur + ' 秒' : '未知'],
      ['触发阈值', '超过 ' + cfg.seconds + ' 秒'],
      ['重点姿态', focus?.name || '—'],
    ]
    obs.boxes = boxes
    hint =
      (focus?.reason || '请换用人体清晰、无遮挡的照片') +
      '。' +
      (flag
        ? '仅提示疑似倒地，请人工核对是否为正常躺卧。'
        : span.length === 1
          ? '单图不能判断持续时间。'
          : seconds > 5
            ? '采样间隔超过 5 秒，计时中断。'
            : down && dur === cfg.seconds
              ? '刚好达到阈值，仍需下一张连续图片。'
              : '按位置连续计时；站起或检测中断会重置。')
    detail = stats.map(([a, b]) => a + ' ' + b).join(' · ')
    return { obs, title, stats, hint, values, pred, flag, detail, block, fall: evidence }
  } else if (m === 4) {
    const hits = span.filter(conflict).length
    obs.boxes = r.boxes
    flag = conflict(r)
    title = flag ? '疑似激烈接触 · 待甄别' : '未满足接触与动作双重条件'
    stats = [
      ['冲突候选', hits + ' 帧'],
      ['语义对照 · 最接近', contrast(r, ['fight', 'hug', 'dance', 'play', 'perform', 'walk', 'sports'])],
      ['前 / 后图片', r.independent ? '独立样本' : idx + ' / ' + (frames.length - idx - 1)],
    ]
    hint = '手腕与躯干接近或双人近距离，同时动作语义强于拥抱、表演、玩闹等。单图不作定性。'
  } else if (m === 6) {
    const knives = r.objects
      .filter(
        (b) =>
          b.label === 'knife' &&
          100 * b.score >= cfg.confidence &&
          // A highly confident crop of a narrow fragment is not sufficient
          // if the global comparison strongly favours a benign object.
          !(
            margin(r, 'knife', ['food', 'stick', 'fan', 'umbrella']) < K.benignMargin &&
            !(r.labels?.knife >= K.visionLabel) &&
            !r.objects.some(
              (o) =>
                o !== b &&
                o.label === 'knife' &&
                o.score >= K.supportScore &&
                containment(b, o) > K.supportContainment,
            )
          ) &&
          !(
            b.score < K.confusedScore &&
            r.objects.some(
              (o) =>
                ['umbrella', 'scissors', 'baseball bat', 'tennis racket'].includes(o.label) &&
                o.score > b.score &&
                containment(o, b) > K.confusedContainment,
            ) &&
            margin(r, 'knife', ['food', 'stick', 'fan', 'umbrella']) < K.confusedMargin
          ) &&
          (b.score >= K.strongScore ||
            margin(r, 'knife', ['food', 'stick', 'fan', 'umbrella']) >= K.weakMargin),
      )
      .sort((a, b) => b.score - a.score)
      .filter(
        (b, i, all) =>
          !all
            .slice(0, i)
            .some(
              (x) =>
                containment(x, b) > 0.7 ||
                dist(center(x), center(b)) < Math.min(0.15, Math.max(b.rect[2], b.rect[3]) * 0.35),
            ),
      )
    const score = Math.max(0, ...knives.map((b) => b.score))
    const shapes = r.shapes || []
    flag = !!knives.length
    obs.boxes = flag
      ? knives.map((b) => ({
          ...b,
          name: '待核 ' + (b.score > 0.999 ? '>99.9' : (100 * b.score).toFixed(1)) + '%',
        }))
      : shapes.map((b) => ({ ...b, name: '形状候选', color: cyan }))
    title = flag ? '疑似刀具类物品' : shapes.length ? '长条形状 · 非模型命中' : '无达到阈值的刀类框'
    stats = [
      ['刀类框', knives.length],
      ['辅助形状', shapes.length],
      [
        '语义对照 · 最接近',
        !flag && r.objects.some((b) => b.label === 'knife' && 100 * b.score >= cfg.confidence)
          ? '多模型分歧 · 已抑制'
          : contrast(r, ['knife', 'food', 'umbrella', 'fan', 'stick']),
      ],
      ['模型置信度', score ? (score > 0.999 ? '>99.9' : (score * 100).toFixed(1)) + '%' : '—'],
    ]
    hint = '通用物品模型不判断管制属性。请比对雨伞、自拍杆、长面包和折扇。'
  } else if (m === 8) {
    // Apple Vision rectangles near a person are shown as supporting cues only.
    const large = r.objects.filter(
      (o) =>
        o.label === 'largeRectangle' &&
        r.boxes.some(
          (b) =>
            dist(center(b), center(o)) < CV.rectDistance &&
            o.rect[2] * o.rect[3] > CV.rectArea * b.rect[2] * b.rect[3],
        ),
    )
    const allowed = (f) => cfg.enabled && inWindow(f.time.slice(0, 5), cfg.start, cfg.end)
    const mask = (f) =>
      allowed(f) &&
      f.boxes?.length === 1 &&
      margin(f, 'fullMask', ['medical', 'walk', 'dance']) > CV.maskMargin &&
      (f.concepts.fullMask > CV.maskConcept || f.labels.mask > CV.maskLabel)
        ? f.boxes
        : []
    const dur = sustained(span, mask, CV.maskGap)
    const carriers = parcelCues(r)
    const box = carriers.length > 0
    obs.boxes = box
      ? [
          ...carriers.map((b) => ({ ...b, name: '包裹线索 · 待核', color: orange })),
          ...large.map((b) => ({ ...b, name: '矩形线索', color: cyan })),
        ]
      : mask(r).map((b) => ({ ...b, name: '遮挡线索 · 待核', color: orange }))
    if (!obs.boxes.length) obs.boxes = large.map((b) => ({ ...b, name: '矩形线索', color: cyan }))
    block = !allowed(r)
    flag = !block && (box || dur >= cfg.stay)
    title = block
      ? '提示关闭或非允许时段'
      : flag
        ? box
          ? '大件包裹待复核'
          : '持续遮挡待复核'
        : large.length
          ? '矩形线索 · 未达包裹语义'
          : '无持续遮挡或包裹线索'
    stats = [
      ['全遮挡线索', mask(r).length ? '有' : '无'],
      ['持续时间', span.length > 1 ? dur + ' 秒' : '—'],
      ['包裹线索', box ? '有' : large.length ? '仅矩形' : '无'],
    ]
    hint =
      '全遮挡仅在单人同位置连续图片上筛查，间隔 ≤' +
      CV.maskGap +
      ' 秒。大件包裹须同时满足人体框比例与 CLIP 包裹语义（全图与该人区域）。普通口罩、帽子和服装不作为提示依据。'
  }
  detail = stats.map(([a, b]) => a + ' ' + b).join(' · ')
  return { obs, title, stats, hint, values, pred, flag, detail, block }
}
