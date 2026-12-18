import { useEffect, useRef } from 'react'
import { ArrowRight, ChevronLeft, ListChecks, BookText, LayoutDashboard, RotateCcw } from 'lucide-react'
import { Modal, Btn } from './ui'
import { pad, names } from './records.mjs'
import { checklist } from './checklist.mjs'
export const teaching = new URLSearchParams(location.search).get('teach') === '1'
export const toModule = (n) => (n === 10 ? 0 : n)
export const question = (m) => (m === 0 ? 10 : m)
export const route = (m) => (teaching ? (m === 10 ? 'report' : pad(question(m))) : m)
const forward = new URLSearchParams(location.search).get('order') === 'asc'
const step = forward ? 1 : -1
const order = Array.from({ length: 10 }, (_, i) => (forward ? i + 1 : 10 - i))
const direction = forward ? '顺序' : '倒序'
const titles = [...names, '综合看板']
const hints = [
  '',
  '看出入口过线数和十分钟虚线预测。把红色下限调低后保存，再切换热力图。',
  '逐张回看自行车穿过禁行区。重新绘制区域后保存，比较驶入、驶出和人群附近的速度提示。',
  '切换正常对照查看蹲、坐和拍照。先看系鞋带，再选倒地后的三张。默认持续 10 秒才提示，复核时附采集时刻和地点。',
  '选择带标记的中间帧，查看前后各五张，比较接触线索与正常动作。',
  '在曲线上切换时刻，分别查看突增和持续聚集。把活动白名单改为 15:00–16:00 并开启。',
  '切换道具刀与雨伞、长面包、折扇，点正常对照查看自拍杆，查看物品框、分数及局部放大。',
  '先按衣着检索，再切换到行李箱。按时间查看四个点位并播放路径，结果只表示外观相似。',
  '手动开启本次 15 分钟，可切换正常对照。先看遮挡在同一位置持续的分镜，再切换大件包裹，最后关闭提示。',
  '试搜“下午3点后穿红外套、背黑色双肩包的人”，按点位或时段过滤，选中图片导出。',
  '点选地图和列表，查看截图。确认后点已处置，另一条标记误报；打开值班日报核对日志。',
]
export function Stepper({ m, nav, blocked }) {
  const q = question(m),
    current = useRef()
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    function key(e) {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey ||
        e.repeat ||
        blocked ||
        document.querySelector('dialog[open]') ||
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return
      const n = e.key === 'ArrowRight' ? q + step : e.key === 'ArrowLeft' ? q - step : 0
      if (n > 0 && n <= 10) {
        e.preventDefault()
        nav(toModule(n))
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [q, blocked, nav])
  return (
    <nav className="stepper" aria-label={'按题号' + direction + '演示'}>
      {order.map((n) => (
        <button
          key={n}
          title={titles[n]}
          aria-label={'第 ' + pad(n) + ' 题 ' + titles[n]}
          aria-current={q === n ? 'step' : undefined}
          ref={q === n ? current : null}
          onClick={() => nav(toModule(n))}
        >
          {pad(n)}
          {q === n && <span>{titles[n]}</span>}
        </button>
      ))}
    </nav>
  )
}
export function TourTools({ m, nav, guide }) {
  const q = question(m)
  return (
    <div className="tour-tools">
      {q === 10 && (
        <Btn onClick={() => nav(m === 10 ? 0 : 10)} icon={m === 10 ? LayoutDashboard : BookText}>
          {m === 10 ? '回到看板' : '值班日报'}
        </Btn>
      )}
      <Btn icon={ListChecks} onClick={guide} title="31 项功能清单">
        讲解单
      </Btn>
      {q !== order[0] && (
        <Btn
          icon={ChevronLeft}
          onClick={() => nav(toModule(q - step))}
          title="上一题"
          aria-label="上一题"
        />
      )}
      <Btn
        className="primary next-step"
        onClick={() => nav(toModule(q === order.at(-1) ? order[0] : q + step))}
      >
        {q === order.at(-1) ? '回到 #' + pad(order[0]) : '下一题 #' + pad(q + step)}{' '}
        <ArrowRight size={15} />
      </Btn>
    </div>
  )
}
export function Guide({ kit, m, nav, close }) {
  const q = question(m)
  return (
    <Modal big title={direction + '讲解 · 10 题 / 31 项'} close={close}>
      <div className="guide-list">
        <p>
          ← 上一题　→
          下一题。课堂分镜、时间、区域面积和点位为教学设定，检测数据由本机模型计算。功能清单不是准确率报告。
        </p>
        {order.map((n) => (
          <details key={n} open={q === n}>
            <summary>
              #{pad(n)}　{titles[n]} <small>{checklist[n].length} 项</small>
            </summary>
            {checklist[n].map((s) => (
              <div key={s}>{s}</div>
            ))}
            <p>{hints[n]}</p>
            <Btn onClick={() => nav(toModule(n))}>
              演示这题 <ArrowRight size={14} />
            </Btn>
          </details>
        ))}
        {kit && (
          <p>
            <a href={'/guide#' + pad(q)}>返回本题演示导航与提交材料</a>
          </p>
        )}
        <a href="/">退出逐题讲解，使用常规工作台</a>
      </div>
    </Modal>
  )
}
