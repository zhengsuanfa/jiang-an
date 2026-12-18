import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Database,
  Layers3,
  Activity,
  ArrowUpRight,
  RefreshCw,
  PanelTop,
  ShieldCheck,
  FileClock,
  Images,
  Server,
} from 'lucide-react'
import { names, pad, states, counts } from './records.mjs'
import './admin.css'

const topics = [...names.slice(1), '统一看板']
const current = () => (/^#(0[1-9]|10)$/.test(location.hash) ? Number(location.hash.slice(1)) : 10)
function Admin() {
  const [space, setSpace] = useState(() =>
    new URLSearchParams(location.search).get('space') === '1' ? 1 : 0,
  )
  const source = space ? 'AI 合成实测' : '本地记录'
  const [n, choose] = useState(current),
    [data, set] = useState(null),
    [status, live] = useState({}),
    [error, warn] = useState(''),
    [version, refresh] = useState(0),
    [selected, select] = useState(''),
    [statusFilter, filter] = useState(-1)
  useEffect(() => {
    const hash = () => {
      choose(current())
      select('')
      filter(-1)
    }
    window.addEventListener('hashchange', hash)
    const updates = new EventSource('/api/live')
    updates.onmessage = (e) => {
      const stats = JSON.parse(e.data)
      live({ ...stats, online: true })
      if (stats.changed) refresh((v) => v + 1)
    }
    updates.onerror = () => live((v) => ({ ...v, online: false }))
    return () => {
      updates.close()
      window.removeEventListener('hashchange', hash)
    }
  }, [])
  useEffect(() => {
    const cancel = new AbortController()
    fetch('/api/events?demo=' + space, { signal: cancel.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then((d) => {
        if (!cancel.signal.aborted) {
          set(d)
          warn('')
        }
      })
      .catch(() => {
        if (!cancel.signal.aborted) warn('读取复核库失败，请刷新')
      })
    return () => cancel.abort()
  }, [version, space])
  const all = data?.rows || [],
    rows = all.filter((r) => n === 10 || r.m === n),
    visible = rows.filter((r) => statusFilter < 0 || r.s === statusFilter)
  const record = visible.find((r) => r.id === selected) ?? visible[0]
  const total = counts(rows)
  const online = status.online && status.ready
  return (
    <>
      <header>
        <div>
          <img src="/wave.svg" alt="" />
          江岸智巡<span>运行管理后台</span>
        </div>
        <small>
          <ShieldCheck />
          {!status.online ? '服务连接中' : online ? '本机引擎就绪' : '预热中'}
        </small>
        <a href={'/#' + (n === 10 ? '0' : pad(n))}>
          打开工作台
          <ArrowUpRight />
        </a>
      </header>
      <main>
        <div className="title">
          <div>
            <h1>
              复核记录审计{' '}
              <span>
                /　#{pad(n)}　{topics[n - 1]}
              </span>
            </h1>
            <p>
              <select
                aria-label="审计来源"
                value={space}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  set(null)
                  select('')
                  filter(-1)
                  setSpace(v)
                  history.replaceState(null, '', '?space=' + v + location.hash)
                }}
              >
                <option value="0">本地记录</option>
                <option value="1">AI 合成实测</option>
              </select>{' '}
              · 仅显示本来源的送核记录
            </p>
          </div>
          <button onClick={() => refresh((v) => v + 1)}>
            <RefreshCw />
            刷新记录
          </button>
        </div>
        <nav>
          {topics.map((t, i) => (
            <a key={t} aria-current={i + 1 === n ? 'page' : undefined} href={'#' + pad(i + 1)}>
              {pad(i + 1)} {t}
            </a>
          ))}
        </nav>
        <section className="stats">
          {[
            [Database, '本题记录', rows.length, source + '共 ' + all.length + ' 条'],
            [Layers3, '证据图片', rows.reduce((s, r) => s + 1 + r.evidence.length, 0), '含主图和附图'],
            [
              Activity,
              '待复核',
              total[0],
              '处理中 ' + total[1] + ' · 已处置 ' + total[2] + ' · 误报 ' + total[3],
            ],
            [
              Server,
              '进程累计推理',
              status.done,
              '执行中 ' + (status.busy ?? '—') + ' · 失败 ' + (status.failed ?? '—'),
            ],
          ].map(([Icon, k, v, note]) => (
            <article key={k}>
              <Icon />
              <div>
                {k}
                <b>{v ?? '—'}</b>
                <small>{note}</small>
              </div>
            </article>
          ))}
        </section>
        <div className="grid">
          <article className="records">
            <h2>
              <PanelTop />
              记录索引
              <select
                aria-label="复核状态"
                value={statusFilter}
                onChange={(e) => filter(+e.target.value)}
              >
                <option value="-1">全部状态</option>
                {states.map((s, i) => (
                  <option key={s} value={i}>
                    {s}
                  </option>
                ))}
              </select>
            </h2>
            <div className="scroll">
              {visible.map((r) => (
                <button key={r.id} aria-pressed={r === record} onClick={() => select(r.id)}>
                  <img src={r.pic} alt="" />
                  <span>
                    <strong>
                      {r.id} · {names[r.m]}
                    </strong>
                    <small>
                      {r.place}　{r.date.slice(11)}
                    </small>
                  </span>
                  <em>{states[r.s]}</em>
                </button>
              ))}
              {!visible.length && (
                <p>{error || '当前无送核记录。请在工作台提交人工复核，或切换筛选。'}</p>
              )}
            </div>
            <div className="sources">
              <h2>
                <Activity />
                来源分布 · {source}
              </h2>
              {topics.slice(0, 9).map((t, i) => {
                const amount = all.filter((r) => r.m === i + 1).length
                return (
                  <a key={t} href={'#' + pad(i + 1)}>
                    {t}
                    <meter min="0" max={Math.max(1, all.length)} value={amount} />
                    <b>{amount}</b>
                  </a>
                )
              })}
            </div>
          </article>
          {record && (
            <article className="audit">
              <h2>
                <Images />
                证据详情{' '}
                <span>
                  {record.id}　·　版本 {record.rev}　·　{states[record.s]}
                </span>
              </h2>
              <div className="summary">
                <a href={record.pic} target="_blank">
                  <img src={record.pic} alt="记录主图" />
                </a>
                <div>
                  <small>
                    来源 / {names[record.m]} · {record.place}
                  </small>
                  <h3>{record.info}</h3>
                  <p>写入时间　{record.date}</p>
                  <p>设定时标　{record.capture || '独立样本'}</p>
                  <p>附图数量　{record.evidence.length} 张</p>
                  {record.series?.length > 0 && <p>人数序列　{record.series.join(' → ')}</p>}
                </div>
              </div>
              {record.evidence.length > 0 && (
                <div className="strip">
                  {record.evidence.map((e) => (
                    <a key={e.pic} href={e.pic} target="_blank">
                      <img src={e.pic} alt={e.time} />
                      {e.offset === 0 ? '局部' : e.time}
                    </a>
                  ))}
                </div>
              )}
              <h2>
                <FileClock />
                写入与复核日志<span>SQLite · 只读视图</span>
              </h2>
              <div className="log">
                {[...record.log].reverse().map((l, i) => (
                  <div key={i}>
                    <time>{l.date.slice(11)}</time>
                    <b>{l.by}</b>
                    <span>{l.msg}</span>
                  </div>
                ))}
              </div>
            </article>
          )}
        </div>
        <footer>
          {error ||
            '数据源：本机 SQLite 复核库与推理服务事件流。进程计数含不同题目和重复推理，不代表警情数。'}
        </footer>
      </main>
    </>
  )
}
createRoot(document.getElementById('admin')).render(<Admin />)
