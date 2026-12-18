import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { level, crossing, forecast, inside } from './src/core.mjs'
const target = '提交-密集版/01-大客流风险识别与预警/',
  path = 'http://127.0.0.1:4631/',
  verify = process.argv.includes('--verify')
const report = { date: new Date().toISOString(), checks: [], shots: [], external: [] }
const ok = (t) => {
  report.checks.push(t)
  console.log(t)
}
const data = JSON.parse(fs.readFileSync(target + '03-实测记录/全图计数实测.json'))
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({
    viewport: { width: 1500, height: 1010 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(14000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (!r.url().startsWith(path) && !r.url().startsWith('blob:') && !r.url().startsWith('data:'))
      report.external.push(r.url())
  })
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text().slice(0, 190))
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const hit = async (name) => btn(name).click()
  const expect = async (x) => p.locator('.badge').getByText(x, { exact: true }).waitFor()
  const readNum = async (j) => parseInt(await p.locator('.number').nth(j).innerText())
  const ready = async (n) => {
    await p
      .locator('.thumb')
      .nth(n - 1)
      .waitFor()
    await p.locator('.curtain').waitFor({ state: 'hidden' })
    assert.equal(await p.locator('.thumb').count(), n)
  }
  const limits = async (m, a) => {
    await p.getByLabel('统计面积').fill(String(m))
    for (const [j, s] of ['黄', '橙', '红'].entries())
      await p.getByLabel(s + '色阈值').fill(String(a[j]))
    await hit('保存设置')
  }
  const shot = async (name) => {
    if (verify) return
    await p.locator('.toast').waitFor({ state: 'hidden' })
    await p.mouse.move(2, 2)
    await p.waitForTimeout(280)
    const stats = await p.locator('.number').allTextContents()
    const level = await p.locator('.badge').innerText()
    const time = await p.locator('.tag').innerText()
    await p.screenshot({ path: target + '02-关键截图/' + name + '.png', fullPage: true })
    report.shots.push({ name, stats, level, time })
    console.log(name, stats, level)
  }
  const click = async (pts) => {
    const box = await p.locator('canvas').boundingBox()
    for (const [x, y] of pts) await p.mouse.click(box.x + box.width * x, box.y + box.height * y)
  }
  assert.equal((await p.goto(path)).status(), 200)
  await ready(4)
  assert.ok((await readNum(0)) > 0)
  await expect('橙色预警')
  ok('首屏 4 张合成图片真实推理，统计区、热力图及 10 分钟趋势可见')
  await shot('01-区域计数与密度热力图')
  await p.locator('.thumb').first().click()
  await expect('蓝色预警')
  await hit('检测框')
  assert.ok(Number.isNaN(await readNum(3)))
  await shot('02-目标检测与蓝色预警')
  await p.locator('.thumb').nth(1).click()
  await hit('落点')
  await hit('统计区')
  await click([
    [0.08, 0.33],
    [0.93, 0.33],
    [0.96, 0.99],
    [0.04, 0.99],
  ])
  await hit('保存区域')
  await expect('待标定')
  await limits(6, [1.5, 2.5, 3.5])
  await hit('出入口线')
  await click([
    [0.1, 0.72],
    [0.92, 0.72],
  ])
  await hit('保存区域')
  await expect('黄色预警')
  await shot('03-出入口画线与黄色预警')
  await p.locator('.thumb').last().click()
  await expect('橙色预警')
  await hit('热力图')
  await p.getByLabel('红色阈值').fill('2.6')
  await hit('保存设置')
  await expect('红色预警')
  assert.ok(Number.isFinite(await readNum(3)))
  await shot('04-阈值调整与十分钟趋势')
  ok('手绘四边形、标定面积、重绘 A→B 线、顺序回看、阈值修改和预测')
  await hit('提交人工复核')
  await p.getByRole('dialog').waitFor()
  await p.locator('dialog img').evaluate((img) => img.decode())
  assert.match(await p.locator('dialog option').first().innerText(), /待复核/)
  await shot('05-人工复核与证据留存')
  await p.getByPlaceholder('复核备注').fill('隔离测试')
  await hit('确认')
  const [d] = await Promise.all([p.waitForEvent('download'), hit('导出')])
  const row = JSON.parse(fs.readFileSync(await d.path()))[0]
  assert.equal(row.result, '确认')
  assert.equal(row.note, '隔离测试')
  assert.equal(row.pred.length, 5)
  assert.ok(row.photo.startsWith('data:image/jpeg;'))
  await hit('关闭')
  ok('提交初始状态为待复核，人工确认、备注和含截图的 JSON 导出通过')
  const gate = [
      [0.2, 0.5],
      [0.8, 0.5],
    ],
    move = crossing(
      [0.42, 0.58, 0.42].map((y) => [
        [0.5, y],
        [0.95, y],
      ]),
      [],
      1,
      gate,
    )
  assert.equal(move.enter, 1)
  assert.equal(move.exit, 1)
  assert.deepEqual(forecast([1, 2], 60), [])
  assert.deepEqual(forecast([10, 11, 12], 60), [14, 16, 18, 20, 22])
  assert.deepEqual(
    [0, 1.499, 1.5, 2.5, 3.5, 4].map((v) => level(v, [1.5, 2.5, 3.5])),
    [0, 0, 1, 2, 3, 3],
  )
  ok('规则单测：有限线段进出及延长线、趋势样本限制和四级含下限边界通过；不计入准确率')
  const importFiles = async (list, seq = false) => {
    await p.locator('input[type=file]').setInputFiles(list)
    await p.locator('dialog input[type=checkbox]').check()
    if (seq) {
      await p.locator('dialog select').selectOption('s')
      await p.locator('dialog input[type=time]').fill('14:00:00')
    }
    await hit('在本机分析')
    await ready(list.length)
  }
  const samples = data.samples[1].records.slice(0, 3).sort((a, b) => a.id - b.id)
  await importFiles(
    samples.map((r) => '.runtime/bench/images/' + String(r.id).padStart(12, '0') + '.jpg'),
  )
  report.upload = []
  for (const [j, r] of samples.entries()) {
    await p.locator('.thumb').nth(j).click()
    assert.equal(await readNum(0), r.pred)
    assert.ok(Number.isNaN(await readNum(2)) && Number.isNaN(await readNum(3)))
    report.upload.push({ id: r.id, gt: r.gt, observed: await readNum(0) })
  }
  await expect('待标定')
  ok('公开复测列表前 3 张通过真实文件入口独立换图，人数与逐图记录一致，不生成虚假时序')
  const n = await readNum(0)
  for (const [k, a] of [
    [1.01, 1.5, 2],
    [1, 1.5, 2],
    [0.5, 1, 2],
    [0.3, 0.6, 1],
  ].entries()) {
    await limits(n, a)
    await expect('蓝黄橙红'[k] + '色预警')
  }
  await limits(n, [1, 1, 0.5])
  await p.getByText(/请输入正面积/).waitFor()
  await expect('红色预警')
  ok('在公开计数结果上将密度设为 1，界面逐级验证四种边界；无效分级被拒绝')
  await importFiles(
    [0, 1, 2, 3].map((i) => target + '01-离线程序/app/frame' + i + '.png'),
    true,
  )
  assert.match(await p.locator('.tag').innerText(), /14:03:00/)
  assert.equal(await readNum(0), 18)
  await hit('读取上次')
  await expect('红色预警')
  ok('等间隔序列导入、采集时刻与本机参数恢复通过')
  await hit('密集单图')
  await ready(1)
  await p
    .locator('.elapsed')
    .getByText(/密集补检/)
    .or(p.getByText(/密集补检 ·/))
    .first()
    .waitFor()
  const areaCount = await readNum(0)
  assert.ok(areaCount > 80 && areaCount < data.denseDemo.full)
  await hit('检测框')
  await p.waitForTimeout(300)
  if (!verify) await p.screenshot({ path: 'docs/客流修正/独立版-标框.jpg', quality: 92, fullPage: true })
  await hit('全图统计')
  assert.equal(await readNum(0), data.denseDemo.full)
  report.dense = {
    area: areaCount,
    full: await readNum(0),
    elapsed: await p.locator('.elapsed').innerText(),
  }
  console.log(report.dense)
  await importFiles([target + '01-离线程序/app/crowd.png'])
  assert.equal(await readNum(0), data.denseDemo.full)
  ok('同图经内置与文件导入两条通道实算，全图结果一致，区域按足点筛选')
  for (const width of [1920, 1440, 1280, 390]) {
    await p.setViewportSize({ width, height: 900 })
    await p.waitForTimeout(150)
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(overflow <= 1, width + ': overflow ' + overflow)
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(report.external, [])
  ok('4 种页面宽度无横向溢出；实际浏览器会话无外部请求、无未捕获异常')
  fs.writeFileSync(
    verify ? '.runtime/submit01/unzip.json' : target + '03-实测记录/界面核验.json',
    JSON.stringify(report, null, 2),
  )
} finally {
  await browser.close()
}
