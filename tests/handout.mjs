import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { checklist } from '../web/checklist.mjs'
import { pad } from '../web/records.mjs'
const root = 'docs/倒序讲解/'
const captions = [
  null,
  [
    '大客流风险识别与预警',
    '从区域密度看到未来十分钟',
    '画统计区和出入口线，回看人数变化。讲清设定面积和分级阈值，再调低红色下限，比较预警颜色。虚线是外推值，不是未来实测。',
  ],
  [
    '车流统计与穿行识别',
    '区内有车，不等于刚刚驶入',
    '点第 1 张和第 3 张，对比越界前后。移动禁行区后保存。位移用画幅百分比/秒表示，不换算车辆真实时速。',
  ],
  [
    '疑似倒地识别',
    '从单图姿态到持续时间',
    '点第一张系鞋带，然后回看连续水平姿态，观察持续时间达到 10 秒时的提示。再用“正常对照”检查蹲坐和拍照。',
  ],
  [
    '疑似肢体冲突',
    '让复核人员看到前因后果',
    '切换有标记的中心帧。打开看板该条目的时序证据，核对前后各 5 张；用正常对照检查玩闹、拥抱、跳舞及表演。',
  ],
  [
    '异常聚集识别',
    '区分突然增多与持续聚集',
    '选第 3 张看突增，第 4 张看持续时间。将活动白名单设为 15:00–16:00，启用并保存，验证提示暂停。',
  ],
  [
    '刀具类物品复核',
    '同时看局部和容易混淆的物品',
    '查看候选框、分数和局部图。切到雨伞、面包、折扇，再点正常对照看自拍杆。分数不代表危险概率。',
  ],
  [
    '跨点位图片轨迹溯源',
    '用穿着色块或物品外观查图',
    '点击“播放路线”逐个高亮四处点位，切换到“物品”查找行李箱。演示点位与时标是教学设定，不指认具体人员。',
  ],
  [
    '遮挡与大件包裹提示',
    '只在允许时段主动打开',
    '点击“手动开启 15 分钟”。先看持续遮挡，再点“大件包裹”和“正常对照”。演示完关闭，不依据服装风格打标签。',
  ],
  [
    '一句话查图',
    '从中文描述到候选图片',
    '试搜“下午3点后穿红外套、背黑色双肩包的人”，切换时间或点位，勾选结果并导出 ZIP。可换成黄色拉杆箱对比。',
  ],
  [
    '统一看板与人工复核',
    '先看完整的处置流程',
    '依次点选地图和列表，核对截图。选一条“确认 → 已处置”，另一条“误报”；打开值班日报，查看操作日志和导出。',
  ],
]
const shots = Array.from({ length: 10 }, (_, i) => {
  const n = i + 1,
    [title, headline, script] = captions[n]
  const img = readFileSync(root + pad(n) + '.jpg').toString('base64')
  const a = 'http://127.0.0.1:4610/#' + (n === 10 ? '0' : pad(n))
  return `<section>
 <header><b>江岸智巡</b><span>静态图片分析　/　顺序实测</span><strong>${pad(i + 1)}　/　10</strong></header>
 <h1><em>#${pad(n)}</em>${title}</h1>
 <main><img src="data:image/jpeg;base64,${img}"><aside>
 <h2>${headline}</h2>
 ${checklist[n].map((v) => '<div><i>' + pad(+v.split('.')[0]) + '</i><span>' + v.slice(v.indexOf('.') + 1) + '</span></div>').join('')}
 <p>${script}</p><a href="${a}">打开本题工作台　↗</a>
 </aside></main>
 <footer><span>AI 合成教学图 · 设定时标 · 本机推理　/　仅演示功能，不计入准确率</span><span>不识别人脸　·　须人工复核</span></footer>
 </section>`
}).join('')
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>江岸智巡 · 倒序讲解</title>
<style>
@page {size:1600px 900px;margin:0}
* {box-sizing:border-box;margin:0;font-family:"PingFang SC",sans-serif}
body{background:#071726;color:#eff8ff;-webkit-print-color-adjust:exact}
section{width:1600px;height:900px;padding:34px 52px 24px;position:relative;break-after:page;background:linear-gradient(118deg,#071726 50%,#0c2438)}
section:last-child{break-after:auto}
header,main,footer,div{display:flex;align-items:center;gap:26px}
header{font-size:19px;letter-spacing:2px;color:#95b3cd}header b{font-size:24px;color:#6ef2eb}
header strong{margin-left:auto;letter-spacing:3px;font-size:17px}
h1{font-size:43px;letter-spacing:1.5px;font-weight:600;line-height:1.3;margin:21px 0}
em{color:#4ce5ec;font-style:normal;margin-right:20px;font-family:Menlo}
main{align-items:stretch;gap:36px}
img{width:1040px;height:650px;object-fit:contain;border-radius:10px;border:1px solid #2c566a}
aside{flex:1;padding:7px 3px 3px;display:flex;flex-direction:column}
h2{font-size:27px;color:#75f4ed;margin-bottom:18px}
div{align-items:start;gap:15px;padding:13px 0;border-top:1px solid #234055;font-size:21px;line-height:1.5}
i{font:18px Menlo;color:#74b6da;margin-top:6px}
p{color:#aac6dd;line-height:1.7;font-size:20px;margin-top:17px}
a{color:#72e9e1;text-decoration:none;margin-top:auto;font-size:20px}
footer{position:absolute;bottom:24px;left:52px;right:52px;justify-content:space-between;color:#82a3bc;font-size:17px}
</style>${shots}</html>`
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
  await p.setContent(html)
  const fail = await p.evaluate(() =>
    [...document.querySelectorAll('section')]
      .filter(
        (e) =>
          e.querySelector('main').getBoundingClientRect().bottom >
            e.querySelector('footer').getBoundingClientRect().top - 8 ||
          !e.querySelector('img').naturalWidth,
      )
      .map((e) => e.querySelector('h1').textContent),
  )
  if (fail.length) throw Error('Page overflow: ' + fail.join(','))
  await p.pdf({ path: root + '讲解提词卡.pdf', printBackground: true, preferCSSPageSize: true })
  await p.screenshot({ path: '.runtime/handout.jpg', quality: 82, type: 'jpeg' })
  const md = captions
    .map((v, n) =>
      v
        ? '## #' +
          pad(n) +
          ' ' +
          v[0] +
          '\n\n' +
          v[2] +
          '\n\n' +
          checklist[n].map((x) => '- ' + x).join('\n') +
          '\n\n[打开此题](http://127.0.0.1:4610/#' +
          (n === 10 ? '0' : pad(n)) +
          ') · [界面实拍](' +
          pad(n) +
          '.jpg)\n'
        : '',
    )
    .join('\n')
  writeFileSync(
    root + '讲解顺序.md',
    '# 江岸智巡 · 01 → 10\n\n先运行项目中的「启动老师演示.command」。右箭头下一题、左箭头上一题；输入框或弹窗中不切换。所有图片为合成教学分镜，本机推理，时间、区域和点位为教学设置。功能演示不是验收成绩。\n\n' +
      md,
  )
  console.log('10 pages, 31 items; all screenshots loaded; no overflow')
} finally {
  await b.close()
}
