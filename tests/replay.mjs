import assert from 'node:assert/strict'
import { local, base, btn } from './harness.mjs'
import { playlist } from '../web/replay-data.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
mkdirSync('.runtime/replay', { recursive: true })
await local(async (p) => {
  const get = async (path) => (await p.request.get(base + '/api/' + path)).json()
  const state = async () => Promise.all([get('events?demo=1'), get('events?demo=0')])
  const before = await state()
  const pack = await get('replay')
  const rows = playlist(pack.ai, pack.coco)
  assert.equal(pack.ai.length, 66)
  assert.equal(rows.length, new Set(rows.map((r) => r.id)).size)
  for (const r of rows) {
    assert.equal(
      r.boxes.length,
      r.totals.reduce((a, b) => a + b, 0),
    )
    assert.ok(r.ms > 0 && [1, 2].includes(r.mode))
    assert.ok(r.boxes.every((b) => b.rect.length === 4 && b.rect.every(Number.isFinite)))
  }
  for (const item of pack.coco) {
    const img = await p.request.get(base + '/api/replay/' + item.id + '.jpg')
    assert.equal(img.status(), 200)
    assert.equal(
      createHash('sha256')
        .update(await img.body())
        .digest('hex'),
      item.digest,
    )
  }
  console.log('已核对', pack.ai.length, '张合成样本及', pack.coco.length, '张公开样本与摘要')
  const post = []
  p.on('request', (r) => {
    if (r.method() === 'POST') post.push(r.url())
  })
  await btn(p, '动态回放').click()
  await p.waitForURL('**/#replay')
  await p.locator('.rx-preview .picture canvas:not(.blur)').waitFor()
  const pos = async () => Number(await p.getByLabel('回放进度').inputValue())
  const index = rows.findIndex((r) => r.id === 'crowd')
  assert.equal(await pos(), index + 1)
  const counts = async () =>
    p.locator('.rx-stats strong').evaluateAll((list) => list.map((e) => parseInt(e.innerText)))
  function sum(end) {
    return [
      end,
      ...[0, 1, 2].map((i) => rows.slice(0, end).reduce((t, r) => t + r.totals[i], 0)),
      rows[end - 1].ms,
    ]
  }
  assert.deepEqual(await counts(), sum(index + 1))
  const hit = (name) => btn(p, name).click()
  await hit('热力')
  await hit('原图')
  await hit('标框')
  await hit('查看大图')
  await p.locator('dialog > .dialog-inner').waitFor()
  await hit('关闭')
  await hit('本机复测本图')
  await btn(p, '看原记录').waitFor()
  const totals = () =>
    p.locator('.rx-summary strong').evaluateAll((els) => els.map((e) => Number(e.textContent)))
  assert.deepEqual(await totals(), rows[index].totals)
  console.log('密集图本机复测', await totals())
  await hit('看原记录')
  await hit('耗时')
  await p.getByLabel('播放速度').selectOption('4')
  await hit('播放')
  await p.waitForFunction(
    (i) => Number(document.querySelector('.rx-controls input').value) > i + 2,
    index,
  )
  await hit('暂停')
  const stop = await pos()
  await p.waitForTimeout(950)
  assert.equal(stop, await pos())
  assert.deepEqual(await counts(), sum(stop))
  assert.equal(
    await p.locator('.rx-center .marker.selected').getAttribute('data-slot'),
    String(rows[stop - 1].slot),
  )
  await hit('检出框')
  await hit('平面')
  await p.locator('.rx-center .marker:not(.selected) i').first().click()
  assert.ok((await pos()) < stop)
  await p.getByTitle('下一张', { exact: true }).click()
  await p.locator('.rx-graph button').first().click()
  assert.equal(await pos(), 1)
  await p.getByLabel('回放进度').press('End')
  assert.deepEqual(await counts(), sum(rows.length))
  await p.getByTitle('上一张', { exact: true }).click()
  await hit('播放')
  await p.waitForFunction(() => Number(document.querySelector('.rx-controls input').value) === 1)
  await hit('暂停')
  assert.equal(await pos(), 1)
  await p.getByTitle('循环播放', { exact: true }).click()
  await p.getByLabel('回放进度').press('End')
  await p.getByTitle('上一张', { exact: true }).click()
  await hit('播放')
  await btn(p, '播放').waitFor()
  assert.equal(await pos(), rows.length)
  console.log('倍速、暂停、地图/曲线定位、循环及末张停止通过')
  if (pack.coco.length) {
    await p.getByLabel('样本来源').selectOption('coco')
    await p.getByLabel('检出类别').selectOption('1')
    const first = rows.find((r) => r.source === 'coco' && r.totals[1])
    assert.deepEqual(await totals(), first.totals)
    await hit('本机复测本图')
    await btn(p, '看原记录').waitFor()
    assert.deepEqual(await totals(), first.totals)
    await hit('来源')
    assert.match(await p.locator('dialog').innerText(), /CC BY 2.0/)
    await hit('关闭')
    await p.getByLabel('检出类别').selectOption('none')
    assert.deepEqual(await totals(), [0, 0, 0])
    await p.getByLabel('检出类别').selectOption('all')
  }
  await p.getByLabel('样本来源').selectOption('ai')
  await hit('3D')
  for (let i = 0; i < 3; i++) await p.getByTitle('下一张', { exact: true }).click()
  const sizes = [
    [1920, 1080],
    [1440, 900],
    [1280, 680],
    [1024, 768],
    [820, 900],
    [390, 844],
    [320, 640],
  ]
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(180)
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
      'width ' + width,
    )
    assert.equal(
      await p.evaluate(() =>
        ['.rx-controls', '.rx-stats', '.rx-card'].every((s) => {
          let e = document.querySelector(s)
          return e.scrollWidth <= e.clientWidth + 1
        }),
      ),
      true,
      'content width ' + width,
    )
    if (width === 1440) await p.screenshot({ path: '.runtime/replay/ai.jpg', quality: 90 })
  }
  await p.setViewportSize({ width: 1440, height: 900 })
  await hit('返回复核看板')
  await p.waitForURL('**/#0')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await p.goto(base + '/#replay')
  await p.locator('.rx-badge.running').waitFor()
  await p.waitForFunction(
    (i) => Number(document.querySelector('.rx-controls input').value) > i + 1,
    index,
  )
  await hit('暂停')
  assert.ok(post.every((url) => url.startsWith(base + '/api/analyze?mode=')))
  assert.equal(post.length, pack.coco.length ? 2 : 1)
  assert.deepEqual(await state(), before)
  console.log('自动回放、7 种宽度、无外部请求、两套事件库未变')
  const report = {
    ai: pack.ai.length,
    coco: pack.coco.length,
    total: rows.length,
    boxes: sum(rows.length).slice(1, 4),
    zero: rows.filter((r) => r.top < 0).length,
    sizes,
    post,
  }
  console.log(JSON.stringify(report))
  writeFileSync('.runtime/replay/verification.json', JSON.stringify(report, null, 2))
})
