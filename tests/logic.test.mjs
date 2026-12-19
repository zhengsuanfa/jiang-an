import { cloud, demoPoints, seeds } from './fixtures.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  area,
  crossing,
  inside,
  validPoly,
  level,
  forecast,
  duration,
  timeOf,
  inWindow,
  normalConfig,
  reportFrame,
} from '../web/logic.mjs'
import { parse, matches } from '../web/search.mjs'
import { change, counts, csv, dayReport } from '../web/records.mjs'
import { rescue } from '../native/fuse.mjs'
test('本机导入：分钟精度采集时间也按时分读取', () => {
  assert.equal(timeOf('15:02'), 54120)
  assert.equal(timeOf('15:02:09'), 54129)
})
test('密集客流：已有三个行人时仍补检，重复框只保留一个，保留相邻行人', () => {
  const box = (x, score = 0.8) => ({ rect: [x, 0.4, 0.03, 0.09], score, label: 'person' })
  const primary = [box(0.1), box(0.2), box(0.3)]
  const aux = {
    objects: [box(0.101), box(0.4), box(0.401, 0.6), box(0.425), box(0.55, 0.2)],
    people: [],
    imageAspect: 1.6,
  }
  assert.equal(rescue('1', primary, aux).length, 3)
  const dense = rescue('1', primary, { ...aux, denseTiles: 2 })
  assert.deepEqual(
    dense.map((b) => b.rect[0]),
    [0.1, 0.2, 0.3, 0.4, 0.425],
  )
})
test('围栏几何和边界', () => {
  assert.equal(inside([0.53, 0.8], area), true)
  assert.equal(inside([0, 0], area), false)
  assert.ok(validPoly(area))
  assert.ok(
    !validPoly([
      [0, 0],
      [1, 1],
      [0, 1],
      [1, 0],
    ]),
  )
  assert.equal(demoPoints.length, 168)
})
test('出入口按线段计数，忽略延长线，反向画线时进出互换', () => {
  const gate = [
    [0.25, 0.5],
    [0.75, 0.5],
  ]
  const data = [0.42, 0.58, 0.42].map((y) => [
    [0.5, y],
    [0.95, y],
  ])
  const count = (seq, line) => {
    const { enter, exit } = crossing(seq, area, 1, line)
    return [enter, exit]
  }
  assert.deepEqual(count(data, gate), [1, 1])
  assert.deepEqual(count(data.slice(0, 2), gate), [1, 0])
  assert.deepEqual(count(data.slice(0, 2), [...gate].reverse()), [0, 1])
})
test('四级分段下限和预测', () => {
  assert.deepEqual(
    [0, 1.49, 1.5, 2.5, 3.5, 5].map((v) => level(v, [1.5, 2.5, 3.5])),
    [0, 0, 1, 2, 3, 3],
  )
  assert.deepEqual(forecast([1], 1), [])
  assert.equal(forecast([10, 11, 12], 60).at(-1), 22)
})
test('邻帧仅匹配一次', () => {
  const test = [
    [0.5, 0],
    [1, 0],
    [1, 1],
    [0.5, 1],
  ]
  const s = crossing(
    [
      [[0.4, 0.5]],
      [
        [0.55, 0.5],
        [0.6, 0.6],
      ],
      [[0.38, 0.5]],
    ],
    test,
    1,
  )
  assert.equal(s.enter, 1)
  assert.equal(s.exit, 1)
})
test('持续倒地与正常动作间断', () => {
  const list = [true, true, false, true].map((hit, i) => ({ hit, at: i * 11 }))
  assert.equal(
    duration(list, (x) => x.hit),
    0,
  )
  assert.equal(
    duration(list.slice(0, 2), (x) => x.hit),
    11,
  )
})
test('聚集白名单及跨午夜时段', () => {
  const frames = [0, 1, 2].map((i) => ({
    time: '19:00:00',
    at: i * 60,
    points: cloud(10 + i * 11, 0.47, 0.52, 0.01, 0.01),
  }))
  assert.equal(reportFrame(5, frames, normalConfig[5], 2, false).flag, true)
  assert.equal(reportFrame(5, frames, { ...normalConfig[5], activity: true }, 2, false).flag, false)
  assert.equal(
    reportFrame(5, frames, { ...normalConfig[5], queue: normalConfig[5].gathering }, 2, false).flag,
    false,
  )
  assert.ok(inWindow('00:30', '23:00', '06:00'))
  assert.ok(!inWindow('06:00', '23:00', '06:00'))
})
test('08 默认停用；持续遮面须有多帧', () => {
  const frames = Array.from({ length: 9 }, (_, i) => ({
    objects: [],
    boxes: [{ rect: [0.1, 0.1, 0.4, 0.6] }],
    at: i * 15,
    time: '18:30:00',
    labels: { mask: 0.6 },
    concepts: { fullMask: 0.32, medical: 0.15 },
  }))
  assert.equal(reportFrame(8, frames, normalConfig[8], 1, false).flag, false)
  const c = { ...normalConfig[8], enabled: true }
  assert.equal(reportFrame(8, frames, c, 0, false).flag, false)
  assert.equal(reportFrame(8, frames, c, 8).flag, true)
})
test('中文时间和点位筛选', () => {
  assert.equal(parse('下午3点后红外套').time.minute, 900)
  const r = { keys: ['red', 'person', 'black', 'backpack'], colors: [], cam: 2, time: '15:05:00' }
  const x = [r, { ...r, time: '10:06:00' }, { ...r, cam: 3 }]
  assert.deepEqual(matches(x, '下午3点后穿红外套背黑色双肩包的人', 2, '00:00', '23:59'), [
    { ...r, hits: 4 },
  ])
})
test('复核状态机与跨天日报', () => {
  let rows = seeds('2026-12-18'),
    t = '2026-12-19 00:01:20'
  assert.deepEqual(counts(rows), [3, 2, 2, 2])
  assert.throws(() => change(rows[0], 'close', '', t))
  let r = change(rows[0], 'confirm', '复核', t)
  r = change(r, 'close', '完成', t)
  assert.equal(r.s, 2)
  assert.equal(r.rev, 2)
  assert.equal(dayReport([r], '2026-12-19').length, 1)
  assert.ok(csv([r], '2026-12-19').includes('已处置 · 完成'))
  assert.equal(change(r, 'reopen', '', t).s, 0)
})
// Boundary checks only: artificial geometry, never included in recognition measurements.
test('突增过窗、活动结束不能沿用白名单内基数', () => {
  const frames = [0, 60, 121, 181].map((at, i) => ({
    at,
    time: ['18:58', '18:59', '19:00', '19:01'][i],
    points: cloud(i ? 32 : 5, 0.45, 0.5, 0.01, 0.01),
  }))
  assert.equal(reportFrame(5, frames, normalConfig[5], 1).flag, true)
  assert.equal(reportFrame(5, frames, normalConfig[5], 3).flag, false)
  assert.equal(
    reportFrame(5, frames, { ...normalConfig[5], activity: true, start: '18:00', end: '18:59' }, 1).flag,
    false,
  )
})
test('持续时长要求位置连续且无超限断档', () => {
  const frames = [0, 4, 8, 12].map((at) => ({
    at,
    boxes: [],
    poses: [{ label: 'horizontal', rect: [0.2, 0.2, 0.32, 0.14] }],
  }))
  assert.equal(reportFrame(3, frames, normalConfig[3], 3).flag, true)
  frames[2].at = 10
  assert.equal(reportFrame(3, frames, normalConfig[3], 3).flag, false)
  frames[1].at = 5
  assert.equal(reportFrame(3, frames, normalConfig[3], 2).flag, false)
  assert.equal(reportFrame(3, frames, normalConfig[3], 3).flag, true)
  frames[2].poses[0].rect[0] = 0.6
  assert.equal(reportFrame(3, frames, normalConfig[3], 3).flag, false)
})
test('近距离不等于冲突，长条不等于刀具；短窗不外推', () => {
  const f = {
    reachPairs: 1,
    boxes: [],
    concepts: { fight: 0.2, hug: 0.3 },
    objects: [],
    shapes: [{ rect: [0.1, 0.1, 0.3, 0.1] }],
  }
  assert.equal(reportFrame(4, [f], {}, 0).flag, false)
  assert.equal(reportFrame(6, [f], normalConfig[6], 0).flag, false)
  assert.deepEqual(forecast([1, 3, 12], 1), [])
})
test('进入事件和区内静态车辆分开，交通分类不混淆', () => {
  const frames = [0.36, 0.49].map((x, i) => ({
    at: i,
    points: [],
    boxes: [],
    objects: [{ label: 'motorcycle', rect: [x, 0.55, 0.05, 0.1] }],
  }))
  const cfg = {
    ...normalConfig[2],
    restricted: [
      [0.45, 0.4],
      [0.9, 0.4],
      [0.9, 0.9],
      [0.45, 0.9],
    ],
  }
  assert.match(reportFrame(2, frames, cfg, 1).title, /疑似驶入/)
  const parked = reportFrame(2, frames.slice(1), cfg, 0)
  assert.match(parked.title, /非驶入/)
  assert.equal(parked.stats[0][1], 1)
})

