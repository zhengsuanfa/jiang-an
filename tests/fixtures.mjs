// Unit-test data only, never bundled or scored.
import { area, inside } from '../web/logic.mjs'
import { places, stamp } from '../web/records.mjs'
export function cloud(n, cx = 0.43, cy = 0.74, sx = 0.47, sy = 0.26) {
  let r = 1337,
    rand = () => (r = (16807 * r) % 2147483647) / 2147483647
  return Array.from({ length: n }, () => [
    cx + sx * (rand() + rand() - 1),
    cy + sy * (rand() + rand() - 1),
  ])
}
export const demoPoints = cloud(300)
  .filter((p) => inside(p, area))
  .slice(0, 168)
export function seeds(day) {
  return [
    [1, '15:20:00', 0, '区域人数 168 人 · 密度 2.8 人/㎡'],
    [5, '15:18:12', 0, '2 分钟新增 24 人 · 区域 32 人'],
    [2, '15:08:04', 0, '禁行区内 · 1 辆非机动车'],
    [3, '14:26:12', 1, '持续 12 秒 · 阈值 10 秒'],
    [4, '14:12:34', 1, '动作候选 · 前后各 5 张'],
    [7, '13:40:28', 2, '黄色拉杆箱 · 4 个点位'],
    [6, '12:16:00', 3, '道具样例 · 置信度 86%'],
    [9, '11:06:21', 2, '检索候选 · 红外套'],
    [8, '10:03:00', 3, '历史人工测试 · 纸箱'],
  ].map(([m, t, s, info], i) => {
    let date = day + ' ' + t,
      log = [{ date, by: '系统', msg: '生成提示' }]
    const tick = (n, msg) =>
      log.push({
        date: stamp(new Date(+new Date(date.replace(' ', 'T')) + n * 1000)),
        by: '值班岗',
        msg,
      })
    if (!i) tick(18, '查看截图')
    if (s === 1 || s === 2) tick(35, '人工确认')
    if (s === 2) tick(270, '已处置 · 已完成现场核实')
    if (s === 3) tick(48, '标记误报 · 复核排除')
    return {
      id: 'A0' + (38 - i),
      m,
      s,
      info,
      date,
      place: places[m],
      log,
      rev: 0,
      demo: true,
      pic: [
        '',
        'crowd',
        'street0',
        'street1',
        'street2',
        'street3',
        'props0',
        'archive0',
        'props3',
        'archive4',
      ][m],
    }
  })
}
