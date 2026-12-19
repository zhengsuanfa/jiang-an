import { useState, useRef, useEffect, useMemo } from 'react'
import {
  MapPin,
  Layers3,
  Plus,
  Minus,
  LocateFixed,
  ArrowUpRight,
  ClipboardCheck,
  History,
  AlarmClock,
  Check,
  CheckCheck,
  X,
  ArrowLeft,
  ArrowRight,
  ChartNoAxesCombined,
  ClipboardList,
  FileDown,
  Scan,
  Undo2,
  Send,
  ChevronRight,
  Clock,
  Printer,
  Inbox,
  SlidersHorizontal,
  Focus,
  ChevronDown,
  ChevronLeft,
  CircleDot,
  BookCheck,
  Map,
  Eye,
  ChevronsUpDown,
} from 'lucide-react'
import { Tag, Picture, Caption, Select, Btn, icons, Modal } from './ui'
import {
  names,
  states,
  counts,
  pad,
  markers,
  dayReport,
  csv,
  stamp,
  reportStats,
  templateNarrative,
} from './records.mjs'

import { download, api, localOnlyText } from './media.mjs'
const filters = [['all', '全部来源'], ...names.slice(1).map((s, i) => [i + 1, pad(i + 1) + ' ' + s])]
const statusOptions = [['all', '全部状态'], ...states.map((s, i) => [i, s])]
const grades = ['#ffad53', '#48cdff', '#48e6bc', '#95a8c1']
function Pulse({ color }) {
  const ref = useRef()
  useEffect(() => {
    let mounted = true,
      clean
    import('./radar.js')
      .then((mod) => {
        if (mounted) clean = mod.attach(ref.current, color)
      })
      .catch(() => {})
    return () => {
      mounted = false
      clean?.()
    }
  }, [color])
  return <span ref={ref} className="beacon" />
}
function Overview({ rows, status, setStatus }) {
  let stats = counts(rows)
  return (
    <div className="overview">
      {['提示总数', ...states].map((label, i) => {
        const I = [Layers3, AlarmClock, Clock, ClipboardCheck, Scan][i]
        const v = i ? stats[i - 1] : rows.length
        const key = i ? String(i - 1) : 'all'
        return (
          <button
            key={label}
            onClick={() => setStatus(status === key ? 'all' : key)}
            style={{ '--tone': i ? grades[i - 1] : '#67e8ff' }}
            className={'kpi ' + (status === key ? 'chosen' : '')}
          >
            <i>
              <I />
            </i>
            <div>
              <small>{label}</small>
              <strong key={v}>{pad(v)}</strong>
            </div>
            <div className="bars" title="按时段统计，每 2 小时一格" aria-hidden>
              {Array.from({ length: 12 }, (_, b) => {
                const count = rows.filter(
                  (r) => (!i || r.s === i - 1) && Math.floor(+r.date.slice(11, 13) / 2) === b,
                ).length
                return (
                  <b
                    key={b}
                    style={{ height: 3 + Math.round(28 * Math.sqrt(count / Math.max(1, v))) }}
                  />
                )
              })}
            </div>
          </button>
        )
      })}
    </div>
  )
}
export function City({ rows, selected, pick, replay = false, playing = false }) {
  const [view, setView] = useState([1, 0, 0]),
    [labels, setLabels] = useState(true),
    [flat, setFlat] = useState(false),
    [three, setThree] = useState(true)
  const overlay = useRef(),
    model = useRef()
  useEffect(() => {
    if (!three) return
    let disposed = false
    import('./city.js')
      .then(({ mount }) => {
        if (!disposed) model.current = mount(overlay.current)
      })
      .catch(() => {
        if (!disposed) setThree(false)
      })
    return () => {
      disposed = true
      model.current?.dispose()
      model.current = null
    }
  }, [three])
  const [z, dx, dy] = view,
    drag = useRef(),
    viewEl = useRef()
  const visible = [...new Set(rows.map((r) => r.slot || r.m))].map(
    (m) =>
      rows.find((r) => r.id === selected?.id && (r.slot || r.m) === m) ||
      rows.find((r) => (r.slot || r.m) === m),
  )
  function clamp(v, k) {
    return Math.sign(v) * Math.min(Math.abs(v), 50 * (k - 1))
  }
  function zoom(to) {
    let k = Math.min(2.5, Math.max(1, to))
    setView([k, clamp(dx, k), clamp(dy, k)])
  }
  useEffect(() => {
    if (replay) return
    setView([1, 0, 0])
    model.current?.reset()
  }, [selected?.id, three])
  return (
    <section className={'city pane ' + (flat ? 'flat' : '')} ref={viewEl}>
      <div
        className="viewport"
        onPointerDown={(e) => {
          if (z <= 1 || e.target.closest('button')) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = [e.clientX, e.clientY, dx, dy]
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerMove={(e) => {
          if (!drag.current) return
          let [x, y, a, b] = drag.current
          setView([
            z,
            clamp(a + ((e.clientX - x) * 100) / e.currentTarget.clientWidth, z),
            clamp(b + ((e.clientY - y) * 100) / e.currentTarget.clientHeight, z),
          ])
        }}
        style={{ touchAction: z > 1 ? 'none' : 'pan-y' }}
      >
        <div
          key={String(three)}
          ref={overlay}
          data-sweep={replay && playing ? 'on' : 'off'}
          className={three ? 'moving model' : 'moving'}
          style={{ transform: 'translate(' + dx + '%,' + dy + '%) scale(' + z + ')' }}
        >
          {!three && <div className="aerial" />}
          {flat && <Plan />}
          {visible.map((row) => {
            let on = row.id === selected?.id,
              [x, y] = markers[row.slot || row.m],
              I = row.icon || icons[row.m],
              tone = replay ? row.tone : grades[row.s]
            return (
              <button
                key={replay ? row.slot : row.id}
                data-slot={row.slot || row.m}
                className={'marker ' + (on ? 'selected' : '')}
                aria-label={'定位 ' + row.id + ' ' + row.place}
                onClick={() => pick(row)}
                style={{
                  left: x + '%',
                  top: y + '%',
                  transform: 'scale(' + 1 / z + ')',
                  '--tone': tone,
                }}
              >
                {on && (replay ? <span className="beacon rx-pulse" /> : <Pulse color={tone} />)}
                <i>
                  <I size={on ? 20 : 15} />
                </i>
                {on && !replay ? (
                  <div
                    className={
                      'map-callout ' +
                      (x < 25 ? 'east' : x > 70 ? 'west' : '') +
                      (y < 40 ? ' below' : '')
                    }
                  >
                    <strong>{row.place}</strong>
                    <small>
                      {names[row.m]} <b>{row.capture?.slice(0, 5) || row.date.slice(11, 16)}</b>
                    </small>
                  </div>
                ) : (
                  labels && <span className="pname">{row.place}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>
      <div className="maphead">
        <span>
          <Map size={16} />
          {replay ? '样本点位分布' : '街区态势'}
        </span>
        <div className="switch">
          <button
            className={three ? 'on' : ''}
            onClick={() => {
              setThree(true)
              setFlat(false)
            }}
          >
            3D
          </button>
          <button
            className={!flat && !three ? 'on' : ''}
            onClick={() => {
              setThree(false)
              setFlat(false)
            }}
          >
            鸟瞰
          </button>
          <button
            className={flat ? 'on' : ''}
            onClick={() => {
              setFlat(true)
              setThree(false)
            }}
          >
            平面
          </button>
        </div>
      </div>
      <div className="mtools">
        <Btn icon={Focus} title="点位名称" onClick={() => setLabels(!labels)} />
        <Btn
          icon={Plus}
          title="放大地图"
          disabled={!three && z >= 2.5}
          onClick={() => (three ? model.current?.zoom(0.25) : zoom(z + 0.3))}
        />
        <Btn
          icon={Minus}
          title="缩小地图"
          disabled={!three && z <= 1}
          onClick={() => (three ? model.current?.zoom(-0.25) : zoom(z - 0.3))}
        />
        <Btn
          icon={LocateFixed}
          title="复位"
          onClick={() => {
            model.current?.reset()
            setView([1, 0, 0])
          }}
        />
      </div>
      <div className="mapfoot">
        <span>
          {replay ? (
            <strong className="rx-location" style={{ '--tone': selected.tone }}>
              {selected.place}　{selected.summary}
            </strong>
          ) : (
            <>
              <span className="live" /> {visible.length} 个示意点位
            </>
          )}
        </span>
        <small>
          {replay
            ? visible.length + ' 个示意点位 · 非拍摄地'
            : three
              ? '拖动旋转 · 非实测模型'
              : '合成示意 · 非实测坐标'}
        </small>
      </div>
    </section>
  )
}
export function Plan() {
  return <div className="plan" aria-hidden="true" />
}
function Inspector({ row: r, update, openTool, back }) {
  const [proof, show] = useState(false),
    [note, write] = useState(''),
    [busy, setBusy] = useState(false)
  const box = useRef()
  useEffect(() => {
    // Bring the most recent note into view from its first line, even on a short display.
    const history = box.current
    if (history?.lastElementChild) history.scrollTop = history.lastElementChild.offsetTop
  }, [r.rev])
  async function act(action) {
    setBusy(true)
    try {
      if (await update(r, action, note)) write('')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="pane inspector">
      <Caption extra={<span className="mono ref">{r.id}</span>}>
        <button className="back mobile" onClick={back}>
          <ArrowLeft size={18} />
        </button>
        人工复核
      </Caption>
      <div className="inspect-body">
        <div className="evidence">
          <Picture alt={r.place + ' · ' + names[r.m]} src={r.pic} zoom fit="contain">
            <span className="image-time">
              {r.capture ? (r.demo ? '设定 ' : '采集 ') + r.capture : '入库 ' + r.date.slice(11)}
            </span>
          </Picture>
          <div className="line title-line">
            <strong>{names[r.m]}</strong>
            <Tag s={r.s} />
          </div>
          <div className="line subtle">
            <span>
              <MapPin />
              {r.place}
            </span>
            <button className="link" onClick={() => openTool(r.m)}>
              来源模块 {pad(r.m)} <ArrowUpRight size={14} />
            </button>
          </div>
          <p className="desc">{r.info}</p>
          {r.series?.length > 1 && (
            <div className="spark">
              <small>
                人数变化 · {r.series[0]} → {r.series.at(-1)} 人
              </small>
              <svg viewBox="0 0 240 48" preserveAspectRatio="none">
                <polyline
                  fill="none"
                  stroke="#38d7df"
                  strokeWidth="2"
                  points={r.series
                    .map((n, i) =>
                      [(i * 240) / (r.series.length - 1), 45 - (n * 41) / Math.max(1, ...r.series)].join(
                        ',',
                      ),
                    )
                    .join(' ')}
                />
              </svg>
            </div>
          )}
          {r.evidence?.length > 0 && (
            <button className="link" onClick={() => show(true)}>
              {r.m === 6 ? '查看局部放大' : '查看时序证据'} · {r.evidence.length} 张附图{' '}
              <ChevronRight size={14} />
            </button>
          )}
          {proof && (
            <Modal
              title={r.id + (r.m === 6 ? ' · 局部放大' : ' · 时序证据')}
              big
              close={() => show(false)}
            >
              <div className="proof">
                {r.evidence.map((v) => (
                  <div key={v.pic}>
                    <Picture src={v.pic} fit="contain" alt={v.time} zoom />
                    <small>
                      {v.offset === 0
                        ? '候选局部'
                        : (v.offset < 0 ? '前' : '后') + Math.abs(v.offset) + ' 张'}{' '}
                      · {v.time}
                    </small>
                  </div>
                ))}
              </div>
            </Modal>
          )}
        </div>
        <div className="acts">
          {r.s < 2 ? (
            <>
              <Btn
                disabled={busy || r.s !== 0}
                icon={Check}
                className={r.s === 0 ? 'primary' : ''}
                onClick={() => act('confirm')}
              >
                确认
              </Btn>
              <Btn icon={X} disabled={busy || r.s !== 0} onClick={() => act('reject')}>
                误报
              </Btn>
              <Btn
                icon={CheckCheck}
                title={r.s === 0 ? '请先确认后处置' : '完成人工处置'}
                className={r.s === 1 ? 'primary' : ''}
                disabled={busy || r.s !== 1}
                onClick={() => act('close')}
              >
                已处置
              </Btn>
            </>
          ) : (
            <Btn icon={Undo2} disabled={busy} onClick={() => act('reopen')}>
              重新复核
            </Btn>
          )}
        </div>
        <div className="logtitle">
          <History size={16} />
          处置记录 <small>{r.log.length}</small>
        </div>
        <div className="history" ref={box}>
          {r.log.map((l, i) => (
            <div key={i}>
              <time title={l.date}>{l.date.slice(11)}</time>
              <span>{l.by}</span>
              <b>{l.msg}</b>
            </div>
          ))}
        </div>
        <form
          className="notes"
          onSubmit={(e) => {
            e.preventDefault()
            act('note')
          }}
        >
          <input
            maxLength={400}
            placeholder="填写复核备注…"
            aria-label="备注"
            value={note}
            onChange={(e) => write(e.target.value)}
          />
          <Btn title="保存备注" disabled={busy || !note.trim()} icon={Send}>
            保存
          </Btn>
        </form>
      </div>
    </section>
  )
}
export function Board({
  live,
  rows,
  update,
  openTool,
  selection,
  setSelection,
  detail,
  setDetail,
  showSamples,
}) {
  const [source, setSource] = useState('all'),
    [status, setStatus] = useState('all'),
    [reverse, setReverse] = useState(false)
  const shown = rows.filter(
    (r) => (source === 'all' || r.m === +source) && (status === 'all' || +status === r.s),
  )
  if (reverse) shown.reverse()
  const current = shown.find((r) => r.id === selection) || shown[0]
  function pick(r) {
    setSelection(r.id)
    setDetail(true)
    if (window.innerWidth <= 760) window.scrollTo(0, 0)
  }
  const list = useRef()
  useEffect(() => {
    const item = list.current?.querySelector('.active')
    if (item && list.current.clientHeight) {
      const b = item.offsetTop - list.current.offsetTop
      if (
        b < list.current.scrollTop ||
        b + item.offsetHeight > list.current.scrollTop + list.current.clientHeight
      )
        list.current.scrollTop = b
    }
  }, [current?.id])
  return (
    <div className={'board ' + (detail && current ? 'detailed' : '')}>
      <Overview
        rows={rows}
        status={status}
        setStatus={(v) => {
          setStatus(v)
          setDetail(false)
        }}
      />
      <div className="triad">
        <section className="pane feed">
          <Caption
            extra={
              <button title="切换排序" className="link subtle" onClick={() => setReverse(!reverse)}>
                {reverse ? '最早优先' : '最新优先'} <ChevronsUpDown size={14} />
              </button>
            }
          >
            提示列表 <small>{shown.length}</small>
          </Caption>
          <div className="filters">
            <Select
              aria-label="来源"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              options={filters}
            />
            <Select
              aria-label="状态"
              options={statusOptions}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            />
          </div>
          <div className="scroller" ref={list}>
            {shown.map((r) => (
              <button
                key={r.id}
                style={{ '--tone': grades[r.s] }}
                className={'event ' + (r === current ? 'active' : '')}
                onClick={() => pick(r)}
              >
                <Picture src={r.pic} alt={r.place} />
                <div className="eventtext">
                  <div className="line">
                    <strong>{names[r.m]}</strong>
                    <Tag s={r.s} />
                  </div>
                  <div className="line">
                    <span className="loc">{r.place}</span>
                    <time title={'入库 ' + r.date}>
                      {r.capture?.slice(0, 5) || r.date.slice(11, 16)}
                    </time>
                  </div>
                </div>
              </button>
            ))}
            {!shown.length &&
              (rows.length ? (
                <Empty text="暂无匹配的提示" />
              ) : (
                <Launch open={openTool} showSamples={showSamples} />
              ))}
          </div>
          <div className="feedfoot">
            共 {shown.length} 条提示 <span>{current ? current.id : '—'}</span>
          </div>
        </section>
        <City rows={shown} selected={current} pick={pick} />
        {current ? (
          <Inspector
            key={current.id}
            row={current}
            back={() => setDetail(false)}
            update={update}
            openTool={openTool}
          />
        ) : (
          <section className="pane health">
            <Caption extra={<small>{live.connected ? '回环连接' : '重连中'}</small>}>本机推理</Caption>
            <div className="telemetry">
              <div className="line">
                <span>
                  <i className="live" /> {live.connected && live.ready ? '引擎就绪' : '等待引擎'}
                </span>
                <small>仅统计本次服务</small>
              </div>
              <div className="metrics">
                {[
                  ['已处理', live.done],
                  ['进行中', live.busy],
                  ['异常', live.failed],
                ].map(([k, v]) => (
                  <div key={k}>
                    <b>{v ?? '—'}</b>
                    {k}
                  </div>
                ))}
              </div>
              <div className="line">
                <strong>推理耗时</strong>
                <small>{live.recent?.length ? live.recent[0].ms + ' ms' : '暂无样本'}</small>
              </div>
              <div className="runtime-bars">
                {live.recent?.length ? (
                  [...live.recent].reverse().map((r, i) => (
                    <i
                      key={i}
                      style={{
                        height:
                          Math.max(3, (100 * r.ms) / Math.max(...live.recent.map((x) => x.ms), 1)) + '%',
                      }}
                      title={names[r.m] + ' · ' + r.ms + ' ms'}
                    />
                  ))
                ) : (
                  <small>导入图片后显示实测耗时</small>
                )}
              </div>
              {live.recent?.slice(0, 3).map((r, i) => (
                <div key={i} className="line sampletime">
                  <span>
                    #{pad(r.m)}　{names[r.m]}
                  </span>
                  <b>{r.ms} ms</b>
                </div>
              ))}
              <p>只处理授权的非监控图片。分析结果需手动提交，未复核前不作定性。</p>
              <Btn className="primary" icon={ArrowRight} onClick={() => openTool(1)}>
                进入分析工作台
              </Btn>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
function Launch({ open, showSamples }) {
  return (
    <div className="launch">
      {showSamples && (
        <button className="sample-entry" onClick={showSamples}>
          <Scan size={18} />
          运行合成样例 <ChevronRight size={14} />
        </button>
      )}
      <small>
        {showSamples ? '本地记录为空 · 样例不计入本地日报' : '合成实测 · 可从下方模块提交复核'}
      </small>
      {names.slice(1).map((s, i) => {
        const Icon = icons[i + 1]
        return (
          <button key={s} onClick={() => open(i + 1)}>
            <Icon size={18} />
            <span>{pad(i + 1)}</span>
            {s}
            <ChevronRight size={14} />
          </button>
        )
      })}
    </div>
  )
}
export function Empty({ text }) {
  return (
    <div className="empty">
      <Inbox size={34} />
      {text}
    </div>
  )
}
// #10 narrative: the local server sends only the day's counts to SAIG and keeps
// the text only if its numbers match; otherwise it returns the template.
function Narrative({ rows, day, demo, online }) {
  const local = useMemo(() => reportStats(rows, day), [rows, day])
  const key = JSON.stringify(local)
  const [text, setText] = useState(null)
  useEffect(() => {
    let live = true
    setText(null)
    if (online) {
      setText({ source: 'template', text: templateNarrative(local), reason: localOnlyText })
      return
    }
    api('report', { day, demo })
      .then((x) => live && setText(x))
      .catch((e) => live && setText({ source: 'template', text: templateNarrative(local), reason: e.message }))
    return () => {
      live = false
    }
  }, [key, demo, online])
  return (
    <div className="narrative">
      <span
        className={'parse-tag ' + (text?.source === 'saig' ? 'model' : 'rule')}
        title={text?.reason || ''}
      >
        {!text ? '撰写中…' : text.source === 'saig' ? 'SAIG 撰写 · ' + text.model : '模板'}
      </span>
      <p>{text ? text.text : templateNarrative(local)}</p>
    </div>
  )
}
export function Report({ rows, select, demo, online }) {
  const [day, daySet] = useState(rows[0]?.date.slice(0, 10) || stamp().slice(0, 10))
  const events = dayReport(rows, day),
    fresh = events.filter((r) => r.date.startsWith(day)),
    stats = counts(fresh)
  return (
    <section className="pane report">
      <Caption
        extra={
          <div className="tools">
            <input
              aria-label="日报日期"
              type="date"
              value={day}
              onChange={(e) => daySet(e.target.value)}
            />
            <Btn
              icon={FileDown}
              disabled={!events.length}
              onClick={() =>
                download('值班日报-' + day + '.csv', csv(events, day), 'text/csv;charset=utf-8')
              }
            >
              导出 CSV
            </Btn>
            <Btn icon={Printer} className="primary" onClick={() => window.print()}>
              打印日报
            </Btn>
          </div>
        }
      >
        值班日报
      </Caption>
      <div className="reportbody">
        <div className="line">
          <h2>
            {day} · {demo ? 'AI 合成图实测' : '本地'}值班汇总
          </h2>
          <span className="status">
            <i className="live" />
            自动汇总
          </span>
        </div>
        <p>
          当日新增 {fresh.length} 条，另有 {events.length - fresh.length}{' '}
          条跨日记录。以下为当日新增提示的当前状态。
        </p>
        <Narrative rows={rows} day={day} demo={demo} online={online} />
        <div className="reportstats">
          {states.map((s, i) => (
            <div key={s} style={{ '--tone': grades[i] }}>
              <b>{stats[i]}</b>
              {s}
              <div>
                <span style={{ width: (stats[i] * 100) / (fresh.length || 1) + '%' }} />
              </div>
            </div>
          ))}
        </div>
        <h3>复核与处置明细</h3>
        {events.map((r) => (
          <div key={r.id} className="reportrow">
            <button className="link" onClick={() => select(r)}>
              {r.id} · {names[r.m]} <ChevronRight size={14} />
            </button>
            <span>{r.place}</span>
            <Tag s={r.s} />
            <div>
              {r.log
                .filter((l) => l.date.startsWith(day))
                .map((l, i) => (
                  <p key={i}>
                    {l.date.slice(11)}　{l.by}　{l.msg}
                  </p>
                ))}
            </div>
          </div>
        ))}
        {!events.length && <Empty text="该日没有记录" />}
      </div>
    </section>
  )
}
