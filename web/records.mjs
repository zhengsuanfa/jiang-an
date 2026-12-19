export const states = ['待复核', '处理中', '已处置', '误报']
export const names = [
  '统一看板',
  '大客流风险',
  '车辆穿行',
  '疑似倒地',
  '疑似肢体冲突',
  '异常聚集',
  '疑似刀具',
  '轨迹候选',
  '遮面与包裹',
  '图像检索',
]
export const places = [
  '',
  '巴公房子',
  '黎黄陂路口',
  '街心广场',
  '历史街巷',
  '滨江步道',
  '咖啡街口',
  '江岸路口',
  '红砖广场',
  '临江平台',
]
export const markers = [
  [],
  [50, 67],
  [23, 46],
  [78, 62],
  [39, 30],
  [71, 23],
  [14, 71],
  [59, 85],
  [31, 80],
  [85, 38],
]
export const pad = (n) => String(n).padStart(2, '0')
export function stamp(d = new Date()) {
  return (
    [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-') +
    ' ' +
    [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':')
  )
}
export function change(record, action, comment, when) {
  const transitions = {
    confirm: [0, 1, '人工确认'],
    reject: [0, 3, '标记误报'],
    close: [1, 2, '已处置'],
    reopen: [[1, 2, 3], 0, '重新复核'],
  }
  let next = record.s,
    msg = '',
    note = comment.trim().slice(0, 400)
  if (action === 'note') {
    if (!note) throw Error('请填写备注')
    msg = note
  } else {
    let rule = Object.hasOwn(transitions, action) && transitions[action]
    if (!rule || ![rule[0]].flat().includes(record.s)) throw Error('请按复核顺序操作')
    next = rule[1]
    msg = rule[2] + (note ? ' · ' + note : '')
  }
  return {
    ...record,
    s: next,
    rev: record.rev + 1,
    log: [...record.log, { date: when, by: '值班岗', msg }],
  }
}
export function counts(rows) {
  return states.map((_, s) => rows.filter((r) => r.s === s).length)
}
export function dayReport(rows, day) {
  return rows.filter((r) => r.date.startsWith(day) || r.log.some((l) => l.date.startsWith(day)))
}
// #10: deterministic aggregate for one day. Only counts and category names,
// never images, places or free text. The SAIG narrative is checked against it.
export function reportStats(rows, day) {
  const events = dayReport(rows, day),
    fresh = events.filter((r) => r.date.startsWith(day))
  const modules = {}
  for (const r of fresh) modules[names[r.m]] = (modules[names[r.m]] || 0) + 1
  return {
    day,
    total: events.length,
    fresh: fresh.length,
    carried: events.length - fresh.length,
    actions: events.reduce((n, r) => n + r.log.filter((l) => l.date.startsWith(day)).length, 0),
    states: Object.fromEntries(states.map((s, i) => [s, counts(fresh)[i]])),
    modules,
  }
}
export function templateNarrative(stats) {
  const parts = Object.entries(stats.modules).map(([k, v]) => k + ' ' + v + ' 条')
  return (
    stats.day +
    ' 当日新增提示 ' +
    stats.fresh +
    ' 条，另有跨日记录 ' +
    stats.carried +
    ' 条，当日操作记录 ' +
    stats.actions +
    ' 条。' +
    (stats.fresh
      ? '当日新增中' +
        Object.entries(stats.states)
          .map(([k, v]) => k + ' ' + v + ' 条')
          .join('、') +
        '。按类别：' +
        parts.join('、') +
        '。'
      : '')
  )
}
export function csv(rows, day) {
  const safe = (v) => {
    let t = String(v)
    return '"' + (/^[\s]*[=+@-]/.test(t) ? "'" : '') + t.replaceAll('"', '""') + '"'
  }
  return (
    '\uFEFF' +
    [
      ['编号', '来源', '点位', '时间', '当前状态', '摘要', '记录时间', '操作岗', '操作记录'],
      ...rows.flatMap((r) =>
        r.log
          .filter((l) => !day || l.date.startsWith(day))
          .map((l) => [r.id, names[r.m], r.place, r.date, states[r.s], r.info, l.date, l.by, l.msg]),
      ),
    ]
      .map((r) => r.map(safe).join(','))
      .join('\r\n')
  )
}
