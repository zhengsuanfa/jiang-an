// SAIG text-model integration, #10 narrative check and CLIP-embedding matching.
// All SAIG calls here go to a mock fetch: no network, no cost.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  saigConfig,
  createChat,
  extractJSON,
  validatePlan,
  parseQuery,
  planTexts,
  checkNarrative,
  narrate,
} from '../native/saig.mjs'
import { reportStats, templateNarrative, change } from '../web/records.mjs'
import { cosine, appearance, appearanceThreshold, planMatches, colorScore } from '../web/search.mjs'
import { parcelCues, reportFrame, normalConfig } from '../web/logic.mjs'
import { appearance as tuned } from '../web/tuning.mjs'
import { seeds } from './fixtures.mjs'

const tokenize = () => [49406, 320, 49407]
const env = {
  SAIG_RETRY_MS: '0',
  SAIG_API_KEY: 'test-key',
  SAIG_BASE_URL: 'https://saig.example/v1/',
  SAIG_MODEL: 'm1',
}
const reply = (content, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => ({ choices: [{ message: { content } }] }),
})
const plan = {
  time: { op: 'after', at: '15:00' },
  places: [],
  objects: ['backpack'],
  attributes: [
    { color: 'red', target: 'upper', noun: 'jacket' },
    { color: 'black', target: 'backpack', noun: 'backpack' },
  ],
  prompts: ['a person wearing a red jacket and a black backpack'],
  open: false,
  summary: '15点后 红外套 黑双肩包',
}

test('SAIG 配置：缺任一变量或非 https 时不启用，密钥只在服务端', () => {
  assert.equal(saigConfig({}), null)
  assert.equal(saigConfig({ ...env, SAIG_BASE_URL: 'http://saig.example' }), null)
  // Optional fields copied empty from .env.example keep their defaults.
  const blank = saigConfig({ ...env, SAIG_TIMEOUT_MS: '', SAIG_CALL_LIMIT: '', SAIG_RETRY_MS: ' ' })
  assert.deepEqual([blank.timeout, blank.limit, blank.retryDelay], [60000, 100, 1000])
  const cfg = saigConfig(env)
  assert.equal(cfg.base, 'https://saig.example/v1')
  assert.equal(cfg.model, 'm1')
})

test('SAIG 调用：OpenAI 兼容接口，最多重试一次，有总次数上限，错误不含密钥', async () => {
  const calls = []
  let n = 0
  const fetch = async (url, init) => {
    calls.push({ url, init })
    return ++n === 1 ? reply('', 503) : reply('好的')
  }
  const chat = createChat(saigConfig({ ...env, SAIG_CALL_LIMIT: '2' }), fetch)
  const out = await chat([{ role: 'user', content: 'hi' }])
  assert.equal(out.text, '好的')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://saig.example/v1/chat/completions')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer test-key')
  assert.equal(JSON.parse(calls[0].init.body).model, 'm1')
  // 4xx is not retried; the cap stops further calls.
  const denied = createChat(saigConfig(env), async () => reply('', 401))
  await assert.rejects(
    denied([]),
    (e) => e.message === 'SAIG HTTP 401' && !e.message.includes('test-key'),
  )
  await assert.rejects(chat([]), /上限/)
  assert.equal(chat.calls(), 2)
  const down = createChat(saigConfig(env), async () => {
    throw Error('connect ECONNREFUSED test-key')
  })
  await assert.rejects(down([]), (e) => e.message === 'SAIG 网络错误')
  assert.equal(down.calls(), 2)
  // A timed-out call may already be billed: no retry.
  const slow = createChat(saigConfig(env), async () => {
    throw Object.assign(Error('aborted'), { name: 'TimeoutError' })
  })
  await assert.rejects(slow([]), /超时/)
  assert.equal(slow.calls(), 1)
})

