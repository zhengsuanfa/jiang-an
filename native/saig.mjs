// SAIG text model (OpenAI-compatible chat/completions). Server side only: the key
// is read from the environment (.env, git-ignored) and never reaches the browser.
// Only text goes out: the #09 query sentence and the #10 aggregate counts.
// Images, crops and embeddings never leave this machine.
import { cameras, colors, objects, targets, colorPrompt } from '../web/vocab.mjs'
import { tokens, template } from './prompts.mjs'
import { names, states } from '../web/records.mjs'

// Unset, empty or non-numeric values fall back to the default.
const num = (v, d) => (String(v ?? '').trim() && Number.isFinite(Number(v)) ? Number(v) : d)
export function saigConfig(env = process.env) {
  const key = env.SAIG_API_KEY?.trim(),
    base = env.SAIG_BASE_URL?.trim().replace(/\/+$/, ''),
    model = env.SAIG_MODEL?.trim()
  if (!key || !base || !model || !/^https:\/\/[^\s/]+/.test(base)) return null
  return {
    key,
    base,
    model,
    // Reasoning models answer in 10-40 s; a timed-out call is not retried.
    timeout: Math.min(120000, Math.max(3000, num(env.SAIG_TIMEOUT_MS, 60000))),
    limit: Math.max(0, num(env.SAIG_CALL_LIMIT, 100)),
    retryDelay: Math.min(5000, Math.max(0, num(env.SAIG_RETRY_MS, 1000))),
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Bounded: at most two attempts per request (one delayed retry on a network
// error, 429 or 5xx; none after a timeout) and a per-process cap on all calls.
export function createChat(cfg, fetchImpl = globalThis.fetch) {
  let used = 0
  // Reasoning models spend hidden tokens inside max_tokens; keep a floor so the
  // visible answer is not cut off (billing follows actual usage).
  const chat = async (messages, { maxTokens = 2048 } = {}) => {
    if (!cfg) throw Error('SAIG 未配置')
    let last
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await sleep(cfg.retryDelay)
      if (used >= cfg.limit) throw Error('SAIG 调用次数已达本次运行上限')
      used++
      let res
      try {
        res = await fetchImpl(cfg.base + '/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.key },
          body: JSON.stringify({
            model: cfg.model,
            messages,
            temperature: 0,
            max_tokens: maxTokens,
          }),
          signal: AbortSignal.timeout(cfg.timeout),
        })
      } catch (e) {
        if (e?.name === 'TimeoutError') throw Error('SAIG 超时')
        last = Error('SAIG 网络错误')
        continue
      }
      if (!res.ok) {
        last = Error('SAIG HTTP ' + res.status)
        if (res.status === 429 || res.status >= 500) continue
        throw last
      }
      const data = await res.json().catch(() => null)
      const text = data?.choices?.[0]?.message?.content
      if (typeof text !== 'string' || !text.trim()) throw Error('SAIG 返回为空')
      return { text: text.replace(/<think>[\s\S]*?<\/think>/g, '').trim(), model: cfg.model }
    }
    throw last
  }
  chat.calls = () => used
  return chat
}

export function extractJSON(text) {
  const body = String(text)
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
  const start = body.indexOf('{'),
    end = body.lastIndexOf('}')
  if (start < 0 || end <= start) throw Error('SAIG 未返回 JSON')
  return JSON.parse(body.slice(start, end + 1))
}

const objectKeys = Object.keys(objects),
  colorKeys = Object.keys(colors),
  targetKeys = Object.keys(targets)
const ascii = (s, max) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= max && /^[a-z ,'-]+$/i.test(s.trim())

// Strict schema check. Anything outside the vocabulary is an error, so the
// caller falls back to the rule parser and labels the result accordingly.
export function validatePlan(raw, { tokenize = tokens } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('结构无效')
  let time = null
  if (raw.time) {
    const { op, at } = raw.time
    const m = typeof at === 'string' && at.match(/^(\d{1,2}):(\d{2})$/)
    if (!['after', 'before'].includes(op) || !m || +m[1] > 23 || +m[2] > 59) throw Error('时间无效')
    time = { before: op === 'before', minute: +m[1] * 60 + +m[2] }
  }
  const list = (v) => (v == null ? [] : Array.isArray(v) ? v : null)
  const places = list(raw.places)
  if (!places || places.some((p) => !cameras.includes(p))) throw Error('点位无效')
  const objs = list(raw.objects)?.map((o) => String(o).toLowerCase())
  if (!objs || objs.length > 6 || objs.some((o) => !objectKeys.includes(o)))
    throw Error('物品类别无效')
  const attrs = list(raw.attributes)
  if (!attrs || attrs.length > 4) throw Error('属性无效')
  const attributes = attrs.map((a) => {
    const color = String(a?.color || '')
      .toLowerCase()
      .replace('grey', 'gray')
    const target = String(a?.target || '').toLowerCase()
    if (!colorKeys.includes(color) || !targetKeys.includes(target)) throw Error('颜色或目标无效')
    const noun = ascii(a.noun, 30) ? a.noun.trim().toLowerCase() : targets[target].noun
    return { color, target, noun }
  })
  const prompts = (list(raw.prompts) || [])
    .filter((p) => ascii(p, 160))
    .map((p) => p.trim().toLowerCase())
    .filter((p) => {
      try {
        tokenize(template(p))
        return true
      } catch {
        return false
      }
    })
    .slice(0, 4)
  if (!prompts.length) throw Error('缺少英文检索提示词')
  // A colour bound to clothing implies a person in the frame, and so on.
  const required = [...new Set([...objs, ...attributes.map((a) => targets[a.target].label)])]
  if (raw.open !== undefined && typeof raw.open !== 'boolean') throw Error('open 无效')
  const summary = typeof raw.summary === 'string' ? raw.summary.slice(0, 40) : ''
  return {
    time,
    places: [...new Set(places)],
    objects: required,
    attributes,
    prompts,
    open: raw.open === true,
    summary,
  }
}

export function querySystemPrompt() {
  return [
    '你是图片检索系统的查询解析器。把用户的一句中文查询解析成 JSON，只输出一个 JSON 对象，不要解释，不要代码块。',
    '字段：',
    '- time：用户限定的时刻。{"op":"after","at":"HH:MM"} 表示之后，{"op":"before","at":"HH:MM"} 表示之前，24 小时制；「下午3点后」→ {"op":"after","at":"15:00"}。没有时间写 null。',
    '- places：用户限定的点位，只能取自 ' + JSON.stringify(cameras) + '，没有写 []。',
    '- objects：画面里必须出现的目标，只能取自 ' +
      JSON.stringify(objectKeys) +
      '。衣服、帽子不是物品，用 person；电动车、电瓶车归 bicycle；包裹、纸箱用 box。',
    '- attributes：颜色与目标的绑定，形如 {"color":"red","target":"upper","noun":"jacket"}。color 只能取自 ' +
      JSON.stringify(colorKeys) +
      '；target 只能取自 ' +
      JSON.stringify(targetKeys) +
      '（upper=上衣/外套/衬衫，lower=裤子/裙子）；noun 是 1-2 个英文单词。每个颜色只绑定到它修饰的那个目标，不要交叉；用户没说颜色就不要写。',
    '- prompts：2-4 条英文小写短句，供 CLIP 图文检索，描述要找的画面主体，例如 "a person wearing a red jacket and a black backpack"。只用英文字母、空格和逗号。',
    '- open：查询里是否还有 objects、attributes、time、places 表达不了的条件（动作、姿态、款式、表情、场景等，例如「躺在地上的人」「戴面具的人」），有写 true，没有写 false。',
    '- summary：不超过 20 字的中文概括。',
  ].join('\n')
}

export async function parseQuery(q, chat, options) {
  const { text, model } = await chat(
    [
      { role: 'system', content: querySystemPrompt() },
      { role: 'user', content: String(q).slice(0, 200) },
    ],
    { maxTokens: 2048 },
  )
  return { ...validatePlan(extractJSON(text), options), model }
}

// All English texts the local CLIP text encoder needs for one plan.
export function planTexts(plan) {
  const texts = [],
    at = (t) => {
      const s = template(t)
      const i = texts.indexOf(s)
      if (i >= 0) return i
      texts.push(s)
      return texts.length - 1
    }
  const index = {
    prompts: plan.prompts.map(at),
    objects: Object.fromEntries(plan.objects.map((k) => [k, at(objects[k][1])])),
    attributes: plan.attributes.map((a) =>
      Object.fromEntries(colorKeys.map((c) => [c, at(colorPrompt(a.target, a.noun, c))])),
    ),
  }
  return { texts, index }
}

// ---- #10 daily report narrative ----
export function reportSystemPrompt() {
  return [
    '你是城市巡查值班日报的撰写助手。根据给出的统计 JSON，用中文写一段 2-4 句的叙述，概括当日提示数量、复核状态和类别分布。',
    '要求：所有数量一律用阿拉伯数字；只能使用 JSON 里出现的数字，不要计算百分比、合计或差值；不要推测原因，不要提及 JSON 里没有的类别或地点；不要使用 Markdown；只输出叙述正文。',
  ].join('\n')
}

export async function narrate(stats, chat) {
  const { text, model } = await chat(
    [
      { role: 'system', content: reportSystemPrompt() },
      { role: 'user', content: JSON.stringify(stats) },
    ],
    { maxTokens: 2048 },
  )
  return { text: text.trim(), model }
}

const separators = /[，。；、,;！!？?\n]/
// Every number in the narrative must come from the statistics, and any number
// written next to a status or category name must equal that count.
export function checkNarrative(text, stats) {
  const t = String(text || '').trim()
  if (t.length < 10 || t.length > 400) return { ok: false, reason: '长度不符' }
  if (/```|https?:|[#*|]/.test(t)) return { ok: false, reason: '格式不符' }
  if (/[零一二两三四五六七八九十百千]+\s*(?:条|起|项|件|个|次|宗|例|类)/.test(t))
    return { ok: false, reason: '数量未用阿拉伯数字' }
  const counts = { ...stats.states, ...stats.modules }
  const allowed = new Set(
    [
      stats.fresh,
      stats.carried,
      stats.total,
      stats.actions,
      ...Object.values(counts),
      ...stats.day.split('-').map(Number),
      ...stats.day.split('-'),
    ].map(String),
  )
  for (const n of t.match(/\d+(?:\.\d+)?/g) || [])
    if (!allowed.has(n) && !allowed.has(String(Number(n))))
      return { ok: false, reason: '出现统计外的数字 ' + n }
  for (const name of new Set([...states, ...names.slice(1), ...Object.keys(counts)])) {
    let from = 0
    for (;;) {
      const i = t.indexOf(name, from)
      if (i < 0) break
      from = i + name.length
      const after = t.slice(from, from + 8),
        before = t.slice(Math.max(0, i - 8), i)
      const a = after.split(separators)[0].match(/^\D{0,3}?(\d+)/),
        b = before
          .split(separators)
          .at(-1)
          .match(/(\d+)\D{0,3}$/)
      const n = a ? a[1] : b ? b[1] : null
      if (n !== null && Number(n) !== (counts[name] ?? 0))
        return { ok: false, reason: name + ' 数字与统计不一致' }
    }
  }
  if (!new RegExp('(^|\\D)' + stats.fresh + '(\\D|$)').test(t))
    return { ok: false, reason: '未写当日新增数' }
  return { ok: true }
}
