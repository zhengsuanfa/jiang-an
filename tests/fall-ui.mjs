import { local, base, btn, submit } from './harness.mjs'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.env.FALL_OUTPUT || '.runtime/fall-test'
mkdirSync(dir, { recursive: true })
await local(async (p) => {
  p.setDefaultTimeout(25000)
  const scenes = p.getByLabel('分析素材'),
    row = p.locator('.sequence button')
  const idle = async () => {
    await p.locator('.loading').waitFor({ state: 'hidden' })
    await row.nth(3).waitFor()
    await p.locator('.fall-card').waitFor()
  }
  const change = async (key) => {
    await scenes.selectOption(key)
    await idle()
    assert.equal(await scenes.inputValue(), key)
  }
  const snap = async (name) => {
    await p.mouse.move(1, 1)
    await p.waitForTimeout(320)
    await p.screenshot({ path: join(dir, name + '.jpg'), quality: 92, fullPage: true })
  }
  const flag = () => p.locator('.rules h2.amber').isVisible()
  const label = () => p.locator('.rules .output strong').last().innerText()
  await p.goto(base + '/#0')
  await p.locator('.stepper button').nth(2).click()
  await p.waitForURL(base + '/#03')
  await idle()
  assert.equal(await label(), '水平倒地')
  assert.ok(await flag())
  await row.nth(2).click()
  assert.ok(!(await flag()))
  await snap('01-提示前')
  await row.last().click()
  await snap('02-持续倒地')
  const limit = p.getByLabel('持续时长 (秒)')
  await limit.fill('12')
  await btn(p, '保存设置').click()
  assert.ok(!(await flag()))
  await limit.fill('10')
  await btn(p, '保存设置').click()
  assert.ok(await flag())
  await change('fall-short')
  assert.equal(await p.locator('.rules .output strong').first().innerText(), '10 秒')
  assert.equal(await p.locator('.sequence button.flagged').count(), 0)
  assert.ok(!(await flag()))
  for (const [key, name] of [
    ['fall-museum', '坐下'],
    ['fall-station', '蹲下'],
    ['fall-shoes', '系鞋带'],
    ['fall-camera', '蹲姿拍照'],
    ['fall-park', '水平倒地'],
    ['fall-office', '水平倒地'],
    ['fall-lane', '水平倒地'],
  ]) {
    await change(key)
    const last = await label()
    console.log(key, last, await flag())
    assert.equal(await flag(), name === '水平倒地')
    assert.equal(last, name)
    if (key === 'fall-station') await snap('03-下蹲对照')
    if (key === 'fall-shoes') await snap('04-系鞋带对照')
  }
  for (const w of [320, 390, 768, 1024, 1280, 1440]) {
    await p.setViewportSize({ width: w, height: 900 })
    await p.waitForTimeout(100)
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'overflow ' + w,
    )
  }
  await btn(p, '提交人工复核').click()
  assert.equal(await p.locator('dialog time').innerText(), '15:00:12')
  await snap('05-复核信息')
  await btn(p, '关闭').click()
  await submit(p)
  const events = async (n) => (await (await p.request.get(base + '/api/events?demo=' + n)).json()).rows
  const entry = (await events(1)).find((r) => r.m === 3 && !r.lesson)
  assert.ok(entry && entry.place.startsWith('石巷') && entry.capture === '15:00:12')
  assert.equal(entry.s, 0)
  assert.equal(entry.evidence.length, 3)
  const image = await p.request.get(base + entry.pic)
  assert.equal(image.status(), 200)
  assert.equal(image.headers()['content-type'], 'image/jpeg')
  assert.equal((await events(0)).length, 0)
  const admin = await p.context().newPage()
  await admin.goto(base + '/admin.html?space=1#03')
  await admin.locator('.records button', { hasText: entry.id }).click()
  await admin.locator('.audit h2', { hasText: entry.id }).waitFor()
  await admin.waitForFunction(() => [...document.images].every((a) => a.complete && a.naturalWidth > 0))
  await admin.screenshot({ path: join(dir, '06-复核后台.jpg'), quality: 92, fullPage: true })
  await admin.close()
  console.log(
    'OK: #03 main route, scene changes, threshold boundary, layouts, review evidence, admin audit',
  )
})