test('#09 SAIG 解析：JSON 校验、颜色与目标绑定、衣物隐含行人', async () => {
  const fenced = '```json\n' + JSON.stringify(plan) + '\n```'
  const chat = async () => ({ text: fenced, model: 'm1' })
  const out = await parseQuery('下午3点后穿红外套、背黑色双肩包的人', chat, { tokenize })
  assert.equal(out.model, 'm1')
  assert.deepEqual(out.time, { before: false, minute: 900 })
  assert.deepEqual(out.objects, ['backpack', 'person'])
  assert.deepEqual(
    out.attributes.map((a) => a.color + '/' + a.target),
    ['red/upper', 'black/backpack'],
  )
  assert.deepEqual(extractJSON('说明 {"a":1} 结束'), { a: 1 })
  const bad = (patch) => () => validatePlan({ ...plan, ...patch }, { tokenize })
  assert.throws(bad({ objects: ['spaceship'] }), /类别/)
  assert.throws(bad({ attributes: [{ color: 'teal', target: 'upper' }] }), /颜色/)
  assert.throws(bad({ places: ['火星'] }), /点位/)
  assert.throws(bad({ time: { op: 'after', at: '25:00' } }), /时间/)
  assert.throws(bad({ prompts: ['穿红衣服的人'] }), /提示词/)
  assert.throws(bad({ open: 'yes' }), /open/)
  await assert.rejects(
    parseQuery('x', async () => ({ text: '无法解析', model: 'm1' }), { tokenize }),
  )
  const { texts, index } = planTexts(validatePlan(plan, { tokenize }))
  assert.equal(Object.keys(index.attributes[0]).length, 11)
  assert.ok(texts.includes('a photo of a person wearing a red jacket.'))
  assert.ok(texts.includes('a photo of a black backpack.'))
})

// Two-dimensional stand-ins for CLIP vectors: [red-ness, black-ness].
const unit = (v) => {
  const n = Math.hypot(...v)
  return v.map((x) => x / n)
}
function fakeResult() {
  const { texts, index } = planTexts(validatePlan(plan, { tokenize }))
  const vectors = texts.map((t) =>
    unit(
      / red /.test(t)
        ? [1, 0.05]
        : / black /.test(t)
          ? [0.05, 1]
          : / (gray|brown) /.test(t)
            ? [0.3, 0.3]
            : t.includes('red jacket and')
              ? [1, 1]
              : [0.2, 0.2],
    ),
  )
  return { source: 'saig', plan: validatePlan(plan, { tokenize }), index, vectors }
}
const row = (id, time, upper, bag, extra = {}) => ({
  id,
  cam: 1,
  time,
  keys: ['person', 'backpack'],
  confidence: { person: 0.9, backpack: 0.8 },
  embedding: unit([1, 1]),
  crops: [
    { label: 'person', score: 0.9, rect: [0.3, 0.2, 0.3, 0.7], vec: unit(upper) },
    { label: 'backpack', score: 0.8, rect: [0.4, 0.4, 0.2, 0.3], vec: unit(bag) },
  ],
  ...extra,
})

test('#09 SAIG 路径：时间、颜色绑定由本机 CLIP 向量核对，旧索引退回规则', () => {
  const result = fakeResult()
  const rows = [
    row('ok', '15:12:00', [1, 0.1], [0.1, 1]),
    row('early', '14:00:00', [1, 0.1], [0.1, 1]),
    row('swapped', '15:20:00', [0.1, 1], [1, 0.1]),
    {
      id: 'legacy',
      cam: 1,
      time: '15:30:00',
      keys: ['red', 'person', 'black', 'backpack'],
      colors: [],
      features: [],
    },
  ]
  const hits = planMatches(rows, result, '下午3点后穿红外套背黑色双肩包的人', 0, '00:00', '23:59')
  assert.deepEqual(
    hits.map((r) => r.id),
    ['ok', 'legacy'],
  )
  assert.equal(hits[1].prompt, null)
  const palette = { red: [1, 0], black: [0, 1], gray: [0.7, 0.7] }
  assert.equal(colorScore([0, 1], palette, 'black').top, true)
  assert.equal(colorScore([1, 0], palette, 'black').top, false)
})

test('#09 自由描述（open）只保留与最佳 CLIP 匹配接近的图片', () => {
  const free = {
    ...plan,
    objects: ['person'],
    attributes: [],
    time: null,
    open: true,
    prompts: ['a person lying on the ground'],
  }
  const p = validatePlan(free, { tokenize })
  const { texts, index } = planTexts(p)
  const vectors = texts.map((t) => (t.includes('lying') ? [1, 0] : [0, 1]))
  const mk = (id, x) => ({
    id,
    cam: 1,
    time: '10:00:00',
    keys: ['person'],
    confidence: { person: 0.9 },
    embedding: unit([x, 1]),
    crops: [],
  })
  const hits = planMatches(
    [mk('down', 0.4), mk('walk', 0.2), mk('far', 0.01)],
    { source: 'saig', plan: p, index, vectors },
    '',
    0,
    '00:00',
    '23:59',
  )
  assert.deepEqual(
    hits.map((r) => r.id),
    ['down'],
  )
})

