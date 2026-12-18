import React, { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Users,
  ScanLine,
  TrendingUp,
  ArrowRightLeft,
  ShieldCheck,
  FolderOpen,
  Maximize,
  HelpCircle,
  MapPin,
  Activity,
  SlidersHorizontal,
  ChevronRight,
  Download,
  Play,
  Pause,
  ClipboardList,
  RefreshCw,
  Check,
  PenTool,
  Undo,
  Square,
  X,
  Clock3,
  Image as Pic,
  Flag,
  ArrowRight,
} from 'lucide-react'
import { inside, validPoly, level, crossing, forecast, heat, download } from './core.mjs'
import { count } from './counter.mjs'
import './ui.css'
const palette = ['#5cabff', '#f7d550', '#ff9746', '#ff5967'],
  names = ['蓝', '黄', '橙', '红']
const full = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]
const preset = {
  area: [
    [0.08, 0.33],
    [0.93, 0.33],
    [0.96, 0.99],
    [0.04, 0.99],
  ],
  gate: [
    [0.1, 0.72],
    [0.92, 0.72],
  ],
  meters: 6,
  limits: [1.5, 2.5, 3.5],
}
const base = { area: full, gate: [], meters: '', limits: [1.5, 2.5, 3.5] }
const iso = (s) => new Date(s * 1000).toISOString().slice(11, 19)
const isFull = (a) => JSON.stringify(a) === JSON.stringify(full)
const saved = () => {
  try {
    return JSON.parse(localStorage.getItem('ja01_rules_v1'))
  } catch {
    return null
  }
}
function Button({ icon: I, children, ...props }) {
  return (
    <button type="button" {...props}>
      {I && <I size={16} />}
      {children}
    </button>
  )
}
function Popup({ name, close, children }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="row cap">
        <h2>{name}</h2>
        <Button icon={X} onClick={close} aria-label="关闭" />
      </div>
      {children}
    </dialog>
  )
}
function Tile({ title, icon: I, value, unit, comment, color }) {
  return (
    <div className="panel tile" style={{ '--accent': color }}>
      <span className="glyph">
        <I />
      </span>
      <div>
        <small>{title}</small>
        <div className="number">
          {value}
          <sub>{unit}</sub>
        </div>
        <small className="comment">{comment}</small>
      </div>
    </div>
  )
}
function Trend({ values, pred, dt }) {
  const n = values.length,
    points = values.concat(pred),
    top = Math.max(...points, 4) * 1.23
  const X = (i) =>
    28 +
    750 *
      (i < n ? (n < 2 ? 0 : i / (n - 1)) * (pred.length ? 0.44 : 1) : 0.44 + (0.56 * (i - n + 1)) / 5)
  const Y = (v) => 103 - (85 * v) / top
  const line = points.map((v, i) => X(i) + ',' + Y(v))
  return (
    <div className="panel trend">
      <div className="row">
        <h2>
          人数趋势 <small>人</small>
        </h2>
        <div className="keys">
          <span>图片实测</span>
          <span>趋势外推</span>
        </div>
      </div>
      {n < 2 ? (
        <div className="empty">单张图片不推算进出与趋势。请导入同一点位的等间隔图片。</div>
      ) : (
        <svg
          viewBox="0 0 810 130"
          className="chart"
          role="img"
          aria-label="区域人数及未来十分钟外推曲线"
        >
          <defs>
            <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#24e3d9" stopOpacity=".26" />
              <stop offset="1" stopColor="#24e3d9" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[22, 49, 76, 103].map((y) => (
            <path key={y} d={'M16 ' + y + 'H797'} stroke="#233a50" strokeDasharray="3 4" />
          ))}
          <polygon
            fill="url(#fill)"
            points={['28,103', ...line.slice(0, n), X(n - 1) + ',103'].join(' ')}
          />
          <polyline points={line.slice(0, n).join(' ')} fill="none" stroke="#28ddd4" strokeWidth="2.6" />
          <polyline
            points={line.slice(n - 1).join(' ')}
            fill="none"
            stroke="#ffa34d"
            strokeDasharray="6 5"
            strokeWidth="2.4"
          />
          {points.map((v, i) => {
            let future = i >= n
            if (n > 6 && i > 0 && i < n - 1 && (n > 14 || i % 3 !== 0)) return null
            const color = future ? '#ffab56' : '#57efe2'
            return (
              <g key={i} transform={'translate(' + X(i) + ',0)'} fill={color}>
                <circle cy={Y(v)} r="4" stroke="#0a1828" strokeWidth="1.5" />
                <text y={Y(v) - 10}>{v}</text>
                <text className="axis" y="122">
                  {future
                    ? '+' + (i - n + 1) * 2 + ' 分'
                    : i === n - 1
                      ? '当前'
                      : dt * (n - i - 1) + ' 秒前'}
                </text>
              </g>
            )
          })}
        </svg>
      )}
    </div>
  )
}
function paint(canvas, frame, cfg, view, draw, poly) {
  if (!canvas || !frame) return
  const { image, points, boxes } = frame
  const w = (canvas.width = 1280),
    h = (canvas.height = Math.round((w * image.height) / image.width)),
    c = canvas.getContext('2d')
  c.drawImage(image, 0, 0, w, h)
  if (view === '原图' && !draw) return
  const active = points.filter((p) => inside(p, cfg.area))
  function path(list) {
    c.beginPath()
    list.forEach(([x, y], i) => (i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h)))
  }
  function dot([x, y], color, r = 6) {
    c.beginPath()
    c.arc(x * w, y * h, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
    c.strokeStyle = '#0b2942'
    c.lineWidth = 2
    c.stroke()
  }
  if (!isFull(cfg.area)) {
    c.save()
    path(cfg.area)
    c.closePath()
    c.rect(0, 0, w, h)
    c.fillStyle = '#02122565'
    c.fill('evenodd')
    c.restore()
  }
  if (view === '热力图') {
    c.save()
    path(cfg.area)
    c.closePath()
    c.clip()
    heat(c, active, w, h)
    c.restore()
  }
  if (view === '检测框')
    boxes.forEach(({ rect: [x, y, a, b] }, i) => {
      c.strokeStyle = inside(points[i], cfg.area) ? '#1cfff0' : '#b7c1d388'
      c.lineWidth = 3
      c.strokeRect(x * w, y * h, a * w, b * h)
    })
  if (view === '落点' || view === '检测框') active.forEach((p) => dot(p, '#48ffe7', 7))
  function zone(list, color, close = true) {
    if (!list.length) return
    path(list)
    if (close) c.closePath()
    c.lineWidth = 4
    c.strokeStyle = color
    c.stroke()
    list.forEach((p) => dot(p, color, 7))
  }
  if (!isFull(cfg.area) && draw !== '统计区') zone(cfg.area, '#47fff0')
  if (draw !== '出入口线' && cfg.gate.length === 2) {
    zone(cfg.gate, '#ffb455', false)
    cfg.gate.forEach(([x, y], i) => {
      c.font = 'bold 23px sans-serif'
      c.fillStyle = '#ffc269'
      let l = Math.min(w - 39, x * w - 14),
        t = Math.max(0, y * h - 43)
      c.fillRect(l, t, 36, 32)
      c.fillStyle = '#2f2311'
      c.fillText(i ? 'B' : 'A', l + 9, t + 24)
    })
  }
  if (draw) zone(poly, '#fff', draw === '统计区' && poly.length >= 3)
}
function App() {
  const [frames, setFrames] = useState([]),
    [i, select] = useState(0),
    [demo, setDemo] = useState(true),
    [dt, interval] = useState(60),
    [place, rename] = useState('巴公房子 · 广场示意')
  const [cfg, config] = useState(preset),
    [draft, edit] = useState(preset),
    [mode, view] = useState('热力图'),
    [draw, pen] = useState(''),
    [poly, setPoly] = useState([])
  const [busy, progress] = useState('准备模型'),
    [error, warn] = useState(''),
    [play, roll] = useState(false),
    [popup, show] = useState(''),
    [pending, files] = useState([]),
    [seq, series] = useState(false)
  const [queue, save] = useState([]),
    [note, memo] = useState(''),
    [idx, pick] = useState(0),
    [flash, tell] = useState('')
  const canvas = useRef(),
    input = useRef(),
    msg = useRef(),
    form = useRef()
  const f = frames[i],
    n = frames.length,
    history = dt ? frames.slice(0, i + 1) : f ? [f] : []
  const values = history.map((v) => v.points.filter((p) => inside(p, cfg.area)).length),
    pred = forecast(values, dt),
    countNow = values.at(-1)
  const moves =
    history.length > 1
      ? crossing(
          history.map((g) => g.points),
          cfg.area,
          dt,
          cfg.gate,
        )
      : null
  const density = cfg.meters && f ? countNow / cfg.meters : null,
    lvl = density === null ? -1 : level(density, cfg.limits)
  const status = lvl < 0 ? '待标定' : names[lvl] + '色预警'
  const info = demo
    ? dt
      ? 'AI 合成 · 设定时标'
      : 'AI 合成 · 独立单图'
    : dt
      ? '本地图片 · 录入时标'
      : '本地图片 · 独立计数'
  const ready = !busy && !!f
  function toast(s) {
    tell(s)
    clearTimeout(msg.current)
    msg.current = setTimeout(() => tell(''), 2000)
  }
  function reset(c) {
    config(c)
    edit(c)
    pen('')
    setPoly([])
  }
  async function run(list, step = 60, start = 54000, title = '巴公房子 · 广场示意') {
    const denseExample = list?.[0] === '/crowd.png'
    const trial = !list || denseExample,
      source = list || [0, 1, 2, 3].map((j) => '/frame' + j + '.png')
    show('')
    roll(false)
    warn('')
    progress('正在读取')
    select(0)
    setFrames([])
    setDemo(trial)
    interval(step)
    rename(title)
    view('热力图')
    reset(
      denseExample
        ? {
            ...base,
            meters: 60,
            area: [
              [0.27, 0.51],
              [0.69, 0.56],
              [0.95, 0.97],
              [0.06, 0.97],
            ],
          }
        : trial
          ? preset
          : base,
    )
    try {
      const seen = new Set()
      for (const [j, x] of source.entries()) {
        progress('本机识别 ' + (j + 1) + ' / ' + source.length)
        const r = await count(x, (tile, all) => progress('密集人群分块复检 ' + tile + ' / ' + all))
        if (step && !trial) {
          const id = r.image.toDataURL('image/jpeg', 0.4)
          if (seen.has(id)) throw Error('检测到重复图片，已取消序列。请改用独立计数或移除重复帧。')
          seen.add(id)
        }
        const thumb = document.createElement('canvas')
        thumb.width = 200
        thumb.height = Math.max(1, Math.round((200 * r.image.height) / r.image.width))
        thumb.getContext('2d').drawImage(r.image, 0, 0, thumb.width, thumb.height)
        const entry = {
          ...r,
          thumb: thumb.toDataURL('image/jpeg', 0.82),
          time: step ? iso(start + j * step) : '单图 ' + (j + 1),
          name: trial ? '教学分镜 ' + (j + 1) : x.name,
        }
        setFrames((a) => a.concat(entry))
        select(j)
      }
    } catch (e) {
      select(0)
      setFrames([])
      warn(e.message || '图片解码失败，请重新选择')
    } finally {
      progress('')
      files([])
    }
  }
  useEffect(() => {
    run()
  }, [])
  useEffect(() => {
    const el = document.querySelector('.rail .active')
    if (el) {
      const rail = el.parentNode
      if (
        el.offsetLeft + el.offsetWidth > rail.scrollLeft + rail.clientWidth ||
        el.offsetLeft < rail.scrollLeft
      )
        rail.scrollLeft = el.offsetLeft
    }
  }, [i])
  useEffect(() => {
    paint(canvas.current, f, cfg, mode, draw, poly)
  }, [f, cfg, mode, draw, poly])
  useEffect(() => {
    if (!play) return
    const t = setInterval(() => select((v) => (v + 1) % n), 1350)
    return () => clearInterval(t)
  }, [play, n])
  function apply(c) {
    reset(c)
    if (!demo)
      try {
        localStorage.setItem('ja01_rules_v1', JSON.stringify(c))
      } catch {}
  }
  function submit(e) {
    e.preventDefault()
    const a = draft.limits.map(Number)
    if (!(Number(draft.meters) > 0 && a.every((v, k) => v > 0 && (!k || v > a[k - 1]))))
      return toast('请输入正面积和严格递增的三个阈值')
    apply({ ...draft, meters: Number(draft.meters), limits: a })
    toast('规则已保存，当前结果已重算')
  }
  function region(area) {
    apply({ ...cfg, area, meters: '' })
    toast('统计范围已变更，请核对实际面积')
  }
  function choose(k) {
    roll(false)
    pen(k)
    setPoly([])
    view('落点')
  }
  function click(e) {
    if (!draw) return
    let r = e.target.getBoundingClientRect()
    if (poly.length >= (draw === '出入口线' ? 2 : 18)) return
    setPoly([...poly, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]])
  }
  function finish() {
    if (draw === '统计区') {
      if (!validPoly(poly)) return toast('请依次点击至少三个点，不得交叉')
      region(poly)
    } else {
      if (poly.length !== 2 || Math.hypot(poly[0][0] - poly[1][0], poly[0][1] - poly[1][1]) < 0.03)
        return toast('请选择相隔一定距离的 A、B 两点')
      apply({ ...cfg, gate: poly })
    }
  }
  function read(e) {
    const items = Array.from(e.target.files).sort((a, b) =>
      a.name.localeCompare(b.name, 'zh-CN', { numeric: true }),
    )
    e.target.value = ''
    if (!items.length) return
    if (items.length > 36) return toast('单批最多 36 张')
    files(items)
    series(false)
    roll(false)
    show('导入本地图片')
  }
  function confirm(e) {
    e.preventDefault()
    const d = new FormData(e.target),
      [hh, mm, ss = 0] = String(d.get('time') || '00:00:00')
        .split(':')
        .map(Number),
      start = 3600 * hh + 60 * mm + ss,
      step = seq ? Number(d.get('step')) : 0
    if (start + (pending.length - 1) * step >= 86400) {
      const el = e.target.elements.namedItem('time')
      el.setCustomValidity('时间超过当日，请分日导入')
      el.reportValidity()
      return
    }
    run(pending, step, start, String(d.get('place')).trim() || '本地图片')
  }
  function open(k) {
    roll(false)
    show(k)
  }
  function review() {
    const item = {
      time: new Date().toLocaleString('zh-CN', { hour12: false }),
      source: info,
      place,
      frame: f.time,
      total: f.points.length,
      count: countNow,
      density: density?.toFixed(2) || '未标定',
      status,
      area: cfg.meters,
      limits: cfg.limits,
      gate: cfg.gate,
      zone: cfg.area,
      in: moves?.enter ?? null,
      out: moves?.exit ?? null,
      pred,
      photo: canvas.current.toDataURL('image/jpeg', 0.86),
      result: '待复核',
      note: '',
    }
    save([item, ...queue])
    memo('')
    pick(0)
    open('人工复核')
  }
  function record(result) {
    save(
      queue.map((q, j) =>
        j === idx ? { ...q, result, note, reviewed: new Date().toLocaleString('zh-CN') } : q,
      ),
    )
    toast('复核记录已更新')
  }
  const q = queue[idx]
  const frameTime = f?.time || '—'
  const keyColor = palette[lvl] || '#92a9be'
  return (
    <>
      <header>
        <div className="brand">
          <img src="/wave.svg" />
          江岸智巡
        </div>
        <b className="id">#01</b>
        <h1>大客流风险识别与预警</h1>
        <span className="spacer" />
        <span className="local">
          <ShieldCheck size={17} /> 本机离线
        </span>
        <Button icon={HelpCircle} onClick={() => open('使用说明')} title="使用说明" />
        <Button icon={ClipboardList} onClick={() => open('人工复核')}>
          复核记录 {queue.length}
        </Button>
        <Button
          icon={FolderOpen}
          className="primary"
          disabled={!!busy}
          onClick={() => input.current.click()}
        >
          导入图片
        </Button>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          ref={input}
          hidden
          onChange={read}
        />
      </header>
      <main>
        <div className="tiles">
          <Tile
            icon={Users}
            color="#3ce4d9"
            title="区域内人数"
            value={countNow ?? '—'}
            unit="人"
            comment={'全图检测 ' + (f?.points.length ?? '—') + ' 人'}
          />
          <Tile
            icon={ScanLine}
            color={keyColor}
            title="区域密度"
            value={density?.toFixed(2) ?? '—'}
            unit="人 / ㎡"
            comment={status}
          />
          <Tile
            icon={ArrowRightLeft}
            color="#68afff"
            title="累计进入 / 离开"
            value={moves ? moves.enter + ' / ' + moves.exit : '—'}
            unit="人次"
            comment={
              moves
                ? cfg.gate.length
                  ? '出入口线 · A→B 右侧为进'
                  : '区域边界 · 相邻帧估算'
                : '需要同点位连续图片'
            }
          />
          <Tile
            icon={TrendingUp}
            color="#b099ff"
            title="未来 10 分钟"
            value={pred.at(-1) ?? '—'}
            unit="人"
            comment={pred.length ? '趋势外推 · 非实测' : '需 ≥3 张且跨度 ≥30 秒'}
          />
        </div>
        <div className="layout">
          <div className="left">
            <section className="panel scene">
              <div className="row">
                <h2>客流分布</h2>
                <div className="tabs">
                  {['热力图', '落点', '检测框', '原图'].map((s) => (
                    <Button
                      disabled={!!draw}
                      key={s}
                      className={mode === s ? 'on' : ''}
                      onClick={() => view(s)}
                    >
                      {s}
                    </Button>
                  ))}
                </div>
                <Button
                  icon={Download}
                  disabled={!ready || !!draw}
                  title="保存当前图层"
                  onClick={() => canvas.current.toBlob((b) => download('客流分布.png', b, 'image/png'))}
                />
              </div>
              <div className="picture">
                <canvas
                  className={draw ? 'drawing' : ''}
                  ref={canvas}
                  onClick={click}
                  style={{ display: f ? 'block' : 'none' }}
                />
                <span className="float tag">
                  <MapPin size={14} />
                  {place}　{frameTime}
                </span>
                <span className="float example">{demo ? (dt?'AI 合成 / 设定时标':'AI 合成 / 单图') : f?.name}</span>
                {mode === '热力图' && (
                  <span className="float scale">
                    相对密度　低 <i /> 高
                  </span>
                )}
                {busy && <span className="curtain">{busy}</span>}
                {error && <span className="curtain">{error}</span>}
              </div>
              <div className="row toolbar">
                {draw ? (
                  <>
                    <small>
                      {draw === '统计区' ? '依次选择多边形顶点' : '依次选择 A、B 两点'} · {poly.length}{' '}
                      点
                    </small>
                    <Button icon={Undo} onClick={() => setPoly(poly.slice(0, -1))}>
                      撤销
                    </Button>
                    <Button onClick={() => pen('')}>取消</Button>
                    <Button className="primary" onClick={finish}>
                      保存区域
                    </Button>
                  </>
                ) : (
                  <>
                    <Button icon={Maximize} disabled={!ready} onClick={() => region(full)}>
                      全图统计
                    </Button>
                    {['统计区', '出入口线'].map((v, k) => (
                      <Button
                        icon={k ? ArrowRightLeft : PenTool}
                        disabled={!ready}
                        key={v}
                        onClick={() => choose(v)}
                      >
                        {v}
                      </Button>
                    ))}
                    {cfg.gate.length === 2 && (
                      <Button
                        title="移除出入口线，改用区域边界"
                        disabled={!ready}
                        onClick={() => apply({ ...cfg, gate: [] })}
                      >
                        清除线
                      </Button>
                    )}
                    <small className="elapsed">
                      {f?.denseTiles ? '密集补检 · ' + f.denseTiles + ' 块 · ' : ''}
                      {f ? '本机处理 ' + f.total + ' ms' : '等待分析'}
                    </small>
                  </>
                )}
              </div>
            </section>
            <Trend values={values} pred={pred} dt={dt} />
          </div>
          <aside>
            <section className="panel frames">
              <div className="row">
                <h2>{dt?"图片序列":"单图计数"}</h2>
                <small>
                  {n ? i + 1 : 0} / {n}
                </small>
                <Button
                  disabled={!!busy}
                  onClick={() => run(['/crowd.png'], 0, 0, '巴公房子 · 街区示意')}
                >
                  密集单图
                </Button>
                <Button disabled={!!busy} onClick={() => run()}>
                  分镜示例
                </Button>
              </div>
              <div className="rail">
                {frames.map((r, j) => (
                  <button
                    key={j}
                    disabled={!ready || !!draw}
                    className={i === j ? 'thumb active' : 'thumb'}
                    onClick={() => {
                      select(j)
                      roll(false)
                    }}
                    title={r.name}
                  >
                    <img src={r.thumb} />
                    <span>{r.time}</span>
                  </button>
                ))}
              </div>
              <div className="row meta">
                <small>
                  {info}
                  {dt ? ' · ' + dt + ' 秒/张' : ''}
                </small>
                <Button
                  icon={play ? Pause : Play}
                  disabled={n < 2 || !ready || !!draw}
                  onClick={() => roll(!play)}
                >
                  {play ? '暂停' : '回看'}
                </Button>
              </div>
            </section>
            <section className="panel rules">
              <div className="row">
                <h2>密度分级</h2>
                <strong className="badge" style={{ color: keyColor }}>
                  {status}
                </strong>
              </div>
              <form ref={form} onSubmit={submit}>
                <label className="row meter">
                  统计面积 <small>㎡</small>
                  <input
                    aria-label="统计面积"
                    type="number"
                    step="any"
                    required
                    min=".01"
                    max="1000000"
                    placeholder="请标定"
                    value={draft.meters}
                    onChange={(e) => edit({ ...draft, meters: e.target.value })}
                  />
                </label>
                <div className="rulebar">
                  <small>等级</small>
                  <small>触发下限 · 人 / ㎡</small>
                </div>
                {names.map((s, j) => (
                  <label
                    key={s}
                    className={'tier ' + (lvl === j ? 'selected' : '')}
                    style={{ '--accent': palette[j] }}
                  >
                    <span className="dot" />
                    {s}色{j === lvl && <small>当前</small>}
                    <span className="spacer" />
                    <small>≥</small>
                    <input
                      type="number"
                      aria-label={s + '色阈值'}
                      min=".001"
                      max="100000"
                      step="any"
                      required
                      disabled={!j}
                      value={j ? draft.limits[j - 1] : 0}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          limits: draft.limits.map((v, k) => (k === j - 1 ? e.target.value : v)),
                        })
                      }
                    />
                  </label>
                ))}
                <div className="actions">
                  <Button onClick={() => reset(demo && dt ? preset : base)} disabled={!!draw}>
                    重置
                  </Button>
                  {!demo && saved() && (
                    <Button disabled={!!draw} onClick={() => reset(saved())}>
                      读取上次
                    </Button>
                  )}
                  <button className="apply" disabled={!ready || !!draw}>
                    <Check size={15} />
                    保存设置
                  </button>
                </div>
              </form>
              <p>
                {f?.denseTiles ? '密集估算，远景与遮挡可能漏计。请核对检测框。' : ''}
                {demo ? '示例面积为教学设定。' : '换图默认为全图，请核对面积后再分级。'}
                修改区域或阈值后，按当前配置重算。
                {cfg.gate.length ? '进出按线段两侧估算。' : '未画线时按区域边界估算。'}
              </p>
              <Button
                icon={Flag}
                className="primary review"
                disabled={!ready || !!draw || play || queue.length >= 80}
                title="每次会话最多保留 80 条复核记录"
                onClick={review}
              >
                提交人工复核 <ArrowRight size={16} />
              </Button>
            </section>
          </aside>
        </div>
        <footer>
          <span>静态图片分析　/　不识别身份　/　仅作提示，须人工复核</span>
          <span>RT-DETR R18　·　ONNX Runtime　·　CPU</span>
        </footer>
      </main>
      {popup && (
        <Popup name={popup} close={() => show('')}>
          {popup === '导入本地图片' ? (
            <form className="importer" onSubmit={confirm}>
              <p>
                已选择 {pending.length} 张图片。按文件名自然排序，首张：{pending[0]?.name}
              </p>
              <label>
                点位名称
                <input name="place" maxLength={26} placeholder="本地图片" />
              </label>
              {pending.length > 1 && (
                <>
                  <label>
                    统计模式
                    <select value={seq ? 's' : 'i'} onChange={(e) => series(e.target.value === 's')}>
                      <option value="i">独立计数 · 不累计时间</option>
                      <option value="s">同点位等间隔序列</option>
                    </select>
                  </label>
                  {seq && (
                    <>
                      <label>
                        首张采集时间
                        <input
                          onInput={(e) => e.target.setCustomValidity('')}
                          type="time"
                          step="1"
                          name="time"
                          defaultValue="15:00:00"
                          required
                        />
                      </label>
                      <label>
                        间隔（秒）
                        <input
                          onInput={(e) => e.target.form.elements.namedItem('time').setCustomValidity('')}
                          type="number"
                          name="step"
                          min="1"
                          max="3600"
                          defaultValue="60"
                          required
                        />
                      </label>
                    </>
                  )}
                </>
              )}
              <label className="ensure">
                <input type="checkbox" required />
                仅使用有权使用的非监控图片，实拍人物已同意。
              </label>
              <button className="primary">在本机分析</button>
            </form>
          ) : popup === '人工复核' ? (
            <div className="reviewbody">
              {q ? (
                <>
                  <div className="row">
                    <select
                      aria-label="选择记录"
                      value={idx}
                      onChange={(e) => {
                        pick(+e.target.value)
                        memo(queue[+e.target.value].note)
                      }}
                    >
                      {queue.map((o, k) => (
                        <option key={k} value={k}>
                          {o.result} · {o.time} · {o.place}
                        </option>
                      ))}
                    </select>
                    <Button
                      icon={Download}
                      onClick={() =>
                        download('复核记录.json', JSON.stringify(queue, null, 2), 'application/json')
                      }
                    >
                      导出
                    </Button>
                  </div>
                  <img src={q.photo} />
                  <p>
                    {q.source}　{q.place} · {q.frame}
                    <br />
                    区域 {q.count} 人　密度 {q.density} {q.area ? '人/㎡' : ''}　{q.status}　进 / 出{' '}
                    {q.in ?? '—'} / {q.out ?? '—'}
                  </p>
                  <input
                    placeholder="复核备注"
                    maxLength="160"
                    value={note}
                    onChange={(e) => memo(e.target.value)}
                  />
                  <div className="row">
                    {['确认', '误报', '待复核'].map((v) => (
                      <Button className={q.result === v ? 'on' : ''} key={v} onClick={() => record(v)}>
                        {v}
                      </Button>
                    ))}
                    <small>{q.reviewed}</small>
                  </div>
                </>
              ) : (
                <p>暂无记录。请在分析页选择图片，点击「提交人工复核」。</p>
              )}
              <p>记录仅在本页内存中保留。刷新前可导出含截图的 JSON，请妥善保管。</p>
            </div>
          ) : (
            <div className="help">
              <h3>01　换图与标定</h3>
              <p>
                导入 JPEG、PNG 或 WebP，每张 ≤25
                MB。单张或独立图片仅计数。按「统计区」圈选多边形，再填对应地面面积，确认密度阈值后保存。检测框底边中心为计数依据。
              </p>
              <h3>02　方向与时序</h3>
              <p>
                同一点位按文件名排序，选择等间隔序列。A 到 B
                的右侧为进入方向，反向计离开。相邻图片只做临近位置匹配；遮挡、视角变化及采样稀疏会造成漏计或重复计数。
              </p>
              <h3>03　热力与预测</h3>
              <p>
                热力颜色表示本图局部相对密集程度，不等于实际面积密度。至少 3 张且跨度达到 30
                秒才按近期斜率外推 10 分钟；虚线不是未来实测。
              </p>
              <h3>04　人工复核</h3>
              <p>
                提示不自动定性或处置。点「提交人工复核」后由人员查看，手动记录判断。切换密集单图或分镜示例会恢复示例配置，不混入实拍统计。
              </p>
            </div>
          )}
        </Popup>
      )}
      {flash && <div className="toast">{flash}</div>}
    </>
  )
}
createRoot(document.querySelector('#app')).render(<App />)