// Geometry fixtures only; event and image metrics come from fall-benchmark.
test('03: one image, repeated times and disjoint targets cannot give a duration', () => {
  const down = (at, x = 0.08) => ({
    at,
    aspect: 1.5,
    boxes: [{ rect: [x, 0.5, 0.36, 0.12] }],
    concepts: { down: 0.31 },
  })
  const report = (frames) => reportFrame(3, frames, normalConfig[3], frames.length - 1)
  assert.equal(report([down(0)]).flag, false)
  assert.equal(report([down(0), down(4), down(8), down(8), down(12)]).flag, false)
  assert.equal(report([down(0), down(4), down(8, 0.54), down(12, 0.54)]).flag, false)
  assert.equal(report([down(0), down(4), down(8), down(12)]).flag, true)
  assert.equal(reportFrame(3, [down(0), down(4), down(8), down(12)], { seconds: 12 }, 3).flag, false)
})
test('03: upright pose or recovery interrupts timing; no forced label on a semantic tie', () => {
  const rect = [0.2, 0.4, 0.55, 0.2]
  const frames = [0, 4, 8, 12].map((at) => ({
    at,
    aspect: 1.5,
    boxes: [{ rect }],
    concepts: { down: 0.3 },
  }))
  frames[2].poses = [{ rect, label: 'upright', geometry: { tilt: 84, footDrop: 1.5 } }]
  assert.equal(reportFrame(3, frames, normalConfig[3], 3).flag, false)
  const unknown = {
    at: 0,
    boxes: [{ rect: [0.3, 0.2, 0.2, 0.5] }],
    concepts: { sit: 0.25, squat: 0.25 },
  }
  assert.equal(reportFrame(3, [unknown], normalConfig[3], 0).fall.focus.key, 'unknown')
})
test('03: select the sustained spatial match in multi-person scenes, not the first box', () => {
  const a = [0.05, 0.3, 0.39, 0.14],
    b = [0.5, 0.3, 0.46, 0.14]
  const frames = [0, 4, 8, 12].map((at) => ({
    at,
    aspect: 1.5,
    boxes: [{ rect: b }, { rect: a }],
    regions: [
      { rect: b, concepts: { sit: 0.35, down: 0.21 } },
      { rect: a, concepts: { down: 0.32, sit: 0.21 } },
    ],
  }))
  const r = reportFrame(3, frames, normalConfig[3], 3)
  assert.equal(r.flag, true)
  assert.deepEqual(r.fall.focus.rect, a)
  assert.equal(r.fall.duration, 12)
})
test('03: width alone, a partial limb at the image boundary or absent scores are insufficient', () => {
  const body = { rect: [0.15, 0, 0.7, 0.19], score: 0.43 }
  const frames = [0, 4, 8, 12].map((at) => ({
    at,
    aspect: 1.5,
    boxes: [body],
    concepts: { down: 0.28 },
  }))
  assert.equal(reportFrame(3, frames, normalConfig[3], 3).flag, false)
  for (const f of frames) {
    f.boxes = [{ rect: [0.2, 0.2, 0.5, 0.2], score: 0.96 }]
    f.concepts = {}
  }
  assert.equal(reportFrame(3, frames, normalConfig[3], 3).flag, false)
})
