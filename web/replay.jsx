import { useState, useEffect, useMemo, useRef } from 'react'
import {
  Activity,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Layers3,
  Users,
  CarFront,
  BriefcaseBusiness,
  Timer,
  RotateCcw,
  Repeat2,
  ScanLine,
  Focus,
  Info,
} from 'lucide-react'
import { City } from './dashboard'
import { api } from './media.mjs'
import { Btn, Picture, Select, Caption, Modal } from './ui'
import { colors, labels, family, measure, replayImage, playlist, summarize } from './replay-data.mjs'
import { pad } from './records.mjs'

const glyphs = [Users, CarFront, BriefcaseBusiness]
const fmt = (n) => String(n).padStart(3, '0')
const theme = (i) => colors[i] || '#95b6cf'
const sourceName = (r) => (r.source === 'ai' ? 'AI 合成' : 'COCO')
const sampleName = (r) => sourceName(r) + ' · ' + (r.source === 'ai' ? r.id : Number(r.id))
const describe = (r) =>
  r.top < 0
    ? '未检出三类目标'
    : labels[r.top] + ' ' + r.totals[r.top] + (r.top === 0 ? ' 人' : r.top === 1 ? ' 辆' : ' 件')
const formatTime = (ms) => ms + ' ms'

function useImage(r) {
  const [loaded, set] = useState(null)
  useEffect(() => {
    let active = true
    replayImage(r)
      .then((img) => {
        if (active) set({ img, id: r.id })
      })
      .catch(() => {
        if (active) set({ error: true, id: r.id })
      })
    return () => {
      active = false
    }
  }, [r.id])
  return loaded?.id === r.id ? loaded : null
}
function Thumb({ r }) {
  const source = useImage(r)
  return source?.img ? <Picture src={source.img} alt={sampleName(r)} /> : <span className="picture" />
}

