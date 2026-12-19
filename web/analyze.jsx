import { useState, useEffect, useMemo, useRef } from 'react'
import {
  ScanLine,
  Clock,
  ChevronRight,
  Undo,
  Check,
  Trash,
  Save,
  PenTool,
  Loader,
  RefreshCcw,
  FileDown,
  TriangleAlert,
  ImagePlus,
  Settings,
  ArrowUpRight,
  Eye,
  EyeOff,
  MousePointer2,
  MapPin,
  Play,
  Pause,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { Btn, Modal, Picture, Caption, FileBtn, useLocal, Select } from './ui'
import {
  demoConfig,
  lesson,
  analyzeLesson,
  analyzeImage,
  clock,
  focusFrame,
  attachments,
} from './lesson.mjs'
import { places, pad, stamp } from './records.mjs'
import {
  loadFile,
  photo,
  crop,
  download,
  jpeg,
  render,
  hostedOnly,
  localOnlyText,
} from './media.mjs'
import { normalConfig, reportFrame, validPoly, foot, timeOf, inWindow, inside } from './logic.mjs'
const titles = [
  '',
  '大客流风险识别与预警',
  '车流与穿行识别',
  '疑似倒地识别',
  '疑似肢体冲突复核',
  '异常聚集识别',
  '刀具类物品复核',
  '',
  '特殊装束与遮面提示',
]
const polys = {
  area: '统计区',
  gate: '出入口线',
  street: '步行区',
  restricted: '禁行区',
  gathering: '观察区',
  queue: '排队区',
  show: '表演区',
}
const fullImage = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]
const fallScenes = [
  ['fall-lane', '石巷 · 俯卧'],
  ['fall-office', '广场 · 侧卧'],
  ['fall-park', '公园 · 仰卧'],
  ['fall-museum', '展厅 · 坐下'],
  ['fall-station', '车站 · 下蹲'],
  ['fall-camera', '街头 · 拍照'],
  ['fall-shoes', '跑道 · 系鞋带'],
  ['fall-short', '短时对照 · 10 秒'],
]
function FallCard({ result, frame, place, threshold }) {
  const { focus, duration, people } = result.fall
  const angle = (k) =>
    Number.isFinite(focus?.geometry?.[k]) ? Math.round(focus.geometry[k]) + '°' : '—'
  return (
    <div className={'fall-card' + (result.flag ? ' warn' : '')}>
      <div className="line">
        <strong>{focus?.local ? '人体局部 + 全图' : '姿态分析'}</strong>
        <span>{people} 个候选</span>
      </div>
      <div className="fall-metrics">
        <div>
          躯干仰角<b>{angle('tilt')}</b>
        </div>
        <div>
          膝关节角<b>{angle('knee')}</b>
        </div>
        <div>
          人体宽高比<b>{focus?.ratio?.toFixed(2) || '—'}</b>
        </div>
      </div>
      {!frame.independent && (
        <>
          <progress aria-label="倒地持续时间" value={Math.min(duration, threshold)} max={threshold} />
          <div className="line">
            <span>{place}</span>
            <time>{frame.time}</time>
          </div>
        </>
      )}
    </div>
  )
}
function asTime(n) {
  return new Date(n * 1000).toISOString().slice(11, 19)
}
function example(m, alt) {
  return [
    {
      image: [
        '',
        'crowd',
        'street0',
        'street1',
        'street2',
        'street3',
        'props' + Number(alt),
        '',
        'props' + (alt ? 3 : 2),
      ][m],
      time: '无采集时间',
    },
  ]
}
function Chart({ values, pred }) {
  const series = values.concat(pred),
    max = Math.max(10, ...series) * 1.15,
    X = (i) => 2 + (96 * i) / Math.max(1, series.length - 1),
    Y = (v) => 88 - (74 * v) / max
  const pts = values.map((v, i) => X(i) + ',' + Y(v)).join(' '),
    k = values.length - 1
  return (
    <div className="chart">
      <div className="line">
        <strong>区域人数变化</strong>
        <small>
          {pred.length ? '未来 10 分钟预测 · ' + pred.at(-1) + ' 人' : values.length + ' 张图片'}
        </small>
      </div>
      {values.length < 2 ? (
        <p>导入连续图片查看趋势</p>
      ) : (
        <div className="plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="shade" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#17cfed" stopOpacity=".32" />
                <stop offset="1" stopColor="#17cfed" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[18, 41, 64, 88].map((y) => (
              <path key={y} d={'M2 ' + y + ' H98'} stroke="#1d384e" />
            ))}
            <polygon points={'2,88 ' + pts + ' ' + X(k) + ',88'} fill="url(#shade)" />
            <polyline points={pts} fill="none" stroke="#2ee3ef" strokeWidth="2.5" />
            {pred.length > 0 && (
              <polyline
                points={series
                  .slice(k)
                  .map((v, i) => X(i + k) + ',' + Y(v))
                  .join(' ')}
                strokeDasharray="6 4"
                fill="none"
                stroke="#ffa448"
                strokeWidth="2.5"
              />
            )}
          </svg>
          {series.map((v, i) => (
            <span
              className={i > k ? 'future' : i === k ? 'observed' : ''}
              title={v + ' 人'}
              key={i}
              style={{ left: X(i) + '%', top: Y(v) + '%' }}
            >
              {[0, k, series.length - 1].includes(i) && <b>{v}</b>}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
function Num({ name, value, min = 1, max = 10000, step = 1, set, note }) {
  return (
    <label className="field">
      <span>
        {name}
        {note && <small className="preset-note">{note}</small>}
      </span>
      <input
        aria-label={typeof name === 'string' ? name : undefined}
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => set(e.target.value === '' ? '' : Number(e.target.value))}
      />
    </label>
  )
}
function Toggle({ name, value, set }) {
  return (
    <label className="field">
      <span>{name}</span>
      <input type="checkbox" role="switch" checked={!!value} onChange={(e) => set(e.target.checked)} />
    </label>
  )
}
// Demo presets (web/lesson.mjs demoConfig) differ from the defaults
// (normalConfig) only to fit the synthetic storyboards; say so next to the value.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
function presetNote(m, c, key) {
  const demo = demoConfig(m)[key],
    base = normalConfig[m]?.[key]
  if (demo === undefined || same(demo, base) || !same(c[key], demo)) return null
  const shown = Array.isArray(base) ? (base.length ? '通用区域' : '无') : base
  return '演示预设（默认值 ' + shown + '）'
}
function Setup({ m, c, save, tell }) {
  function field(key, name, min, max, step) {
    return (
      <Num
        {...{ name, min, max, step }}
        note={presetNote(m, c, key)}
        value={c[key]}
        set={(v) => save({ ...c, [key]: v })}
      />
    )
  }
  const zones = Object.keys(polys)
    .map((k) => presetNote(m, c, k) && polys[k] + '：' + presetNote(m, c, k))
    .filter(Boolean)
  const toggle = (key, name) => (
    <Toggle
      name={name}
      value={c[key]}
      set={(v) => {
        if (key === 'performance' && v && !c.show.length) {
          tell('请先绘制并保存表演区')
          return
        }
        save({ ...c, [key]: v })
      }}
    />
  )
  return (
    <div className="params">
      {zones.map((z) => (
        <small key={z} className="preset-note">
          {z}
        </small>
      ))}
      {m === 1 && (
        <>
          {field('meters', '标定面积 (㎡)', 1, 100000, 0.1)}
          <div className="field">
            <span>密度分级 · 人/㎡</span>
            <small>含下限</small>
          </div>
          <div className="density-limits">
            {['蓝色', '黄色', '橙色', '红色'].map((name, i) => (
              <label className="field" key={name}>
                <span>
                  <i style={{ background: ['#3c9dff', '#ffe45c', '#ff9848', '#ff5768'][i] }} />
                  {name}
                </span>
                <small>≥</small>
                <input
                  aria-label={name + '阈值'}
                  type="number"
                  min="0"
                  step=".1"
                  disabled={!i}
                  value={i ? c.limits[i - 1] : 0}
                  onChange={(e) =>
                    save({
                      ...c,
                      limits: c.limits.map((x, k) =>
                        k === i - 1 ? (e.target.value === '' ? '' : Number(e.target.value)) : x,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
        </>
      )}
      {m === 2 && field('fast', '快速位移阈值 (%/秒)', 1, 100)}
      {m === 3 && field('seconds', '持续时长 (秒)', 1, 3600)}
      {m === 5 && (
        <>
          {field('increase', '2 分钟增量 (人)')}
          {field('stay', '持续时间 (分钟)')}
          {field('minPeople', '围聚人数下限')}
          {toggle('exempt', '排队区免提示')}
          {toggle('performance', '表演区免提示')}
          {toggle('activity', '活动时段免提示')}
        </>
      )}
      {m === 6 && field('confidence', '最低置信度 (%)', 25, 100)}
      {m === 8 && (
        <>
          {toggle('enabled', '手动启用提示')}
          {field('stay', '停留时长 (秒)')}
          <small>默认关闭，仅在允许时段启用。服装风格不作为判断依据。</small>
        </>
      )}
      {[8, 5].includes(m) && (
        <label className="times">
          <input
            aria-label="开始时段"
            type="time"
            required
            value={c.start}
            onChange={(e) => save({ ...c, start: e.target.value })}
          />{' '}
          —{' '}
          <input
            aria-label="结束时段"
            type="time"
            required
            value={c.end}
            onChange={(e) => save({ ...c, end: e.target.value })}
          />
        </label>
      )}
    </div>
  )
}
function previousCountSettings() {
  try {
    const prev = JSON.parse(localStorage.getItem('rules-v4-1'))
    if (
      prev &&
      Array.isArray(prev.area) &&
      validPoly(prev.area) &&
      prev.meters > 0 &&
      prev.limits?.length === 3
    )
      return { ...normalConfig[1], area: prev.area, meters: prev.meters, limits: prev.limits }
  } catch {}
  return null
}
export default function Analyze({ m, tell, submit, native, lastBatch, online }) {
  const [stored, store] = useLocal('rules-v5-' + m, m === 1 ? previousCountSettings() : null)
  const cached = m === 8 ? null : lastBatch.current?.m === m ? lastBatch.current : null
  const [conf, save] = useState(() => ({
      ...(cached?.conf || stored || demoConfig(m)),
      ...(m === 8 ? { enabled: false } : {}),
    })),
    [draft, setDraft] = useState(conf)
  const [preset, selectPreset] = useState('default')
  const [synthetic, markSynthetic] = useState(false)
  const [batch, remember] = useState(cached)
  const [caseKey, setCaseKey] = useState(m)
  const [alt, swap] = useState(false),
    [frames, setFrames] = useState(() => example(m, false)),
    [idx, setIdx] = useState(0)
  const [mode, modeSet] = useState('demo'),
    [prog, progress] = useState(''),
    [early, showEarly] = useState(null),
    [draw, pen] = useState(''),
    [points, point] = useState([]),
    [heat, setHeat] = useState(true),
    [showBoxes, toggleBoxes] = useState(false),
    [raw, setRaw] = useState(false)
  const [nextPlace, setNextPlace] = useState(places[m]),
    [pending, filesSet] = useState(null),
    [interval, step] = useState(1),
    [start, setStart] = useState(''),
    [playing, play] = useState(false),
    [place, rename] = useState(places[m]),
    [preview, setPreview] = useState(null),
    [manual, pick] = useState(false)
  const runId = useRef(0),
    autoLoading = useRef(false)
  const stop = useRef(false),
    demo = mode === 'demo'
  useEffect(() => {
    return () => {
      stop.current = true
      runId.current++
    }
  }, [])
  useEffect(() => {
    if (cached) restoreBatch(cached)
    else if (m !== 8)
      // The hosted demo cannot run inference: keep the static example instead.
      hostedOnly().then((hosted) => {
        if (hosted || stop.current) return
        autoLoading.current = true
        loadClass(m).finally(() => {
          autoLoading.current = false
        })
      })
  }, [])
  useEffect(() => {
    if (mode !== 'local' || !batch || prog || m === 8) return
    lastBatch.current = { ...batch, conf, idx }
  }, [mode, batch, conf, idx, prog])
  function restoreBatch(b) {
    play(false)
    setFrames(b.frames)
    setIdx(b.idx)
    modeSet('local')
    rename(b.place)
    save(b.conf)
    setDraft(b.conf)
    setCaseKey(m)
    pen('')
    point([])
    pick(false)
    setRaw(false)
  }
  async function loadClass(key, options = conf, refresh = false) {
    const job = ++runId.current
    const ok = () => runId.current === job && !stop.current
    stop.current = false
    play(false)
    progress('读取本机实测…')
    pen('')
    point([])
    pick(false)
    setRaw(false)
    try {
      const step = (i, n) => {
        if (ok()) progress('合成分镜 · 本机推理 ' + i + ' / ' + n)
      }
      const canRun = () =>
        ok() && options.enabled && inWindow(stamp().slice(11, 16), options.start, options.end)
      const data =
        m === 8
          ? await analyzeLesson(key, step, canRun, timeOf(stamp().slice(11)))
          : await lesson(key, step, refresh, ok)
      if (!ok() || (m === 8 && !canRun())) return
      save(options)
      setDraft(options)
      setFrames(data)
      setIdx(focusFrame(m, data, options))
      modeSet('lesson')
      const scene = fallScenes.find(([k]) => k === key)
      rename(
        m === 3
          ? (scene ? scene[1].split(' · ')[0] : key === 3 ? '滨江步道' : '街心广场') + '（合成点位）'
          : places[m],
      )
      setCaseKey(key)
    } catch (e) {
      if (ok()) tell(e.message)
    } finally {
      if (job === runId.current) progress('')
    }
  }
  function temporary() {
    if (conf.enabled) {
      stop.current = true
      runId.current++
      progress('')
      play(false)
      const off = { ...conf, enabled: false }
      save(off)
      setDraft(off)
      reset()
      return
    }
    const now = timeOf(stamp().slice(11))
    const c = {
      ...conf,
      enabled: true,
      start: clock(now).slice(0, 5),
      end: clock(now + 900).slice(0, 5),
    }
    save(c)
    setDraft(c)
    loadClass(8, c)
  }
  const sequence = useRef(null)
  useEffect(() => {
    const strip = sequence.current,
      item = strip?.querySelector('.selected')
    if (!item || strip.scrollWidth <= strip.clientWidth) return
    const a = item.getBoundingClientRect(),
      b = strip.getBoundingClientRect()
    if (a.left < b.left || a.right > b.right)
      strip.scrollTo({
        left: strip.scrollLeft + a.left - b.left - (b.width - a.width) / 2,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }, [idx, frames.length])
  useEffect(() => {
    if (!playing || prog || draw) return
    const timer = setInterval(() => setIdx((i) => (i + 1) % frames.length), 900)
    return () => clearInterval(timer)
  }, [playing, frames, prog, draw])
  useEffect(() => {
    if (m !== 8 || !conf.enabled) return
    let prev = inWindow(stamp().slice(11, 16), conf.start, conf.end)
    const t = setInterval(() => {
      let now = inWindow(stamp().slice(11, 16), conf.start, conf.end)
      if (prev && !now) {
        stop.current = true
        runId.current++
        progress('')
        play(false)
        let off = { ...conf, enabled: false }
        save(off)
        setDraft(off)
        reset()
        tell('允许时段结束，提示已关闭')
      }
      prev = now
    }, 1000)
    return () => clearInterval(t)
  }, [conf])
  const effective = m === 8 && (!conf.enabled || !inWindow(stamp().slice(11, 16), conf.start, conf.end))
  const result = useMemo(
    () =>
      demo || effective
        ? {
            stats: [],
            title: demo ? '等待本机分析' : '提示已关闭',
            hint: demo
              ? m === 8
                ? '默认关闭。手动开启后分别测试持续遮挡和大件包裹。'
                : '当前仅为 AI 合成示例，尚未推理。可实测本图或导入获授权的非监控图片。'
              : '请在允许时段手动启用。',
            values: [],
            pred: [],
            obs: {
              boxes: [],
              zones: Object.keys(polys)
                .filter((k) => conf[k]?.length)
                .map((k) => [conf[k], '#23f3e8', polys[k]]),
            },
            block: true,
          }
        : reportFrame(m, frames, conf, idx),
    [frames, conf, m, idx, demo, effective],
  )
  const triggers = useMemo(
    () => (demo || effective ? [] : frames.map((_, i) => reportFrame(m, frames, conf, i).flag)),
    [frames, conf, m, demo, effective],
  )
  const f = frames[idx],
    obs = useMemo(() => {
      const overlay = { ...(!raw && result.obs), showHeat: m === 1 && heat && !raw, draw: points }
      if (m === 1 && showBoxes && !raw && f.boxes) {
        overlay.boxes = f.boxes.map((b) => ({
          ...b,
          color: inside(foot(b), conf.area) ? '#28ffce' : '#ffba58',
        }))
        overlay.thin = true
      }
      return overlay
    }, [points, raw, heat, result, m, f, conf, showBoxes])
  const regions = Object.keys(polys).filter((k) => k in conf)
  const disabled = result.block || effective || !!draw || !!prog || playing
  const img = f.image
  function reset(other = false) {
    if (m === 8) remember(null)
    play(false)
    setCaseKey(m)
    const data = example(m, other)
    swap(other)
    setFrames(data)
    setIdx(0)
    modeSet('demo')
    rename(places[m])
    pen('')
    point([])
    setRaw(false)
    pick(false)
  }
  function restorePreset() {
    if (!confirm('恢复本题默认区域、阈值与时段？不会更改已提交的复核记录。')) return
    const c = mode === 'local' ? defaults() : demoConfig(m)
    if (m === 8) reset()
    save(c)
    setDraft(c)
    store(c)
    tell('已恢复本题预设')
  }
  function saveSettings(e) {
    e.preventDefault()
    if (
      m === 1 &&
      (!draft.limits.every((v, i) => v > 0 && (!i || v > draft.limits[i - 1])) || !draft.meters)
    ) {
      tell('请填写面积和严格递增的阈值')
      return
    }
    if (draft.start && draft.start === draft.end) {
      tell('开始与结束时间不能相同')
      return
    }
    if (Object.values(draft).includes('')) {
      tell('请填全设置')
      return
    }
    if (m === 8 && draft.enabled && !inWindow(stamp().slice(11, 16), draft.start, draft.end))
      return tell('当前不在指定时段，不能开启')
    if (m === 8 && !draft.enabled) {
      stop.current = true
      runId.current++
      progress('')
      play(false)
      reset()
    }
    if (m === 8 && draft.enabled && !conf.enabled && demo) loadClass(8, draft)
    save(draft)
    store(m === 8 ? { ...draft, enabled: false } : draft)
    tell('设置已应用，本机已保存')
  }
  async function finish() {
    if (manual) {
      if (points.length !== 2) return tell('请先选择两个角')
      const [[x, y], [x2, y2]] = points
      if (Math.abs(x - x2) < 0.01 || Math.abs(y - y2) < 0.01) return tell('区域过小')
      setPreview(
        crop(await photo(img), [Math.min(x, x2), Math.min(y, y2), Math.abs(x - x2), Math.abs(y - y2)]),
      )
      pen('')
      point([])
      pick(false)
      setRaw(false)
      return
    }
    if (
      draw === 'gate' &&
      (points.length !== 2 ||
        Math.hypot(points[0][0] - points[1][0], points[0][1] - points[1][1]) < 0.04)
    )
      return tell('点选 A、B 两点，方向决定进出')
    if (draw !== 'gate' && !validPoly(points)) {
      tell('至少选择三个有效顶点，边线不能相交')
      return
    }
    const updated = { ...conf, [draw]: points }
    save(updated)
    setDraft({ ...draft, [draw]: points })
    store(m === 8 ? { ...updated, enabled: false } : updated)
    pen('')
    point([])
    setRaw(false)
    tell('区域已保存')
  }
  function defaults() {
    return m === 1 ? { ...normalConfig[1], area: fullImage } : normalConfig[m]
  }
  function choose(files) {
    if (files.length > 90) return tell('每批最多 90 张')
    play(false)
    files.sort((a, b) => a.name.localeCompare(b.name, 'zh', { numeric: true }))
    if (autoLoading.current) {
      autoLoading.current = false
      runId.current++
      progress('')
    }
    setNextPlace(mode === 'local' ? place : '未标注点位')
    setStart('')
    step(m === 3 ? 4 : 1)
    selectPreset(mode === 'local' || ![1, 2, 5].includes(m) ? 'current' : 'default')
    markSynthetic(false)
    filesSet(files)
  }
  function run(e) {
    e.preventDefault()
    if (start && timeOf(start) + (pending.length - 1) * interval >= 86400) return tell('请分日导入图片')
    const options =
      preset === 'current'
        ? conf
        : preset === 'saved'
          ? stored
          : preset === 'sample'
            ? demoConfig(m)
            : defaults()
    filesSet(null)
    analyzeBatch({ files: pending, place: nextPlace, start, interval, synthetic }, options)
  }
  async function analyzeBatch(input, options, previousIndex) {
    const { files, place, start, interval } = input
    const job = ++runId.current
    stop.current = false
    play(false)
    const ok = () => !stop.current && job === runId.current
    const data = [],
      seen = new Set()
    let firstCue = false
    // Commit the entire batch together. A canceled or invalid upload must never
    // leave a partial sequence that can be mistaken for a successful import.
    try {
      for (const [i, file] of files.entries()) {
        const count =
          m === 1 && i > 0
            ? ' · 上一张区域 ' + data[i - 1].points.filter((p) => inside(p, options.area)).length + ' 人'
            : ''
        progress('本机分析 ' + (i + 1) + ' / ' + files.length + count)
        const image = await loadFile(file)
        if (!ok()) return
        if (files.length > 1) {
          const hash = Array.from(
            new Uint8Array(
              await crypto.subtle.digest(
                'SHA-256',
                image.getContext('2d').getImageData(0, 0, image.width, image.height).data,
              ),
            ),
          ).join('-')
          if (seen.has(hash)) throw Error('重复图片不能作为持续时长证据，已在第 ' + (i + 1) + ' 张停止')
          if (i && Math.abs(image.width / image.height - data[0].aspect) > 0.025)
            throw Error('画幅不一致，不能作为同机位序列')
          seen.add(hash)
        }
        if (!ok()) return
        const at = start ? timeOf(start) + i * interval : null
        if (
          m === 8 &&
          (!options.enabled ||
            !inWindow(stamp().slice(11, 16), options.start, options.end) ||
            !inWindow(asTime(at).slice(0, 5), options.start, options.end))
        )
          throw Error('超出允许时段')
        data.push(await analyzeImage(image, m, at))
        if (!ok()) return
        if (m === 3 && !firstCue && i < files.length - 1) {
          const report = reportFrame(m, data, options, i)
          if (report.flag) {
            firstCue = true
            showEarly({
              image: render(image, report.obs),
              time: asTime(at),
              place,
              seconds: report.fall.duration,
            })
          }
        }
      }
      const selected = previousIndex ?? (data.length === 1 ? 0 : focusFrame(m, data, options))
      const b = { m, input, place, conf: options, frames: data, idx: selected }
      remember(b)
      restoreBatch(b)
      const r = reportFrame(m, data, options, selected)
      if (r.flag) tell(data[selected].time + ' · ' + r.title + '，请人工复核')
    } catch (e) {
      if (ok()) tell('导入失败，保留原图：' + e.message)
    } finally {
      if (job === runId.current) {
        progress('')
        showEarly(null)
      }
    }
  }
  async function retest(other = false) {
    const job = ++runId.current
    stop.current = false
    play(false)
    try {
      progress('检测本张合成图片')
      const image = crop(await photo(example(m, other)[0].image))
      if (stop.current || job !== runId.current) return
      const frame = await analyzeImage(image, m, timeOf(stamp().slice(11)))
      if (stop.current || job !== runId.current) return
      if (m === 1 && mode !== 'measured') {
        const options = stored || { ...defaults(), limits: conf.limits }
        save(options)
        setDraft(options)
      }
      swap(other)
      setCaseKey(m)
      rename(places[m])
      setFrames([frame])
      setIdx(0)
      modeSet('measured')
      setRaw(false)
      pen('')
      point([])
      pick(false)
    } catch (e) {
      if (!stop.current && job === runId.current) tell(e.message)
    } finally {
      if (job === runId.current) progress('')
    }
  }
  function changeSource(key) {
    if (key === 'local') return restoreBatch(m === 8 ? batch : lastBatch.current)
    if (key === 'single' || key === 'alt') return retest(key === 'alt')
    if (m === 3) return loadClass(key === '3' ? 3 : key, conf)
    loadClass(m, m === 8 ? conf : demoConfig(m))
  }
  function rerun() {
    if (mode === 'local') return analyzeBatch(batch.input, conf, idx)
    if (mode === 'lesson') return loadClass(caseKey, conf, true)
    retest(alt)
  }
  async function capture(send) {
    const image = render(await photo(img), send ? { ...result.obs, showHeat: m === 1 && heat } : obs)
    if (send && m === 8 && (!conf.enabled || !inWindow(stamp().slice(11, 16), conf.start, conf.end)))
      return tell('当前不在允许时段')
    if (send) {
      const supporting = await attachments(m, frames, idx, result)
      submit({
        pic: image,
        place,
        supporting,
        capture: f.independent || f.at === null ? null : f.time,
        series: result.values,
        demo: mode !== 'local' || batch.input.synthetic,
        info: result.title + ' · ' + result.detail,
        detail:
          (mode === 'lesson'
            ? 'AI 合成分镜 · 示例设定时间'
            : mode === 'measured'
              ? 'AI 合成图 · 本机推理时间'
              : (batch.input.synthetic ? '导入合成图片' : '本地图片') +
                (f.at === null ? '' : ' · 人工录时')) +
          ' · ' +
          (f.independent ? '独立样本 ' + (idx + 1) : f.time) +
          ' · ' +
          (f.independent ? 1 : frames.length) +
          ' 张 · ' +
          result.hint,
      })
    } else
      download(
        '分析-' + pad(m) + '-' + f.time.replaceAll(':', '') + '.jpg',
        await jpeg(image),
        'image/jpeg',
      )
  }
  async function magnify() {
    const box = result.obs.boxes[0]?.rect
    if (box) setPreview(crop(await photo(f.image), box))
  }
  return (
    <div className="work">
      <div className="workspace">
        <section className="pane viewer">
          <Caption
            extra={
              <div className="tools">
                {!effective && (
                  <Select
                    aria-label="分析素材"
                    disabled={!!prog || online}
                    value={
                      mode === 'local'
                        ? 'local'
                        : mode === 'lesson'
                          ? String(caseKey)
                          : alt
                            ? 'alt'
                            : 'single'
                    }
                    onChange={(e) => changeSource(e.target.value)}
                    options={[
                      ...(batch ? [['local', '本机导入 · ' + batch.frames.length + ' 张']] : []),
                      [String(m), m === 6 ? '物品组图' : m === 3 ? '滨江 · 连续分镜' : '连续分镜'],
                      ...(m === 3 ? fallScenes : []),
                      ...(String(caseKey).startsWith('control')
                        ? [[String(caseKey), '正常对照组']]
                        : []),
                      ...(caseKey === 'parcel' ? [['parcel', '包裹示例']] : []),
                      ['single', m === 1 ? '密集街区 · 单图' : '单图示例'],
                      ...([6, 8].includes(m) ? [['alt', m === 6 ? '雨伞示例' : '包裹单图']] : []),
                    ]}
                  />
                )}
                {[3, 4, 6, 8].includes(m) && !effective && (
                  <Btn
                    onClick={() => loadClass(String(caseKey).startsWith('control') ? m : 'control-' + m)}
                    disabled={!!prog || online}
                  >
                    {String(caseKey).startsWith('control') ? '回到分镜' : '正常对照'}
                  </Btn>
                )}
                {m === 8 && (
                  <Btn onClick={temporary} className="primary" disabled={online}>
                    {conf.enabled ? '关闭提示' : '手动开启 15 分钟'}
                  </Btn>
                )}
                {m === 8 && !effective && (
                  <Btn
                    disabled={!!prog || online}
                    onClick={() => loadClass(caseKey === 'parcel' ? 8 : 'parcel')}
                  >
                    {caseKey === 'parcel' ? '持续遮挡' : '大件包裹'}
                  </Btn>
                )}
                {!effective && (
                  <Btn disabled={!!prog || !native} icon={ScanLine} onClick={rerun}>
                    {mode === 'local' ? '重算本批' : mode === 'lesson' ? '重新推理' : '实测本图'}
                  </Btn>
                )}
                <FileBtn
                  className="primary"
                  disabled={!native || (!!prog && !autoLoading.current) || effective}
                  multiple
                  onFiles={choose}
                >
                  {online ? localOnlyText : '导入图片'}
                </FileBtn>
              </div>
            }
          >
            {titles[m]}
          </Caption>
          <div className="viewtools">
            <span>
              <MapPin size={14} />
              {place} · {mode === 'measured' ? '推理于 ' : ''}
              {f.independent ? '样本 ' + (idx + 1) + ' / ' + frames.length : f.time}
            </span>
            <span className={demo ? 'amber' : 'aqua'}>
              {demo
                ? 'AI 合成 · 未分析'
                : (mode === 'lesson'
                    ? f.independent
                      ? 'AI 独立对照 · '
                      : 'AI 分镜 · 设定时标 · '
                    : mode === 'measured'
                      ? 'AI 合成 · 实测 '
                      : (batch.input.synthetic ? '导入合成图 · ' : '本机图片 · ') + '实测 ') +
                  f.elapsed +
                  ' ms · 总计 ' +
                  f.total +
                  ' ms'}
            </span>
          </div>
          <div className="stage">
            <Picture
              src={img}
              fit="contain"
              overlay={obs}
              alt={titles[m]}
              zoom={!draw}
              onPoint={
                draw
                  ? (p) =>
                      point((manual || draw === 'gate') && points.length === 2 ? [p] : [...points, p])
                  : null
              }
            />
            {prog && (
              <div className="loading" role="status">
                {early && (
                  <div className="fall-early" role="alert">
                    <Picture fit="contain" src={early.image} />
                    <strong>疑似持续倒地 · {early.seconds} 秒</strong>
                    <span>
                      {early.place} · {early.time} · 请人工复核
                    </span>
                  </div>
                )}
                <Loader />
                {prog}
                <Btn
                  onClick={() => {
                    stop.current = true
                    progress('正在取消…')
                  }}
                >
                  取消
                </Btn>
              </div>
            )}
          </div>
          <div className="bar tools">
            {draw ? (
              <>
                <span>
                  {manual
                    ? '选择放大区域两个对角'
                    : draw === 'gate'
                      ? '画出 A → B，右侧为进入'
                      : '依次点选' + polys[draw]}{' '}
                  · {points.length} 点
                </span>
                <Btn icon={Undo} onClick={() => point(points.slice(0, -1))}>
                  撤销
                </Btn>
                <Btn
                  onClick={() => {
                    pen('')
                    point([])
                    setRaw(false)
                    pick(false)
                  }}
                >
                  取消
                </Btn>
                <Btn icon={Check} className="primary" onClick={finish}>
                  {manual ? '放大' : '保存区域'}
                </Btn>
              </>
            ) : (
              <>
                {frames.length > 1 && (
                  <Btn disabled={!!prog} onClick={() => play(!playing)}>
                    {playing ? '暂停' : '逐张回看'}
                  </Btn>
                )}
                {m === 1 && (
                  <Btn
                    onClick={() => {
                      const next = {
                        ...conf,
                        area: fullImage,
                      }
                      save(next)
                      store(next)
                      setDraft({ ...draft, area: next.area })
                    }}
                  >
                    全图统计
                  </Btn>
                )}
                {regions.map((key) => (
                  <Btn
                    key={key}
                    title={'绘制' + polys[key]}
                    icon={PenTool}
                    onClick={() => {
                      play(false)
                      pen(key)
                      setRaw(true)
                      point([])
                    }}
                  >
                    {polys[key]}
                  </Btn>
                ))}
                {m === 1 && (
                  <Btn
                    className={heat && !raw ? 'active' : ''}
                    onClick={() => {
                      setRaw(false)
                      toggleBoxes(false)
                      setHeat(!heat)
                    }}
                  >
                    热力图
                  </Btn>
                )}
                {m === 1 && !demo && (
                  <Btn
                    className={showBoxes && !raw ? 'active' : ''}
                    disabled={!!prog}
                    onClick={() => {
                      setRaw(false)
                      setHeat(false)
                      toggleBoxes(raw || !showBoxes)
                    }}
                  >
                    检测框
                  </Btn>
                )}
                {m === 6 && (
                  <Btn
                    onClick={() => {
                      pen('crop')
                      point([])
                      pick(true)
                      setRaw(true)
                    }}
                  >
                    框选放大
                  </Btn>
                )}
                {m === 6 && (
                  <Btn disabled={!result.obs.boxes.length} onClick={magnify}>
                    放大候选
                  </Btn>
                )}
                <Btn title="切换标注" icon={raw ? EyeOff : Eye} onClick={() => setRaw(!raw)}>
                  {raw ? '显示标注' : '原图'}
                </Btn>
                <Btn icon={FileDown} title="导出当前图" onClick={() => capture(false)} />
              </>
            )}
          </div>
          {[1, 5].includes(m) && <Chart values={result.values} pred={result.pred} />}
          {frames.length > 1 && !f.independent && m === 4 && (
            <div className="frame-label">
              中心图 #{idx + 1}　·　前 {Math.min(5, idx)} / 后 {Math.min(5, frames.length - idx - 1)} 张
              {idx < 5 || idx + 5 >= frames.length ? '（附图不足）' : ' · 证据窗口完整'}
            </div>
          )}
          {frames.length > 1 && (
            <div className="sequence" data-playing={playing} ref={sequence}>
              {frames.map((item, i) => (
                <button
                  key={i}
                  disabled={!!draw}
                  aria-current={i === idx ? 'step' : undefined}
                  className={
                    (i === idx ? 'selected ' : '') +
                    (triggers[i] ? 'flagged ' : '') +
                    (m === 4 && !f.independent && Math.abs(i - idx) > 5 ? 'outside' : '')
                  }
                  onClick={() => {
                    play(false)
                    setIdx(i)
                  }}
                >
                  {![1, 5].includes(m) && <Picture src={item.thumb || item.image} />}
                  <time>{item.independent ? '样本 ' + (i + 1) : item.time}</time>
                </button>
              ))}
            </div>
          )}
        </section>
        <aside className="pane rules">
          <Caption extra={<span className="ref">#{pad(m)}</span>}>分析结果</Caption>
          <div className="rules-scroll">
            <h2
              key={effective ? 'off' : result.title}
              style={
                m === 1 && !demo
                  ? {
                      color: { 蓝: '#60acff', 黄: '#ffe45c', 橙: '#ff9848', 红: '#ff5768' }[
                        result.title[0]
                      ],
                    }
                  : undefined
              }
              className={result.flag && !effective ? 'amber' : 'aqua'}
            >
              {effective ? '需在允许时段开启' : result.title}
            </h2>
            {result.stats.map(([k, v]) => (
              <div className="field output" key={k}>
                {k}
                <strong key={String(v)}>{v}</strong>
              </div>
            ))}
            {m === 3 && result.fall && (
              <FallCard result={result} frame={f} place={place} threshold={conf.seconds} />
            )}
            {m === 6 && result.flag && (
              <button className="loupe" onClick={magnify}>
                <Picture fit="contain" src={crop(f.image, result.obs.boxes[0].rect, 400)} />
                <span>查看候选局部 ↗</span>
              </button>
            )}
            {m === 1 && result.pred.length > 0 && (
              <div className="predsteps">
                {result.pred.map((n, i) => (
                  <span key={i}>
                    +{(i + 1) * 2} 分<b>{n} 人</b>
                  </span>
                ))}
              </div>
            )}
            <p className="hint">
              {m === 1 && showBoxes && !raw && '青框计入区域，橙框仅计入全图。'}
              {m === 1 && mode === 'local' && '密度按设置的面积计算，换图请重新标定。'}
              {result.hint}
            </p>
            {m === 1 && conf.gate?.length === 2 && (
              <Btn
                onClick={() => {
                  const c = { ...conf, gate: [] }
                  save(c)
                  setDraft({ ...draft, gate: [] })
                  store(c)
                }}
              >
                改用区域边界统计进出
              </Btn>
            )}
            {m !== 4 && (
              <form onSubmit={saveSettings}>
                <div className="line">
                  <h3>规则设置</h3>
                  {JSON.stringify(draft) !==
                    JSON.stringify(mode === 'local' ? defaults() : demoConfig(m)) && (
                    <button
                      type="button"
                      className="link"
                      disabled={!!prog || !!draw}
                      onClick={restorePreset}
                    >
                      恢复预设
                    </button>
                  )}
                  <Btn icon={Save}>保存设置</Btn>
                </div>
                <Setup m={m} c={draft} save={setDraft} tell={tell} />
              </form>
            )}
            {m === 4 && !f.independent && (
              <div className="hint">
                请选中事件中心图片。提交时可保存事前、事后各 5 张证据图片，不足时仅保留现有图片。
              </div>
            )}
          </div>
          <div className="commit">
            <Btn
              icon={ArrowUpRight}
              disabled={disabled}
              className="primary"
              onClick={() => capture(true)}
            >
              提交人工复核
            </Btn>
          </div>
        </aside>
      </div>
      {pending && (
        <Modal title="本地图片序列" close={() => filesSet(null)}>
          <form className="form" onSubmit={run}>
            <p>
              {pending.length}{' '}
              张，按文件名自然排序。请使用同一点位等间隔图片，核对采集时间。不得使用真实监控图片。
            </p>
            <label>
              点位
              <input
                value={nextPlace}
                onChange={(e) => setNextPlace(e.target.value)}
                maxLength={50}
                required
              />
            </label>
            <label>
              首张采集时间{pending.length === 1 && m === 1 && '（未知可空）'}
              <input
                type="time"
                step="1"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                required={m !== 1 || pending.length > 1}
              />
            </label>
            {pending.length > 1 && (
              <Num name="采集间隔 (秒)" min={1} max={3600} value={interval} set={step} />
            )}
            {m === 3 && (
              <p>
                {pending.length === 1
                  ? '单图只能判断姿态，不能确认持续倒地。'
                  : interval > 5
                    ? '实际间隔超过 5 秒，将逐张判断姿态，不跨断档累计。'
                    : '请填写真实间隔。超过 ' +
                      conf.seconds +
                      ' 秒才提示，本批跨度 ' +
                      (pending.length - 1) * interval +
                      ' 秒。'}
                请填写可复核的点位；合成图请勾选来源。
              </p>
            )}
            {[1, 2, 5].includes(m) && (
              <label>
                分析规则
                <Select
                  aria-label="导入分析规则"
                  value={preset}
                  onChange={(e) => selectPreset(e.target.value)}
                  options={[
                    ['default', m === 1 ? '全图统计 · 默认阈值' : '默认区域与阈值'],
                    ['current', '沿用当前区域与阈值'],
                    ...(stored ? [['saved', '本机上次保存的规则']] : []),
                    ['sample', '内置分镜预设'],
                  ]}
                />
              </label>
            )}
            {m === 1 && (
              <p>
                单图可看人数和热力图，密度需标定面积。进出至少 2 张，十分钟预测至少 3 张且跨度 ≥30
                秒。请按实际采集间隔填写。
              </p>
            )}
            <label className="agree">
              <input type="checkbox" name="consent" required />
              已确认时间和点位，素材获授权且非真实监控。
            </label>
            <label className="agree">
              <input
                type="checkbox"
                name="synthetic"
                checked={synthetic}
                onChange={(e) => markSynthetic(e.target.checked)}
              />
              本批是合成图片，送核时归入 AI 合成实测
            </label>
            <Btn className="primary" disabled={!interval || !nextPlace.trim()}>
              在本机分析
            </Btn>
          </form>
        </Modal>
      )}
      {preview && (
        <Modal title="物品局部放大" close={() => setPreview(null)}>
          <Picture fit="contain" src={preview} />
        </Modal>
      )}
    </div>
  )
}