test('#07 外观比对：CLIP 裁剪嵌入余弦，人对人、物对物，统一阈值', () => {
  assert.equal(cosine([1, 0], [0, 1]), 0)
  assert.equal(cosine([1, 0], [1]), null)
  assert.equal(appearanceThreshold, tuned.threshold)
  const person = (v) => ({ label: 'person', score: 0.9, rect: [0, 0, 0.5, 0.9], vec: unit(v) })
  const item = (v, label = 'fire hydrant') => ({
    label,
    score: 0.6,
    rect: [0, 0, 0.3, 0.6],
    vec: unit(v),
  })
  const ref = { crops: [person([1, 0.2]), item([0, 1])], embedding: unit([1, 1]) }
  const same = { crops: [person([1, 0.25])], embedding: unit([0.2, 1]) }
  const other = { crops: [person([0.1, 1]), item([0.05, 1], 'suitcase')], embedding: unit([1, 1]) }
  assert.ok(appearance(ref, same, '人员外观') > appearance(ref, other, '人员外观'))
  // A wrong detector label still crops the right object.
  assert.ok(appearance(ref, other, '物品') > 0.99)
  // No crop of that kind: compare with the frame embedding.
  assert.ok(Math.abs(appearance(ref, same, '物品') - cosine(unit([0, 1]), unit([0.2, 1]))) < 1e-9)
  assert.equal(appearance(null, same, '物品'), 0)
})

test('#10 日报：统计只含数字和类别；SAIG 叙述数字须与统计一致，否则退回模板', async () => {
  let rows = seeds('2026-12-18')
  rows = [change(rows[0], 'confirm', '复核', '2026-12-19 08:00:00'), ...rows.slice(1)]
  const stats = reportStats(rows, '2026-12-19')
  assert.deepEqual(stats.states, { 待复核: 0, 处理中: 0, 已处置: 0, 误报: 0 })
  assert.equal(stats.carried, 1)
  assert.equal(JSON.stringify(stats).includes('/api/image'), false)
  const day = reportStats(seeds('2026-12-18'), '2026-12-18')
  assert.equal(checkNarrative(templateNarrative(day), day).ok, true)
  const good =
    '2026-12-18 当日新增提示 9 条，其中待复核 3 条、处理中 2 条，已处置 2 条，误报 2 条。各类别各 1 条。'
  assert.equal(checkNarrative(good, day).ok, true)
  assert.match(checkNarrative(good.replace('待复核 3', '待复核 2'), day).reason, /待复核/)
  assert.match(checkNarrative(good.replace('9 条', '10 条'), day).reason, /统计外/)
  assert.match(checkNarrative('当日新增提示九条，待复核三条。', day).reason, /阿拉伯/)
  assert.match(checkNarrative('当日一切平稳，没有异常情况需要说明。', day).reason, /新增/)
  assert.match(checkNarrative('**9 条** 新增提示，需关注。', day).reason, /格式/)
  const sent = []
  const out = await narrate(day, async (messages) => {
    sent.push(messages)
    return { text: good, model: 'm1' }
  })
  assert.equal(out.text, good)
  // Only the statistics travel: no image paths, places or free text.
  const payload = sent[0][1].content
  assert.ok(!/api\/image|data:image|巴公房子/.test(payload))
})

test('#08 大件包裹：人体框比例 + CLIP 全图与区域语义，不再用颜色掩码', () => {
  const frame = (regionParcel, rect = [0.3, 0.1, 0.35, 0.85]) => ({
    at: 0,
    time: '18:30:00',
    aspect: 1.5,
    objects: [],
    labels: {},
    boxes: [{ rect }],
    concepts: { parcel: 0.32, walk: 0.24, suitcase: 0.26, fullMask: 0.2, medical: 0.22 },
    regions: [{ rect, concepts: { parcel: regionParcel, walk: 0.24, suitcase: 0.25 } }],
  })
  assert.equal(parcelCues(frame(0.33)).length, 1)
  assert.equal(parcelCues(frame(0.25)).length, 0)
  assert.equal(parcelCues(frame(0.33, [0.45, 0.6, 0.1, 0.3])).length, 0)
  const cfg = { ...normalConfig[8], enabled: true, start: '00:00', end: '23:59' }
  assert.equal(reportFrame(8, [frame(0.33)], cfg, 0).title, '大件包裹待复核')
  assert.equal(
    reportFrame(8, [{ ...frame(0.33), shapes: [{ rect: [0, 0, 1, 1] }], regions: [] }], cfg, 0)
      .flag,
    false,
  )
})
