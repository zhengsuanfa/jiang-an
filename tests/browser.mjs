import { local, btn, base, submit, analyze, loadArchive, enable8 } from './harness.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
const rows = JSON.parse(readFileSync('docs/验收/样本与题单.json')).rows.filter((r) => r.split === 'dev')
const file = (k) => '.runtime/bench/images/' + rows.find((r) => r.groups.includes(k)).file
const checks = []
const ok = (s) => {
  checks.push(s)
  console.log('OK', s)
}
await local(async (p, ctx) => {
  const go = async (n) => {
    await p.goto(base + '/#' + (n === 10 ? 'report' : n))
    await p.waitForFunction(
      (n) =>
        location.hash === '#' + (n === 0 ? '0' : n === 10 ? 'report' : '0' + n) &&
        (n === 0
          ? document.querySelector('.board')
          : n === 10
            ? document.querySelector('.report')
            : n === 7
              ? document.querySelector('.trace')
              : n === 9
                ? document.querySelector('.query')
                : document.querySelector('.rules .ref')?.textContent === '#0' + n),
      n,
    )
  }
  const peer = await ctx.newPage()
  await peer.goto(base)
  assert.equal(await p.locator('.event').count(), 0)
  await btn(p, '实测报告').click()
  await p.locator('.measure').first().waitFor()
  assert.equal(await p.locator('.measure').count(), 4)
  await p.getByText(/原集旧版 ·/).click()
  await p.locator('.measure').getByText('5 / 10', { exact: true }).waitFor()
  await btn(p, '关闭').click()
  ok('加载真实验收文件、切换基准批次')
  await p.locator('.model canvas').waitFor()
  await btn(p, '平面').click()
  await p.locator('.plan').waitFor()
  await btn(p, '3D').click()
  await p.locator('.model>canvas').waitFor()
  ok('空库、Three.js 和平面图切换')
  await go(1)
  await p.locator('.sequence button').first().waitFor()
  await btn(p, '全图统计').click()
  assert.equal(await p.locator('.predsteps b').count(), 5)
  await analyze(p, file('crowd'))
  const n = await p.locator('.output strong').first().innerText()
  assert.ok(parseInt(n) > 0)
  await p.getByLabel('标定面积 (㎡)').fill(String(parseInt(n)))
  for (const [threshold, expected] of [
    [['1.1', '2', '3'], '蓝色'],
    [['1', '2', '3'], '黄色'],
    [['0.5', '1', '3'], '橙色'],
    [['0.3', '0.6', '1'], '红色'],
  ]) {
    for (const [i, level] of ['黄色', '橙色', '红色'].entries())
      await p.getByLabel(level + '阈值').fill(threshold[i])
    await btn(p, '保存设置').click()
    await p.getByText(expected + '预警', { exact: true }).waitFor()
  }
  ok('公开图片实际推理、全图统计、四级阈值下限')
  await submit(p)
  await peer.locator('.event').waitFor()
  await p.locator('button[data-slot="1"] > i').waitFor()
  await p.locator('.acts').getByText('确认', { exact: true }).click()
  await p
    .locator('.acts .primary')
    .getByText('已处置', { exact: true })
    .or(p.locator('.acts button.primary', { hasText: '已处置' }))
    .first()
    .click()
  await btn(p, '重新复核').waitFor()
  await peer.locator('.inspector .tag.s2').waitFor()
  await p.reload()
  await p.locator('.inspector .tag.s2').waitFor()
  await peer.close()
  ok('主动提交、跨标签推送、确认、处置、刷新回读')
  await go(2)
  await analyze(p, file('car'))
  await btn(p, '禁行区').click()
  const stage = await p.locator('.stage').boundingBox()
  for (const [x, y] of [
    [0.4, 0.4],
    [0.6, 0.4],
    [0.56, 0.6],
    [0.42, 0.6],
  ])
    await p.mouse.click(stage.x + x * stage.width, stage.y + y * stage.height)
  await btn(p, '保存区域').click()
  await p.getByText('区域已保存').waitFor()
  await submit(p)
  await p.locator('.acts button', { hasText: '误报' }).click()
  await p.locator('.inspector .tag.s3').waitFor()
  await p.locator('button[data-slot="1"] > i').click()
  await p.locator('.event').last().click()
  await p.locator('button[data-slot="1"].selected > i').waitFor()
  await p.locator('.inspector .tag.s2').waitFor()
  await p.locator('button[data-slot="2"] i').click()
  await p.locator('.inspector .tag.s3').waitFor()
  const data = await (await p.request.get(base + '/api/events')).json()
  assert.equal(data.rows.length, 2)
  assert.equal(data.rows[1].log.length, 3)
  assert.equal(data.rows[0].capture, '12:00:00')
  assert.equal(
    await p
      .locator('.evidence canvas')
      .last()
      .evaluate((c) => c.width > 1),
    true,
  )
  ok('禁行区绘制、误报、地图与列表和截图联动、采集时刻留存')
  await go(10)
  await p.locator('.reportrow').last().waitFor()
  assert.equal(await p.locator('.reportrow').count(), 2)
  const [download] = await Promise.all([p.waitForEvent('download'), btn(p, '导出 CSV').click()])
  const csv = readFileSync(await download.path(), 'utf8')
  assert.match(csv, /已处置/)
  assert.match(csv, /标记误报/)
  ok('日报 2 条、CSV 状态与日志')
  for (const [m, k] of [
    [3, 'crowd'],
    [4, 'crowd'],
    [5, 'crowd'],
    [6, 'knife'],
    [8, 'suitcase'],
  ]) {
    await go(m)
    if (m === 8) {
      await p.locator('.rules').waitFor()
      assert.ok(await btn(p, '导入图片').isDisabled())
      await enable8(p)
    }
    await analyze(p, file(k))
    assert.ok((await p.locator('.output').count()) >= 2)
    if (m === 3 || m === 5) assert.equal(await p.locator('h2.amber').count(), 0)
    ok('#0' + m + ' 单张公开图片推理')
  }
  await p.reload()
  await p.locator('.rules').waitFor()
  assert.ok(await btn(p, '导入图片').isDisabled())
  await go(3)
  await analyze(p, [file('crowd'), file('crowd')])
  await p.getByText(/重复图片不能/).waitFor()
  assert.match(await p.locator('.viewtools').innerText(), /AI 分镜/)
  assert.equal(await p.locator('.sequence button').count(), 4)
  ok('08 刷新关闭、重复帧不累计')
  await go(9)
  await loadArchive(p, [file('crowd'), file('car')], 2, '15:00:00')
  await p.getByLabel('图片描述').fill('下午3点后有人')
  await btn(p, '搜索').click()
  await p.locator('.result').first().waitFor()
  await p.getByLabel('摄像头').selectOption('1')
  assert.equal(await p.locator('.result').count(), 0)
  await p.getByLabel('摄像头').selectOption('2')
  const [zip] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: /导出 .* 张/ }).click(),
  ])
  assert.ok(Object.keys(unzipSync(readFileSync(await zip.path()))).length > 0)
  await go(7)
  await p.locator('.sample input[type=file]').setInputFiles(file('car'))
  await p.locator('.sample canvas').first().waitFor()
  await btn(p, '设置点位').click()
  await btn(p, '保存').click()
  ok('图库建索引、中文时间过滤、点位筛选、解包、参考图与点位保存')
  for (const w of [390, 1440, 1920]) {
    await p.setViewportSize({ width: w, height: w === 390 ? 844 : 1080 })
    for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      await go(n)
      await p.waitForTimeout(130)
      assert.ok(
        await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1),
        'overflow #' + n + ' ' + w,
      )
    }
  }
  ok('390、1440、1920 共 33 次布局宽度检查')
})
writeFileSync(
  process.env.UI_REPORT || 'docs/验收/流程实测.json',
  JSON.stringify({ date: new Date().toISOString(), checks, externalRequests: 0 }, null, 1),
)