function Stats({ history }) {
  const tail = history.slice(-12)
  const nums = [
    history.length,
    ...labels.map((_, i) => history.reduce((a, r) => a + r.totals[i], 0)),
    history.at(-1).ms,
  ]
  return (
    <div className="overview rx-stats">
      {['回放进度', '累计行人框', '累计车辆框', '累计箱包框', '单图耗时'].map((text, i) => {
        const I = [Layers3, ...glyphs, Timer][i]
        const values = tail.map((r) => (i === 0 ? r.pos + 1 : i === 4 ? r.ms : r.totals[i - 1]))
        const max = Math.max(1, ...values)
        return (
          <div key={text} className="kpi" style={{ '--tone': ['#6fcbff', ...colors, '#75c6ff'][i] }}>
            <i>
              <I />
            </i>
            <div>
              <small>{text}</small>
              <strong key={nums[i]}>
                {pad(nums[i])}
                <em>{i === 0 ? '张' : i === 4 ? 'ms' : ''}</em>
              </strong>
            </div>
            <div className="bars" title="最近 12 张 · 每柱对应一张样本">
              {values.map((n, j) => (
                <b
                  key={j}
                  style={{ height: 3 + (27 * n) / max }}
                  title={'第 ' + (tail[j].pos + 1) + ' 张 · ' + n}
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Trend({ recent, jump }) {
  const [latency, toggle] = useState(false)
  const lines = latency
    ? [recent.map((r) => r.ms)]
    : labels.map((_, i) => recent.map((r) => r.totals[i]))
  const max = Math.max(0, ...lines.flat())
  const compressed = !latency && max > 40
  const x = (i) => (recent.length === 1 ? 590 : 10 + (580 * i) / (recent.length - 1))
  const y = (n) => 82 - 74 * (compressed ? Math.sqrt(n / max) : n / Math.max(max, 1))
  return (
    <section className="pane rx-trend">
      <div className="line">
        <h3>
          <Activity size={16} />
          最近 {recent.length} 张
        </h3>
        <div className="switch">
          {['检出框', '耗时'].map((s, i) => (
            <button key={s} className={latency === !!i ? 'on' : ''} onClick={() => toggle(!!i)}>
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="rx-graph">
        <svg viewBox="0 0 600 88" preserveAspectRatio="none" aria-label="按回放顺序逐图统计">
          {[8, 45, 82].map((y) => (
            <line key={y} x1="0" x2="600" y1={y} y2={y} stroke="#213d53" strokeDasharray="4 5" />
          ))}
          {lines.map((ns, i) => {
            const color = latency ? '#75c6ff' : colors[i]
            const points = ns.map((n, j) => x(j) + ',' + y(n)).join(' ')
            return (
              <g key={i}>
                <defs>
                  <linearGradient id={'rxg' + i} x1="0" x2="0" y1="0" y2="1">
                    <stop stopColor={color} stopOpacity=".28" />
                    <stop offset="1" stopColor={color} stopOpacity="0" />
                  </linearGradient>
                </defs>
                <polygon points={x(0) + ',82 ' + points + ' 590,82'} fill={'url(#rxg' + i + ')'} />
                <polyline
                  points={points}
                  stroke={color}
                  strokeWidth="1.8"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
                <circle cx="590" cy={y(ns.at(-1))} r="3.4" fill={color} />
              </g>
            )
          })}
        </svg>
        {recent.map((r, i) => (
          <button
            type="button"
            aria-label={'查看第 ' + (r.pos + 1) + ' 张'}
            key={r.id}
            style={{ left: x(i) / 6 + '%' }}
            onClick={() => jump(r.pos)}
          >
            <span>
              {'#' + fmt(r.pos + 1)}　{latency ? formatTime(r.ms) : r.totals.join(' / ')}
            </span>
          </button>
        ))}
      </div>
      <div className="line rx-legend">
        <small>
          峰值 {max}
          {latency ? ' ms' : compressed ? ' 框 · 平方根刻度' : ' 框'}
        </small>
        {latency ? (
          <small>本机推理 · 毫秒</small>
        ) : (
          labels.map((s, i) => (
            <small key={s} style={{ color: colors[i] }}>
              ● {s}
            </small>
          ))
        )}
      </div>
    </section>
  )
}

function Review({ r, pause, view, setView, dates, tell }) {
  const src = useImage(r)
  const [result, set] = useState(null),
    [busy, pending] = useState(false)
  const show = result || r
  const overlay = useMemo(
    () =>
      view === 0
        ? {
            boxes: show.boxes.map((b) => ({ rect: b.rect, color: colors[family(b)] })),
            thin: show.boxes.length > 35,
          }
        : view === 1
          ? {
              points: show.boxes
                .filter((b) => family(b) === 0)
                .map(({ rect: [x, y, w, h] }) => [x + w / 2, Math.min(1, y + h)]),
              showHeat: true,
            }
          : null,
    [show, view],
  )
  async function verify() {
    pause()
    pending(true)
    try {
      set(summarize(await measure(r, src.img)))
      setView(0)
    } catch (e) {
      tell('复测失败：' + e.message)
    } finally {
      pending(false)
    }
  }
  return (
    <section className="rx-review pane">
      <Caption
        extra={
          <div className="switch">
            {['标框', '热力', '原图'].map((label, i) => (
              <button
                key={label}
                className={view === i ? 'on' : ''}
                onClick={() => {
                  setView(i)
                  pause()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        }
      >
        单图核验
      </Caption>
      <div className="rx-card">
        <div
          className="rx-preview"
          onClickCapture={(e) => {
            if (e.target.closest('button')) pause()
          }}
        >
          {src?.img ? (
            <Picture alt={sampleName(r)} src={src.img} overlay={overlay} zoom fit="contain">
              <span className="image-time">
                {result ? '重新实测' : sourceName(r)}　#{fmt(r.pos + 1)}
              </span>
            </Picture>
          ) : (
            <div className="empty">{src?.error ? '样本缺失或校验失败' : '加载图片…'}</div>
          )}
        </div>
        <div className="line rx-origin">
          <strong>{sampleName(r)}</strong>
          <b>{formatTime(show.ms)}</b>
        </div>
        <div className="line rx-model">
          <small>
            检测模式 #{pad(r.mode)} · {r.model}
          </small>
          <small>{result ? '本次复测' : dates[r.source]?.slice(0, 10)}</small>
        </div>
        <div className="rx-summary">
          {labels.map((s, i) => {
            const I = glyphs[i],
              n = show.totals[i]
            return (
              <div key={s} style={{ '--tone': colors[i] }}>
                <I size={16} />
                {s}
                <span>
                  <b style={{ width: (100 * n) / (show.boxes.length || 1) + '%' }} />
                </span>
                <strong>{pad(n)}</strong>
              </div>
            )
          })}
        </div>
        <small className="rx-help">
          {result
            ? '原记录 ' + r.totals.join(' / ') + ' · ' + r.ms + ' ms，复测不改写回放'
            : view === 1
              ? '热力图只表示当前图的行人相对分布。'
              : '单图检出框占比 · 只计行人、车辆与箱包'}
        </small>
        <div className="rx-review-actions">
          <Btn icon={ScanLine} className="primary" disabled={busy || !src?.img} onClick={verify}>
            {busy ? '本机推理中…' : '本机复测本图'}
          </Btn>
          {result && <Btn onClick={() => set(null)}>看原记录</Btn>}
        </div>
      </div>
    </section>
  )
}

function Player({ pack, blocked, tell }) {
  const [source, setSource] = useState('all'),
    [group, setGroup] = useState('all')
  const [playing, run] = useState(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [speed, rate] = useState(1),
    [loop, repeat] = useState(true),
    [view, setView] = useState(0)
  const [info, explain] = useState(false)
  const [visible, visibleSet] = useState(!document.hidden)
  const all = useMemo(() => playlist(pack.ai, pack.coco), [pack])
  const rows = useMemo(
    () =>
      all
        .filter(
          (r) =>
            (source === 'all' || r.source === source) &&
            (group === 'all' || (group === 'none' ? r.top === -1 : r.totals[+group] > 0)),
        )
        .map((r, pos) => ({
          ...r,
          pos,
          icon: glyphs[r.top] || Focus,
          tone: theme(r.top),
          summary: describe(r),
        })),
    [all, source, group],
  )
  // Start with a visible inspection window; every cumulative value is a sum over a real prefix.
  const [pos, seek] = useState(() =>
    Math.max(
      0,
      rows.findIndex((r) => r.id === 'crowd'),
    ),
  )
  const active = playing && visible && !info && !blocked && rows.length > 1
  const list = useRef()
  function jump(i) {
    run(false)
    seek(Math.max(0, Math.min(rows.length - 1, i)))
  }
  function changeFilter(fn, val) {
    fn(val)
    seek(0)
  }
  useEffect(() => {
    const update = () => visibleSet(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => {
      if (pos < rows.length - 1) seek(pos + 1)
      else if (loop) seek(0)
      else run(false)
    }, 2800 / speed)
    return () => clearTimeout(timer)
  }, [active, pos, speed, loop, rows])
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
    const next = rows[pos + 1]
    if (next) replayImage(next).catch(() => {})
  }, [pos, rows])
  const history = rows.slice(0, pos + 1),
    recent = history.slice(-24),
    r = rows[pos]
  const trail = recent.slice().reverse()
  const jumpRow = (row) => jump(row.pos)
  const filters = (
    <div className="filters">
      <Select
        aria-label="样本来源"
        value={source}
        onChange={(e) => changeFilter(setSource, e.target.value)}
        options={[
          ['all', '全部 · ' + all.length],
          ['ai', 'AI · ' + pack.ai.length],
          ...(pack.coco.length ? [['coco', 'COCO · ' + pack.coco.length]] : []),
        ]}
      />
      <Select
        aria-label="检出类别"
        value={group}
        onChange={(e) => changeFilter(setGroup, e.target.value)}
        options={[['all', '全部类别'], ...labels.map((s, i) => [i, s]), ['none', '三类均无']]}
      />
    </div>
  )
  if (!r)
    return (
      <section className="pane">
        <Caption>样本筛选</Caption>
        {filters}
        <div className="empty">没有匹配的样本，请切换筛选条件。</div>
      </section>
    )
  return (
    <div className="board replay">
      <Stats history={history} />
      <div className="triad">
        <section className="pane feed rx-feed">
          <Caption
            extra={
              <span className={'rx-badge ' + (active ? 'running' : '')}>
                <i />
                {active ? '回放中' : '已暂停'}
              </span>
            }
          >
            样本序列
          </Caption>
          {filters}
          <div className="scroller" ref={list} onWheel={() => run(false)} onTouchMove={() => run(false)}>
            {trail.map((row) => (
              <button
                key={row.id}
                className={'event ' + (row === r ? 'active' : '')}
                style={{ '--tone': row.tone }}
                onClick={() => jumpRow(row)}
              >
                <Thumb r={row} />
                <div className="eventtext">
                  <div className="line">
                    <strong>{row.place}</strong>
                    <b>{describe(row)}</b>
                  </div>
                  <div className="line">
                    <span>
                      #{fmt(row.pos + 1)} · {sourceName(row)}
                    </span>
                    <time>{formatTime(row.ms)}</time>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <div className="feedfoot">
            <span>最近 {trail.length} 张 · 点选暂停</span>
            <button className="link" onClick={() => explain(true)}>
              <Info size={14} />
              来源
            </button>
          </div>
        </section>
        <div className="rx-center">
          <City rows={trail} selected={r} pick={jumpRow} replay playing={active} />
          <Trend recent={recent} jump={jump} />
        </div>
        <Review
          key={r.id}
          r={r}
          view={view}
          setView={setView}
          dates={pack.dates}
          tell={tell}
          pause={() => run(false)}
        />
      </div>
      <section className="pane rx-controls">
        {active && (
          <span
            key={r.id + ':' + speed}
            className="rx-tick"
            aria-hidden="true"
            style={{ animationDuration: 2800 / speed + 'ms' }}
          />
        )}
        <Btn icon={RotateCcw} title="回到首张" onClick={() => jump(0)} />
        <Btn icon={SkipBack} title="上一张" disabled={!pos} onClick={() => jump(pos - 1)} />
        <Btn
          icon={playing ? Pause : Play}
          className="primary"
          onClick={() => {
            if (!playing && pos === rows.length - 1) seek(0)
            run(!playing)
          }}
        >
          {playing ? '暂停' : '播放'}
        </Btn>
        <Btn
          icon={SkipForward}
          title="下一张"
          disabled={pos === rows.length - 1}
          onClick={() => jump(pos + 1)}
        />
        <span className="mono rx-count">
          <b>{fmt(pos + 1)}</b> / {fmt(rows.length)}
        </span>
        <input
          aria-label="回放进度"
          type="range"
          min="1"
          max={rows.length}
          value={pos + 1}
          onChange={(e) => jump(+e.target.value - 1)}
        />
        <Select
          aria-label="播放速度"
          value={speed}
          options={[0.5, 1, 2, 4].map((v) => [v, v + '×'])}
          onChange={(e) => rate(+e.target.value)}
        />
        <Btn
          icon={Repeat2}
          title="循环播放"
          aria-pressed={loop}
          className={loop ? 'active' : ''}
          onClick={() => repeat(!loop)}
        />
      </section>
      {info && (
        <Modal title="回放来源与统计口径" close={() => explain(false)}>
          <div className="form">
            <h3>本机实测 · {all.length} 张独立图片</h3>
            <p>
              AI 合成 {pack.ai.length} 张，COCO 2017 验证集 {pack.coco.length}{' '}
              张。这里只回放已保存的模型输出，不是实时监控。未标注的合成图不参与精度统计。
            </p>
            <p>
              按样本顺序轮换分配示意点位，与图片拍摄地点无关。进度条表示样本序号，不是时间轴。数字为当前筛选范围从首张到当前位置的逐图检出框之和，不代表独立人数。循环后重新统计。
            </p>
            <p>
              车辆含机动车、自行车；箱包含背包、手提包和行李箱。#01 或 #02
              检测模式仅用于获取框。耗时为本机推理接口记录，不含回放等待。复测只处理当前图，不新增事件或写入日报。
            </p>
            <h3>{sampleName(r)}</h3>
            <p>
              {r.source === 'ai'
                ? 'ImageGen 合成图片'
                : 'COCO · ' + r.license + ' · 原图来源 ' + r.credit}
            </p>
            <p>测试批次开始于 {new Date(pack.dates[r.source]).toLocaleString('zh-CN')}</p>
          </div>
        </Modal>
      )}
    </div>
  )
}
export default function Replay(props) {
  const [pack, set] = useState(null)
  useEffect(() => {
    let active = true
    api('replay')
      .then((p) => {
        if (active) set(p)
      })
      .catch(() => {
        if (active) set(false)
      })
    return () => {
      active = false
    }
  }, [])
  return pack ? (
    <Player pack={pack} {...props} />
  ) : (
    <div className="empty">
      {pack === false ? '无法读取本机回放样本，请检查服务和实测文件。' : '正在加载本机实测结果…'}
    </div>
  )
}
