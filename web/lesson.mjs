import { infer, crop, photo, render, api } from './media.mjs'
import { foot, mergePeople, normalConfig, reportFrame } from './logic.mjs'
import { indexImage } from './search.mjs'
import { stamp, places } from './records.mjs'
const ids = (start, n = 4) => Array.from({ length: n }, (_, i) => start + i)
export const scenes = {
  'control-3': ['controls', ids(0), 0],
  'control-4': ['controls', ids(4), 0],
  'control-6': ['controls', ids(8), 0],
  'control-8': ['controls', ids(12), 0],
  1: ['plaza', ids(0), 60],
  2: ['plaza', ids(4), 1],
  3: ['fall-a', ids(0), 4],
  'fall-museum': ['fall-a', ids(4), 4],
  'fall-lane': ['fall-a', ids(8), 4],
  'fall-station': ['fall-a', ids(12), 4],
  'fall-camera': ['fall-b', ids(0), 4],
  'fall-office': ['fall-b', ids(4), 4],
  'fall-park': ['fall-b', ids(8), 4],
  'fall-shoes': ['fall-b', ids(12), 4],
  'fall-short': ['plaza', ids(8), 5],
  4: ['drill', ids(0, 12), 1],
  5: ['plaza', ids(0), 60],
  6: ['drill', ids(12), 0],
  8: ['plaza', ids(12, 3), 15],
  parcel: ['plaza', [15], 0],
}
export function clock(seconds) {
  return new Date(seconds * 1000).toISOString().slice(11, 19)
}
export async function cell(name, i) {
  const source = await photo(name)
  const w = source.width / 4,
    h = source.height / 4
  return crop(source, [
    ((i % 4) * w + 3) / source.width,
    (Math.floor(i / 4) * h + 3) / source.height,
    (w - 6) / source.width,
    (h - 6) / source.height,
  ])
}
// One inference path for imported photos, individual samples and example sequences.
export async function analyzeImage(image, m, at, independent = false) {
  const result = await infer(image, m)
  const boxes = mergePeople(result)
  return {
    ...result,
    image,
    boxes,
    points: boxes.map(foot),
    independent,
    aspect: image.width / image.height,
    at,
    time: at === null ? '采集时间未知' : clock(at),
  }
}
export async function analyzeLesson(
  key,
  onStep = () => {},
  canContinue = () => true,
  start = 15 * 3600,
) {
  const [source, order, seconds] = scenes[key],
    m =
      key === 'parcel'
        ? 8
        : String(key).startsWith('fall-')
          ? 3
          : Number(String(key).replace('control-', '')),
    frames = []
  for (const [i, n] of order.entries()) {
    if (!canContinue()) throw Error('当前任务已停止')
    onStep(i + 1, order.length)
    const image = await cell(source, n)
    if (!canContinue()) throw Error('当前任务已停止')
    frames.push(await analyzeImage(image, m, start + i * seconds, seconds === 0))
  }
  if (!canContinue()) throw Error('当前任务已停止')
  return frames
}
export async function indexLesson(step = () => {}, active = () => true) {
  const rows = []
  for (let i = 0; i < 9; i++) {
    if (!active()) throw Error('当前任务已停止')
    step(i + 1, 9)
    const image = await photo('archive' + i)
    const r = await infer(image, 9)
    rows.push({
      ...indexImage(image, r),
      id: 'sheet-' + i,
      pic: image,
      cam: (i % 4) + 1,
      time: clock(15 * 3600 + i * 180),
      tags: '',
      demo: true,
    })
  }
  return rows
}

