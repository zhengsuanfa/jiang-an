import React, { useEffect, useState, useRef, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  ScanLine,
  Route,
  Search,
  BookText,
  ShieldCheck,
  Maximize,
  Minimize,
  Settings2,
  PanelTop,
  Radio,
  Check,
  FileText,
} from 'lucide-react'
import { api, photo, crop, hostedOnly, localOnlyText } from './media.mjs'
import { Board, Report } from './dashboard'
import { Btn, Modal, Select, useLocal, Picture } from './ui'
import { stamp, pad, names, places } from './records.mjs'
import { route, Stepper, TourTools, Guide } from './tour'
import { prepareBoard } from './lesson.mjs'
import { usePanelEdge } from './edge.mjs'
import './style.css'
import './finish.css'
import './fall.css'
const Replay = lazy(() => import('./replay'))
const Analyze = lazy(() => import('./analyze')),
  Archive = lazy(() => import('./archive'))
const routes = [
  [0, '综合看板', LayoutDashboard],
  [1, '图片分析', ScanLine],
  [7, '轨迹溯源', Route],
  [9, '一句话查图', Search],
  [10, '值班日报', BookText],
]
function Clock() {
  const [dt, tick] = useState(stamp())
  useEffect(() => {
    const id = setInterval(() => tick(stamp()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <time className="clock">
      {dt.slice(0, 10).replaceAll('-', '.')} <strong>{dt.slice(11)}</strong>
    </time>
  )
}
function here() {
  const url = new URL(location.href)
  const hash = url.hash.slice(1)
  // Normalize old bookmarks only. No workspace features depend on query parameters.
  const m =
    hash === 'replay' || /^materials-(0[1-9]|10)$/.test(hash)
      ? hash
      : hash === 'report'
        ? 10
        : /^0?[1-9]$/.test(hash)
          ? Number(hash)
          : 0
  url.searchParams.delete('teach')
  url.searchParams.delete('order')
  url.hash = route(m)
  if (url.href !== location.href) history.replaceState(history.state, '', url)
  return m
}
// Optional local submission notes are not bundled with the public application.
// Mount them inside this shell without navigating away or losing the active batch.
function Materials({ available }) {
  const host = useRef()
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!available) return
    let active = true,
      release
    const title = document.title
    const modulePath = '/guide.js'
    import(modulePath)
      .then((addon) => {
        if (active) release = addon.mount(host.current)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
      if (release) queueMicrotask(release)
      document.title = title
    }
  }, [available])
  if (failed || available === false)
    return (
      <div className="empty">
        本机未安装提交材料。
        <a className="link" href="#01">
          进入图片分析
        </a>
      </div>
    )
  return <div className="material-host" ref={host} />
}
function Validation({ close }) {
  const [d, load] = useState(null),
    [idx, select] = useState(0)
  useEffect(() => {
    api('validation')
      .then((data) => {
        const latest = typeof __LATEST_RUN__ === 'undefined' ? null : __LATEST_RUN__
        load(latest ? { ...data, runs: [latest, ...data.runs] } : data)
      })
      .catch(() => load(false))
  }, [])
  const r = d?.runs?.[idx],
    p = (v) => (100 * v).toFixed(2) + '%'
  return (
    <Modal big title="离线实测 · COCO 2017 验证集" close={close}>
      {!r ? (
        <div className="empty">{d === false ? '没有完整的实测文件' : '正在读取本机结果…'}</div>
      ) : (
        <div className="validation">
          <div className="tools">
            {d.runs.map((x, i) => (
              <Btn key={i} className={idx === i ? 'active' : ''} onClick={() => select(i)}>
                {{
                  portable: '提交版复测',
                  'ui-recheck': '密集版回归',
                  'classroom-holdout': '课堂版旧测',
                  'v21-holdout': 'v2.1 增补集',
                  'v21-test': 'v2.1 原集',
                  'baseline-test': '原集旧版',
                }[x.name] || x.name}{' '}
                · {x.N} 张
              </Btn>
            ))}
          </div>
          <p>
            本机执行：{new Date(r.date).toLocaleString('zh-CN')}　·　这是公开图片自测，不是导师验收。
          </p>
          {[
            [
              '01',
              '全图人数平均绝对百分比误差',
              p(r.crowd.mape),
              r.crowd.within + ' / ' + r.crowd.n + ' 张在 10% 以内',
            ],
            [
              '02',
              '三类框匹配 F1',
              p(r.traffic.f1),
              '精确率 ' + p(r.traffic.precision) + ' · 召回 ' + p(r.traffic.recall),
            ],
            [
              '06',
              '普通刀类框召回',
              p(r.knife.recall),
              r.knife.tp + ' / ' + (r.knife.tp + r.knife.fn) + ' 个 · 非长刀道具',
            ],
            [
              '09',
              '中文类别查图 Top 5',
              r.queries + ' / 10',
              '仅检索排序 · 最慢 ' + r.searchMS.toFixed(2) + ' ms',
            ],
          ].map(([m, label, value, desc]) => (
            <div key={m} className="measure">
              <small>#{m}</small>
              <span>
                {label}
                <small>{desc}</small>
              </span>
              <strong>{value}</strong>
            </div>
          ))}
          {r.name === 'ui-recheck' && (
            <p className="validation-note">
              既有样本回归，非新盲测。#01 仅 {r.crowd.within}/{r.crowd.n} 张误差不超过 10%；#06
              是普通刀具框测试，不代表长刀识别率。
            </p>
          )}
          <h3>单图处理 · 本批最高耗时</h3>
          {[1, 2, 6, 9].map((m) => (
            <div className="benchmark" key={m}>
              <span>#{pad(m)}</span>
              <div>
                <i style={{ width: Math.min(100, r.ms[m].max / 10) + '%' }} />
              </div>
              <b>{Math.ceil(r.ms[m].max)} ms</b>
            </div>
          ))}
          <p>
            计时含本机图片解码及推理，不含冷启动和页面绘制；#09 此处为建索引耗时。检测框按 IoU ≥ 0.5
            一对一匹配。
          </p>
          <p>
            静态照片无法证明持续倒地、冲突事件、驶入、每小时误报率或四点位找回率。未给缺少真值的项目打分。
          </p>
        </div>
      )}
    </Modal>
  )
}
function App() {
  usePanelEdge()
  const [m, setM] = useState(here),
    [demo, setDemo] = useLocal('v2-space', false),
    [lessonStatus, showLesson] = useState(''),
    [live, setLive] = useState({}),
    [data, set] = useState({ rows: [] }),
    [detail, setDetail] = useState(false),
    [selection, setSelection] = useState(''),
    [modal, open] = useState(null),
    [toast, notify] = useState(''),
    [full, fill] = useState(false),
    [online, setOnline] = useState(false)
  useEffect(() => {
    hostedOnly().then(setOnline)
  }, [])
  const replay = m === 'replay'
  const materials = typeof m === 'string' && !replay
  const topic = materials ? Number(m.slice(-2)) : replay ? 10 : m || 10
  // Keep just the most recent upload in this tab; never persist unsubmitted images.
  const lastBatch = useRef(null)
  const seq = useRef(0),
    toastId = useRef()
  function tell(msg) {
    notify(msg)
    clearTimeout(toastId.current)
    toastId.current = setTimeout(() => notify(''), 3600)
  }
  async function reload(space = demo) {
    const id = ++seq.current
    try {
      const d = await api('events?demo=' + (space ? 1 : 0))
      if (seq.current === id) set({ ...d, space })
    } catch (e) {
      tell(e.message)
    }
  }
  useEffect(() => {
    if (!replay) reload()
    const channel = new EventSource('/api/live')
    channel.onmessage = (evt) => {
      const d = JSON.parse(evt.data)
      setLive({ ...d, connected: true })
      if (d.changed && !replay) reload()
    }
    channel.onerror = () => setLive((x) => ({ ...x, connected: false }))
    const f = () => !replay && reload()
    window.addEventListener('focus', f)
    return () => {
      channel.close()
      window.removeEventListener('focus', f)
    }
  }, [demo, replay])
  useEffect(() => {
    if (!demo || m !== 0 || !live.ready) return
    let active = true
    prepareBoard(
      (module, i, n) => showLesson('本机分析 #' + pad(module) + ' · ' + i + ' / ' + n),
      () => active,
    )
      .then(() => {
        if (active) {
          showLesson('')
          reload(true)
        }
      })
      .catch((e) => {
        if (active) {
          showLesson('')
          tell('合成样本未完成：' + e.message)
        }
      })
    return () => {
      active = false
      showLesson('')
    }
  }, [m, demo, live.ready])
  useEffect(() => {
    const hash = () => {
        notify('')
        // A link from the guide can reuse the same platform tab.
        open((prev) => (prev?.busy ? prev : null))
        setM(here())
        setDetail(false)
      },
      fs = () => fill(!!document.fullscreenElement)
    window.addEventListener('hashchange', hash)
    document.addEventListener('fullscreenchange', fs)
    return () => {
      window.removeEventListener('hashchange', hash)
      document.removeEventListener('fullscreenchange', fs)
    }
  }, [])
  function switchSpace(ai) {
    setDemo(ai)
    setSelection('')
    setDetail(false)
  }
  function nav(n, show = false) {
    if (n !== m) {
      clearTimeout(toastId.current)
      notify('')
      history.pushState(null, '', '#' + route(n))
    }
    setM(n)
    setDetail(show)
    open(null)
    window.scrollTo(0, 0)
  }
  async function update(row, action, note) {
    try {
      const val = await api('update', { id: row.id, rev: row.rev, action, note })
      set((old) => ({ ...old, rows: old.rows.map((r) => (r.id === val.id ? val : r)) }))
      tell('已写入处置记录')
      return true
    } catch (e) {
      tell(e.message)
      await reload()
      return false
    }
  }
  async function submit(e) {
    e.preventDefault()
    const form = new FormData(e.target)
    const s = modal
    open({ ...s, busy: true })
    try {
      let img = crop(await photo(s.pic), undefined, 1450)
      const row = await api('add', {
        m: s.module,
        slot: Number(form.get('slot')),
        demo: !!s.demo,
        capture: s.capture,
        series: s.series,
        supporting: s.supporting || [],
        place: form.get('place'),
        info: s.info,
        image: img.toDataURL('image/jpeg', 0.89),
        detail: form.get('detail'),
      })
      setDemo(!!s.demo)
      await reload(!!s.demo)
      setSelection(row.id)
      nav(0, true)
      tell('已转入提示列表 · ' + row.id)
    } catch (e) {
      open(s)
      tell(e.message)
    }
  }
  const rows = data.space === demo ? data.rows : []
  const workProps = {
    m,
    tell,
    nav,
    lastBatch,
    native: data.native && !online,
    online,
    saig: data.saig,
    detector: data.detector,
    submit: (o) => open({ type: 'submit', module: m, ...o }),
  }
  return (
    <div className="app">
      <header>
        <button className="brand" onClick={() => nav(0)}>
          <img src="/wave.svg" alt="" />
          江岸智巡
        </button>
        <nav>
          {routes.map(([n, label, I]) => (
            <button
              key={n}
              className={
                m === n || (n === 0 && replay) || (n === 1 && [2, 3, 4, 5, 6, 8].includes(m))
                  ? 'selected'
                  : ''
              }
              onClick={() => nav(n)}
            >
              <I size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="topright">
          <button className="local" onClick={() => open({ type: 'settings' })}>
            <ShieldCheck size={16} />
            {online ? '线上演示' : data.saig ? '图片不出本机' : '本地离线'}
          </button>
          <Btn icon={Settings2} title="运行与数据设置" onClick={() => open({ type: 'settings' })} />
          {document.fullscreenEnabled && (
            <Btn
              title="全屏"
              icon={full ? Minimize : Maximize}
              onClick={() =>
                full ? document.exitFullscreen() : document.documentElement.requestFullscreen()
              }
            />
          )}
        </div>
      </header>
      {materials ? (
        <Materials available={data.kit ?? (data.space !== undefined ? false : undefined)} />
      ) : (
        <main>
          <div className="pagebar">
            <div>
              <h1 key={m}>
                {!replay && m !== 10 && <small className="chapter">#{pad(m || 10)}</small>}
                {replay
                  ? '图片实测回放'
                  : m === 0
                    ? '统一预警与人工复核'
                    : m === 10
                      ? '值班日报'
                      : m === 7
                        ? '跨点位图片轨迹溯源'
                        : m === 9
                          ? '一句话查图'
                          : '图片分析工作台'}
              </h1>
              {replay ? (
                <Btn className="replay-exit" onClick={() => nav(0)}>
                  返回复核看板
                </Btn>
              ) : [0, 10].includes(m) ? (
                <Select
                  aria-label="数据空间"
                  value={demo ? 1 : 0}
                  onChange={(e) => switchSpace(e.target.value === '1')}
                  options={[
                    [1, 'AI 合成实测'],
                    [0, '本地记录'],
                  ]}
                />
              ) : (
                <span className="status">
                  {online
                    ? localOnlyText
                    : live.ready && live.connected
                      ? [data.engines?.detector, data.engines?.clip].filter(Boolean).join(' · ')
                      : live.connected
                        ? '本机引擎预热中'
                        : '连接中'}
                </span>
              )}
              {m === 0 && (
                <Btn icon={Radio} className="replay-entry" onClick={() => nav('replay')}>
                  动态回放
                </Btn>
              )}
            </div>
            <div className="pageactions">
              {data.kit && !replay && (
                <a className="link materials" href={'#materials-' + pad(topic)}>
                  <PanelTop size={15} />
                  赛题材料
                </a>
              )}
              {(m === 0 || replay) && (
                <button className="link" onClick={() => open({ type: 'validation' })}>
                  <FileText size={15} />
                  实测报告
                </button>
              )}
              {!replay && <TourTools m={m} nav={nav} guide={() => open({ type: 'guide' })} />}
              <Clock />
            </div>
          </div>
          {!replay && <Stepper m={m} nav={nav} blocked={!!modal} />}
          <Suspense fallback={<div className="empty">正在载入本地模块…</div>}>
            {replay ? (
              <Replay blocked={!!modal} tell={tell} />
            ) : m === 0 ? (
              <Board
                key={String(demo)}
                showSamples={!demo ? () => switchSpace(true) : null}
                {...{ live, rows, update, openTool: nav, selection, setSelection, detail, setDetail }}
              />
            ) : m === 10 ? (
              <Report
                key={String(demo)}
                rows={rows}
                demo={demo}
                online={online}
                select={(r) => {
                  setSelection(r.id)
                  nav(0, true)
                }}
              />
            ) : [7, 9].includes(m) ? (
              <Archive key={m} {...workProps} />
            ) : (
              <Analyze key={m} {...workProps} />
            )}
          </Suspense>
        </main>
      )}
      <footer>
        <span>
          <ShieldCheck size={14} />
          仅作提示，须人工复核
        </span>
        <span>
          {replay
            ? '独立图片实测回放 · 点位为示意 · 不生成警情或日报'
            : '仅处理图片　·　不识别人脸　·　不自动处置'}
        </span>
        <span>
          <i className={'live' + (live.connected ? '' : ' offline')} />
          {online
            ? '线上演示版 · 识别' + localOnlyText
            : live.connected
              ? live.busy
                ? '本机推理中 · ' + live.busy
                : '本地服务已连接'
              : '本地服务重连中'}
        </span>
      </footer>
      {modal?.type === 'validation' && <Validation close={() => open(null)} />}
      {lessonStatus && (
        <div role="status" className="lesson-progress">
          {lessonStatus}
        </div>
      )}
      {modal?.type === 'guide' && <Guide kit={data.kit} m={m} nav={nav} close={() => open(null)} />}
      {modal?.type === 'settings' && (
        <Modal title="运行与数据" close={() => open(null)}>
          <div className="form">
            <h3>本机分析引擎</h3>
            <a
              className="link"
              target="_blank"
              rel="noopener"
              href={'/admin.html?space=' + (demo ? 1 : 0) + '#' + pad(topic)}
            >
              运行管理后台 · 复核记录审计
            </a>
            <Btn icon={FileText} onClick={() => open({ type: 'validation' })}>
              查看公开样本实测报告
            </Btn>
            <p>
              Apple Vision：{data.native ? '已连接' : '未启用'}
              <br />
              {[data.engines?.detector, data.engines?.clip, data.engines?.yolo]
                .filter(Boolean)
                .join(' · ') || '本机模型'}
              ：{online ? localOnlyText : live.ready ? '预热完成' : '待推理'}
              <br />
              SAIG 文本模型：
              {data.saig ? data.saig.model + ' · 仅处理 #09 查询句与 #10 统计数字' : '未配置 · 使用规则解析与模板'}
            </p>
            <p>
              所有赛题共用本工作台，内置合成分镜与导入图片均在本机分析，#08
              仍需手动启用。合成图不计入验收，合成记录与本地记录分开统计。导入图片只交给本机回环服务分析，图片和外观嵌入不发给任何外部服务。#09
              查询句和 #10 日报统计数字（只有文字）由本机服务转交 SAIG 文本模型。提交复核后，截图与记录保存在本机数据库；检索图库和外观嵌入仅在本浏览器保存。请勿导入真实监控图片。
            </p>
            <p>街区地图为合成示意，不提供地理定位。时间与密度指标需要连续图片和区域标定。</p>
          </div>
        </Modal>
      )}
      {modal?.type === 'submit' && (
        <Modal title="提交人工复核" close={() => !modal.busy && open(null)}>
          <form className="form" onSubmit={submit}>
            <Picture src={modal.pic} fit="contain" />
            {modal.module === 3 && (
              <div className="line">
                <span>{modal.demo ? '合成样本' : '本机导入'} · 人工复核</span>
                <time>{modal.capture || '无采集时刻'}</time>
              </div>
            )}
            <strong>
              {names[modal.module]} · {modal.info}
            </strong>
            <label>
              点位
              <input
                name="place"
                required
                maxLength={50}
                defaultValue={
                  modal.module === 3 && modal.place === '未标注点位'
                    ? ''
                    : modal.place || places[modal.module]
                }
                placeholder="请填写图片采集点位"
              />
            </label>
            <label>
              地图示意点位
              <Select
                name="slot"
                defaultValue={Math.max(
                  1,
                  places.includes(modal.place) ? places.indexOf(modal.place) : modal.module,
                )}
                options={places.slice(1).map((p, i) => [i + 1, pad(i + 1) + ' · ' + p])}
              />
            </label>
            <label>
              补充说明
              <textarea name="detail" required maxLength={500} defaultValue={modal.detail} />
            </label>
            <p>
              {modal.demo ? 'AI 合成图实测' : '本地空间'} · 主图 1 张，附图{' '}
              {modal.supporting?.length || 0} 张
            </p>
            <label className="agree">
              <input required type="checkbox" />
              确认素材有权使用，保存截图与记录到本机。
            </label>
            <Btn disabled={modal.busy} className="primary" icon={Check}>
              提交并查看记录
            </Btn>
          </form>
        </Modal>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
