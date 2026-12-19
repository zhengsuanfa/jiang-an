import { useState, useEffect, useMemo } from 'react'
import {
  Search,
  Trash2,
  SlidersHorizontal,
  Download,
  Route,
  ImagePlus,
  Clock,
  MapPin,
  ArrowUpRight,
  LocateFixed,
  Move,
  Check,
  FolderOpen,
} from 'lucide-react'
import { Btn, Caption, FileBtn, Modal, Picture, Select, useLocal } from './ui'
import { Plan, Empty } from './dashboard'
import {
  indexImage,
  appearance,
  appearanceThreshold,
  gallery,
  matches,
  planMatches,
  cameras,
} from './search.mjs'
import {
  loadFile,
  infer,
  exportImages,
  photo,
  crop,
  api,
  hostedOnly,
  localOnlyText,
} from './media.mjs'
import { lesson } from './lesson.mjs'
import { pad, stamp } from './records.mjs'
const cams = cameras.map((n, i) => [i + 1, pad(i + 1) + ' · ' + n])
const hopMs = 1350
function RouteMap({ results, highlight, choose, playing }) {
  const [points, save] = useLocal('campos', [
      [13, 57],
      [34, 68],
      [48, 60],
      [72, 44],
    ]),
    [editing, edit] = useState(0)
  const [draft, move] = useState(points)
  const positions = editing ? draft : points
  const path = results.map((r) => positions[r.cam - 1].join(',')).join(' ')
  const idx = results.indexOf(highlight)
  const next = results[idx + 1]
  const moving = playing && !editing && highlight && next && highlight.cam !== next.cam
  return (
    <div className="route-map">
      <Plan />
      <svg className="route-line" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline
          className="trail"
          points={path}
          fill="none"
          stroke="#14f4eb"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {moving && (
        <span
          className="route-hop"
          key={highlight.id}
          aria-hidden="true"
          style={{
            left: positions[highlight.cam - 1][0] + '%',
            top: positions[highlight.cam - 1][1] + '%',
            '--to-x': positions[next.cam - 1][0] + '%',
            '--to-y': positions[next.cam - 1][1] + '%',
            animationDuration: hopMs + 'ms',
          }}
        />
      )}
      <div className="maphead">
        <span>{editing ? '选择点位后单击地图' : '候选轨迹 · 示意图'}</span>
        <div className="tools">
          {editing !== 0 && (
            <Select value={editing} onChange={(e) => edit(+e.target.value)} options={cams} />
          )}
          <Btn
            icon={editing ? Check : Move}
            onClick={() => {
              if (editing) save(draft)
              edit(editing ? 0 : 1)
            }}
          >
            {editing ? '保存' : '设置点位'}
          </Btn>
        </div>
      </div>
      <div
        className={'anchors ' + (editing ? 'drawing' : '')}
        onClick={(e) => {
          if (!editing) return
          const b = e.currentTarget.getBoundingClientRect()
          move(
            draft.map((p, i) =>
              i === editing - 1
                ? [
                    Math.max(11, Math.min(89, ((e.clientX - b.left) / b.width) * 100)),
                    Math.max(35, Math.min(86, ((e.clientY - b.top) / b.height) * 100)),
                  ]
                : p,
            ),
          )
        }}
      >
        {positions.map(([x, y], i) => {
          const r = highlight?.cam === i + 1 ? highlight : results.find((a) => a.cam === i + 1)
          return (
            <button
              className={
                'stop ' +
                ((editing ? editing === i + 1 : r && highlight?.cam === i + 1) ? 'active' : '') +
                ' ' +
                (!r ? 'muted' : '')
              }
              data-below={i === 1 && y < 74}
              style={{ left: x + '%', top: y + '%' }}
              key={i}
              onClick={(e) => {
                e.stopPropagation()
                if (editing) edit(i + 1)
                else if (r) choose(r.id)
              }}
            >
              {pad(i + 1)} · {cameras[i]}
              <small>{r?.time || '—'}</small>
            </button>
          )
        })}
      </div>
    </div>
  )
}
export default function Archive({ m, submit, tell, native, online, saig }) {
  const trace = m === 7
  const [rows, setRows] = useState([]),
    [sheet, setSheet] = useState([]),
    [showAI, useSheet] = useState(null),
    [playing, play] = useState(false),
    [busy, setBusy] = useState(''),
    [pending, waiting] = useState(null)
  const [cam, filter] = useState(0),
    [start, from] = useState('00:00'),
    [end, to] = useState('23:59')
  const [query, type] = useState(''),
    [term, search] = useState(query)
  const [ref, setRef] = useState(null),
    [focus, choose] = useState(''),
    [checked, check] = useState([]),
    [limit, threshold] = useState(appearanceThreshold),
    [reading, understand] = useState(null)
  const [time, setTime] = useState(''),
    [step, setStep] = useState(1),
    [where, setWhere] = useState(1),
    [tags, tag] = useState('')
  const [roi, mark] = useState([]),
    [drawing, draw] = useState(false)
  const [typeRef, setType] = useState('物品')
  function switchLibrary(ai) {
    const text = ai && !trace ? '下午3点后穿红外套、背黑色双肩包的人' : ''
    useSheet(ai)
    threshold(appearanceThreshold)
    setType(ai ? '人员外观' : '物品')
    setRef(ai && trace ? sheet[8] : null)
    draw(false)
    mark([])
    type(text)
    search(text)
    from('00:00')
    to('23:59')
    filter(0)
    reset()
  }
  // #09: the sentence (text only) goes to the local server, which asks the SAIG
  // text model for a JSON plan and encodes its English prompts with local CLIP.
  useEffect(() => {
    if (trace || !term.trim()) {
      understand(null)
      return
    }
    let live = true
    understand({ source: 'pending' })
    hostedOnly()
      .then((hosted) => (hosted ? { source: 'rule', reason: localOnlyText } : api('query', { q: term })))
      .then((x) => live && understand(x))
      .catch((e) => live && understand({ source: 'rule', reason: e.message }))
    return () => {
      live = false
    }
  }, [term, trace])
  useEffect(() => {
    if (!showAI || sheet.length || online) return
    let active = true
    setBusy('本机建立索引…')
    hostedOnly()
      .then((hosted) =>
        hosted
          ? null
          : lesson(
              9,
              (i, n) => {
                if (active) setBusy('本机建索引 ' + i + ' / ' + n)
              },
              false,
              () => active,
            ),
      )
      .then((a) => {
        if (!active || !a) return
        setSheet(a)
        if (trace) setRef(a[8])
      })
      .catch((e) => {
        if (active) tell(e.message)
      })
      .finally(() => {
        if (active) setBusy('')
      })
    return () => {
      active = false
    }
  }, [showAI, online])
  useEffect(() => {
    let live = true
    gallery('all')
      .then((a) => {
        if (live) {
          setRows(a)
          switchLibrary(!a.length)
          if (native) reindex(a, () => live)
        }
      })
      .catch((e) => {
        if (live) {
          switchLibrary(true)
          tell(e.message)
        }
      })
    return () => {
      live = false
    }
  }, [])
  const pool = showAI ? sheet : rows
  const results = trace
    ? pool
        .filter((r) => !!ref && r.id !== ref.id)
        .map((r) => ({ ...r, score: appearance(ref, r, typeRef) }))
        .filter((r) => r.score >= limit / 100 && (typeRef === '物品' || r.keys.includes('person')))
        .sort((a, b) => a.time.localeCompare(b.time))
    : reading?.source === 'saig'
      ? planMatches(pool, reading, term, cam, start, end)
      : matches(pool, term, cam, start, end)
  const current = results.find((r) => r.id === focus) || results[0]
  const selected = results.filter((r) => checked.includes(r.id))
  useEffect(() => {
    if (!playing || results.length < 2) return
    const t = setTimeout(() => {
      const next = results.findIndex((r) => r.id === current?.id) + 1
      if (next >= results.length) play(false)
      else choose(results[next].id)
    }, hopMs)
    return () => clearTimeout(t)
  }, [playing, current?.id, results.length])
  function reset() {
    play(false)
    check([])
    choose('')
  }
  // Images indexed before CLIP embeddings existed get them added locally.
  async function reindex(list, active) {
    const old = list.filter((r) => !r.embedding)
    if (!old.length) return
    try {
      for (const [i, r] of old.entries()) {
        if (!active()) return
        setBusy('补建外观嵌入 ' + (i + 1) + ' / ' + old.length)
        const img = crop(await photo(r.pic))
        const x = indexImage(img, await infer(img, 9), r.tags)
        const data = await gallery('add', [{ ...r, ...x }])
        if (active()) setRows(data)
      }
    } catch (e) {
      tell(e.message)
    } finally {
      if (active()) setBusy('')
    }
  }
  async function load(files) {
    if (files.length > 32) return tell('单次最多 32 张图片')
    if (!files.length) return
    waiting(files.sort((a, b) => a.name.localeCompare(b.name, 'zh', { numeric: true })))
  }
  async function persist(e) {
    e.preventDefault()
    const synthetic = e.currentTarget.elements.synthetic.checked
    const arr = pending
    waiting(null)
    try {
      const batch = []
      const [h, n, s] = time.split(':').map(Number),
        start = h * 3600 + n * 60 + (s || 0)
      if (start + (arr.length - 1) * step >= 86400) throw Error('请分日导入')
      for (const [i, file] of arr.entries()) {
        setBusy('建立本地索引 ' + (i + 1) + ' / ' + arr.length)
        const img = await loadFile(file),
          r = await infer(img, 9)
        batch.push({
          id: crypto.randomUUID(),
          demo: synthetic,
          pic: img.toDataURL('image/jpeg', 0.9),
          tags,
          ...indexImage(img, r, tags),
          cam: where,
          time: new Date((start + i * step) * 1000).toISOString().slice(11, 19),
        })
      }
      const data = await gallery('add', batch)
      setRows(data)
      if (showAI) switchLibrary(false)
      else {
        type('')
        search('')
        from('00:00')
        to('23:59')
        filter(0)
        reset()
      }
      tell('已添加至本地图库')
    } catch (e) {
      tell(e.message)
    } finally {
      setBusy('')
    }
  }
  async function clear() {
    if (confirm('删除此浏览器中全部导入的检索图片和索引？不影响已提交的复核记录。')) {
      await gallery('clear')
      setRows([])
      reset()
    }
  }
  async function setFile(files) {
    try {
      const img = await loadFile(files[0])
      setRef({ pic: img, ...indexImage(img, await infer(img, 7)) })
      draw(false)
      mark([])
      reset()
    } catch (e) {
      tell(e.message)
    }
  }
  async function useRegion() {
    if (roi.length !== 2) return tell('请先单击左上角和右下角')
    const [[x, y], [a, b]] = roi
    if (a - x < 0.02 || b - y < 0.02) return tell('请从左上到右下选择')
    const img = crop(await photo(ref.pic), [x, y, a - x, b - y])
    try {
      setRef({ demo: ref.demo, id: ref.id, pic: img, ...indexImage(img, await infer(img, 7)) })
    } catch (e) {
      return tell(e.message)
    }
    draw(false)
    mark([])
    reset()
  }
  function send() {
    submit({
      demo: !!current.demo,
      capture: current.time,
      pic: current.pic,
      place: cameras[current.cam - 1],
      info: trace ? '外观候选 · ' + results.length + ' 张' : '查图候选 · ' + term,
      detail:
        (showAI
          ? 'AI 合成图库 · 设定时标'
          : current.demo
            ? '本机导入合成图 · 人工录时'
            : '本机图库 · 人工录时') +
        ' · ' +
        current.time +
        ' · 仅为外观候选，不确认身份',
    })
  }
  const drawOverlay = useMemo(() => ({ draw: roi }), [roi])
  return (
    <div className="archive">
      <section className="pane searchbar">
        <div className="tools">
          <Select
            aria-label="图库来源"
            disabled={!!busy || showAI === null}
            options={[
              ['class', 'AI 分镜 · 设定时标'],
              ['mine', '本机图库'],
            ]}
            value={showAI ? 'class' : 'mine'}
            onChange={(e) => switchLibrary(e.target.value === 'class')}
          />
          <span className="mutetext">
            {pool.length} 张 · 已导入 {new Set(pool.map((r) => r.cam)).size} / 4 个点位
          </span>
          <span className="grow" />
          {!showAI && <Btn icon={Trash2} title="清空本机图库" disabled={!!busy} onClick={clear} />}
          <FileBtn multiple onFiles={load} disabled={!!busy || showAI === null || !native}>
            {online ? localOnlyText : busy || '导入图库'}
          </FileBtn>
        </div>
        {!trace && (
          <>
            <form
              className="query"
              onSubmit={(e) => {
                e.preventDefault()
                search(query.trim())
                reset()
              }}
            >
              <Search />
              <input
                value={query}
                aria-label="图片描述"
                placeholder="描述颜色、物品或时间…"
                onChange={(e) => type(e.target.value)}
              />
              <Btn className="primary" disabled={online}>
                搜索
              </Btn>
            </form>
            {term.trim() && (
              <div className="parsed">
                <span
                  className={'parse-tag ' + (reading?.source === 'saig' ? 'model' : 'rule')}
                  title={reading?.reason || ''}
                >
                  {reading?.source === 'pending'
                    ? 'SAIG 解析中…'
                    : reading?.source === 'saig'
                      ? 'SAIG 解析 · ' + reading.model
                      : '规则解析'}
                </span>
                {reading?.source === 'saig' && (
                  <small>
                    {[
                      reading.plan.summary,
                      reading.plan.time &&
                        (reading.plan.time.before ? '早于 ' : '晚于 ') +
                          pad(Math.floor(reading.plan.time.minute / 60)) +
                          ':' +
                          pad(reading.plan.time.minute % 60),
                      reading.plan.places.join('、'),
                      'CLIP 提示词：' + reading.plan.prompts.join(' / '),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                )}
                {reading?.source === 'rule' && (
                  <small>
                    {saig === null
                      ? '未配置 SAIG，按词表解析'
                      : reading.reason
                        ? 'SAIG 未用：' + reading.reason
                        : '按词表解析'}
                  </small>
                )}
              </div>
            )}
            <div className="tools">
              <Clock size={15} />
              时段
              <input
                type="time"
                aria-label="起始"
                value={start}
                onChange={(e) => from(e.target.value)}
              />
              —<input type="time" aria-label="截止" value={end} onChange={(e) => to(e.target.value)} />
              <Select
                aria-label="摄像头"
                options={[[0, '全部点位'], ...cams]}
                value={cam}
                onChange={(e) => filter(+e.target.value)}
              />
              <Btn
                onClick={() => {
                  filter(0)
                  to('23:59')
                  from('00:00')
                  type('')
                  search('')
                  reset()
                }}
              >
                重置
              </Btn>
              {['黄色拉杆箱', '下午3点后穿红外套、背黑色双肩包的人'].map((s, i) => (
                <Btn
                  key={s}
                  disabled={online}
                  onClick={() => {
                    type(s)
                    search(s)
                    reset()
                  }}
                >
                  {i ? '红外套＋黑背包' : s}
                </Btn>
              ))}
            </div>
          </>
        )}
      </section>
      {trace && (
        <section className="trace pane">
          <div className="sample">
            <div className="line">
              <strong>查询图片</strong>
              <Select
                options={['物品', '人员外观']}
                value={typeRef}
                onChange={(e) => {
                  setType(e.target.value)
                  if (showAI && ref?.demo) setRef(sheet[e.target.value === '物品' ? 0 : 8])
                  mark([])
                  draw(false)
                  reset()
                }}
              />
            </div>
            {ref && (
              <Picture
                fit="contain"
                src={ref.pic}
                overlay={drawOverlay}
                onPoint={drawing ? (p) => mark(roi.length > 1 ? [p] : [...roi, p]) : null}
              />
            )}
            <div className="tools">
              <FileBtn onFiles={setFile} disabled={online}>
                {online ? localOnlyText : ref ? '换图' : '导入查询图片'}
              </FileBtn>
              <Btn
                disabled={!ref || online}
                onClick={() => {
                  if (drawing) useRegion()
                  else draw(true)
                }}
              >
                {drawing ? '应用' : '框选'}
              </Btn>
              {drawing && (
                <Btn
                  onClick={() => {
                    draw(false)
                    mark([])
                  }}
                >
                  取消
                </Btn>
              )}
            </div>
            <label>
              {drawing ? '点选左上、右下角' : '外观阈值 ' + limit + '%'}
              <input
                type="range"
                min="0"
                max="100"
                value={limit}
                onChange={(e) => threshold(+e.target.value)}
              />
            </label>
            <small>
              {typeRef === '物品' ? '物品裁剪' : '人体裁剪'} · CLIP 外观嵌入只存本机，不外传 ·
              相似度不等于身份
            </small>
          </div>
          <RouteMap
            results={results}
            highlight={current}
            playing={playing}
            choose={(id) => {
              play(false)
              choose(id)
            }}
          />
        </section>
      )}
      <section className="pane matches">
        <Caption
          extra={
            <div className="tools">
              {trace && (
                <Btn
                  disabled={results.length < 2}
                  onClick={() => {
                    if (!playing) choose(results[0].id)
                    play(!playing)
                  }}
                >
                  {playing ? '暂停路线' : '播放路线'}
                </Btn>
              )}
              {!trace && (
                <Btn
                  onClick={() =>
                    check(selected.length === results.length ? [] : results.map((r) => r.id))
                  }
                >
                  全选 / 取消
                </Btn>
              )}
              <Btn
                icon={Download}
                disabled={!results.length}
                onClick={() =>
                  exportImages(selected.length ? selected : results).catch((e) => tell(e.message))
                }
              >
                导出 {selected.length || results.length} 张
              </Btn>
              <Btn icon={ArrowUpRight} className="primary" disabled={!current} onClick={send}>
                复核当前图
              </Btn>
            </div>
          }
        >
          候选图片{' '}
          <small>
            {results.length} 张{trace ? ' · ' + new Set(results.map((x) => x.cam)).size + ' 个点位' : ''}
          </small>
        </Caption>
        <div className={'gallery ' + (trace ? 'bytime' : '')}>
          {results.map((r, i) => (
            <div
              className={'result ' + (current?.id === r.id ? 'active' : '')}
              key={r.id}
              style={{ '--delay': Math.min(i, 5) * 35 + 'ms' }}
            >
              <Picture
                src={r.pic}
                zoom
                alt={cameras[r.cam - 1] + ' · ' + r.time}
                onPoint={() => {
                  play(false)
                  choose(r.id)
                }}
              />
              <input
                aria-label={'选择 ' + r.time}
                type="checkbox"
                checked={checked.includes(r.id)}
                onChange={(e) =>
                  check(e.target.checked ? [...checked, r.id] : checked.filter((id) => id !== r.id))
                }
              />
              <button
                onClick={() => {
                  play(false)
                  choose(r.id)
                }}
              >
                <span>
                  {r.demo && !showAI ? '合成 · ' : ''}
                  {pad(r.cam)} · {cameras[r.cam - 1]}
                </span>
                <time>{r.time}</time>
                {trace && <small>{Math.round(100 * r.score)}%</small>}
              </button>
            </div>
          ))}
        </div>
        {!results.length && (
          <Empty
            text={
              online
                ? '线上演示版不含检索推理，' + localOnlyText
                : !pool.length
                ? '请先导入本地图库'
                : trace && !ref
                  ? '请导入查询图片'
                  : '没有匹配图片，请调整条件'
            }
          />
        )}
      </section>
      {pending && (
        <Modal title="建立本机图片索引" close={() => waiting(null)}>
          <form className="form" onSubmit={persist}>
            <p>
              共 {pending.length}{' '}
              张。请按点位分批导入，仅限同日图片。按文件名自然排序，时间由你填写。图片存入本机浏览器，可清空。
            </p>
            <Select value={where} onChange={(e) => setWhere(+e.target.value)} options={cams} />
            <label>
              首张时间
              <input
                value={time}
                type="time"
                step="1"
                required
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            {pending.length > 1 && (
              <label>
                实际采集间隔（秒）
                <input
                  required
                  type="number"
                  min="1"
                  max="86399"
                  value={step}
                  onChange={(e) => setStep(+e.target.value)}
                />
              </label>
            )}
            <label>
              补充标签
              <input
                placeholder="如：黄色拉杆箱"
                value={tags}
                onChange={(e) => tag(e.target.value)}
                maxLength={100}
              />
            </label>
            <label className="agree">
              <input type="checkbox" required />
              仅使用获授权的非监控素材
            </label>
            <label className="agree">
              <input type="checkbox" name="synthetic" />
              本批是合成图片，送核时归入 AI 合成实测
            </label>
            <Btn className="primary">保存并建立索引</Btn>
          </form>
        </Modal>
      )}
    </div>
  )
}