// Synthetic teaching metadata, not outputs: relative clock, camera layout,
// lesson-specific zones and thresholds. A class result always calls /api/analyze.
const plaza = [
  [0.08, 0.33],
  [0.93, 0.33],
  [0.96, 0.99],
  [0.04, 0.99],
]
export function demoConfig(m) {
  const preset = {
    1: {
      meters: 6,
      area: plaza,
      gate: [
        [0.1, 0.72],
        [0.92, 0.72],
      ],
    },
    2: {
      restricted: [
        [0.44, 0.48],
        [0.72, 0.48],
        [0.73, 0.99],
        [0.43, 0.99],
      ],
      street: [
        [0.01, 0.28],
        [0.99, 0.28],
        [0.99, 0.99],
        [0.01, 0.99],
      ],
    },
    5: { gathering: plaza, increase: 8, stay: 1, minPeople: 10 },
    8: { stay: 30, enabled: false },
  }
  return { ...normalConfig[m], ...preset[m] }
}
export function focusFrame(m, frames, cfg) {
  if (frames[0]?.independent) return 0
  if (m === 3) {
    const first = frames.findIndex((_, i) => reportFrame(m, frames, cfg, i).flag)
    return first < 0 ? frames.length - 1 : first
  }
  if (m === 1 || m === 5 || m === 8) return frames.length - 1
  const flags = frames.map((_, i) => reportFrame(m, frames, cfg, i))
  if (m === 4) {
    const i = flags.findIndex((v, j) => v.flag && j >= 5 && j + 5 < frames.length)
    if (i >= 0) return i
  }
  const first = flags.findIndex((v) => v.flag)
  return first >= 0 ? first : Math.floor(frames.length / 2)
}
export async function attachments(m, frames, idx, report) {
  const supporting = [],
    f = frames[idx]
  if (m === 6 && report.flag) {
    const image = crop(await photo(f.image), report.obs.boxes[0].rect, 640)
    supporting.push({ time: f.time, offset: 0, image: image.toDataURL('image/jpeg', 0.94) })
  }
  if (!f.independent && [1, 2, 3, 4, 5, 8].includes(m)) {
    for (let i = Math.max(0, idx - 5); i <= Math.min(frames.length - 1, idx + 5); i++) {
      if (i === idx) continue
      const other = frames[i],
        img = crop(await photo(other.image), undefined, 640)
      supporting.push({ time: other.time, offset: i - idx, image: img.toDataURL('image/jpeg', 0.8) })
    }
  }
  return supporting
}
// In-memory artifacts are produced by the same models used by the upload path.
const sessions = new Map()
export async function lesson(key, onStep, refresh = false, active = () => true) {
  // A navigation can cancel work. Only share fully processed sequences.
  if (!refresh && sessions.has(key)) return sessions.get(key)
  const result = key === 9 ? await indexLesson(onStep, active) : await analyzeLesson(key, onStep, active)
  if (active()) sessions.set(key, result)
  return result
}
export async function prepareBoard(progress, active) {
  const day = stamp().slice(0, 10)
  const previous = (await api('events?demo=1')).rows
  for (const m of [6, 3, 2, 1, 5, 4]) {
    if (!active()) return
    const token = day + '-' + m
    if (previous.some((r) => r.lesson === token)) continue
    const frames = await lesson(m, (i, n) => progress(m, i, n), false, active)
    if (!active()) return
    const cfg = demoConfig(m),
      idx = focusFrame(m, frames, cfg),
      f = frames[idx]
    const result = reportFrame(m, frames, cfg, idx)
    // No positive rule evidence, no dashboard item. Never auto-review.
    if (!result.flag || result.block) continue
    const image = render(f.image, { ...result.obs, showHeat: m === 1 })
    await api('add', {
      demo: true,
      lesson: token,
      m,
      slot: m,
      place: m === 3 ? '滨江步道（合成点位）' : places[m],
      capture: f.independent ? null : f.time,
      info: result.title + ' · ' + result.detail,
      series: result.values,
      image: image.toDataURL('image/jpeg', 0.91),
      supporting: await attachments(m, frames, idx, result),
      detail:
        'AI 合成教学图 · ' +
        (f.independent ? '独立物品图' : '设定时间 ' + f.time) +
        ' · 本机推理 · ' +
        result.hint,
    })
  }
}
