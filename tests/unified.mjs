import assert from 'node:assert/strict'
import { local, btn, base, submit } from './harness.mjs'

// Use exactly the same four synthetic source images as the on-screen example,
// but transfer pixels only, not detections, labels or cached inference results.
async function frames(p) {
  const photos = await p.evaluate(async () => {
    const sheet = new Image()
    sheet.src = '/art/plaza.png'
    await sheet.decode()
    const w = sheet.width / 4,
      h = sheet.height / 4
    return Array.from({ length: 4 }, (_, i) => {
      const c = document.createElement('canvas')
      c.width = w - 6
      c.height = h - 6
      c.getContext('2d').drawImage(sheet, i * w + 3, 3, w - 6, h - 6, 0, 0, w - 6, h - 6)
      return c.toDataURL('image/png').split(',')[1]
    })
  })
  return photos.map((b, i) => ({
    name: 'image-' + i + '.png',
    mimeType: 'image/png',
    buffer: Buffer.from(b, 'base64'),
  }))
}

await local(async (p, ctx) => {
  p.setDefaultTimeout(30000)
  const stats = () => p.locator('.field.output,.predsteps').allTextContents()
  const idle = () => p.locator('.loading').waitFor({ state: 'hidden' })
  const ready = async () => {
    await p.locator('.sequence button').nth(3).waitFor()
    await idle()
  }
  const library = p.getByLabel('分析素材')
  const calls = []
  p.on('request', (r) => {
    if (r.method() === 'POST' && new URL(r.url()).search === '?mode=1') calls.push(r.url())
  })
  await p.goto(base + '/?teach=1&order=asc#01')
  await ready()
  assert.equal(p.url(), base + '/#01')
  const expected = await stats()
  assert.equal(await p.locator('.predsteps b').count(), 5)
  assert.equal(await p.locator('.stepper button').count(), 10)
  await btn(p, '综合看板').click()
  await p.waitForURL(base + '/#0')
  assert.equal(await p.getByLabel('数据空间').inputValue(), '0')
  await btn(p, '图片分析').click()
  await ready()
  assert.deepEqual(await stats(), expected)
  await library.selectOption('single')
  await p.getByText(/AI 合成 · 实测/).waitFor()
  await idle()
  assert.equal(await p.locator('.predsteps').count(), 0)
  console.log('OK: 旧入口归一，主看板→图片分析与旧入口结果一致；密集单图不伪造预测')
  const files = await frames(p)
  await p.locator('.viewer input[type=file]').setInputFiles(files[0])
  await p.locator('dialog input[name=consent]').check()
  await p.locator('dialog input[name=synthetic]').check()
  await btn(p, '在本机分析').click()
  await p.getByText(/采集时间未知/).waitFor()
  assert.equal(await p.locator('.predsteps').count(), 0)
  assert.equal(await library.inputValue(), 'local')
  const before = calls.length
  await p.locator('.viewer input[type=file]').setInputFiles(files.reverse())
  await p.locator('dialog input[type=time]').fill('11:10:00')
  await p.getByLabel('采集间隔 (秒)').fill('60')
  await p.getByLabel('导入分析规则').selectOption('sample')
  await p.locator('dialog input[name=synthetic]').check()
  await p.locator('dialog input[name=consent]').check()
  await btn(p, '在本机分析').click()
  await ready()
  assert.equal(calls.length - before, 4)
  assert.match(await p.locator('.viewtools').innerText(), /11:13:00/)
  assert.deepEqual(await stats(), expected)
  await btn(p, '重算本批').click()
  await idle()
  assert.equal(calls.length - before, 8)
  assert.deepEqual(await stats(), expected)
  console.log('OK: 4 张独立导入，重算再发 4 次本机推理：', expected)
  await library.selectOption('1')
  await p.getByText(/AI 分镜/).waitFor()
  await library.selectOption('local')
  await p.getByText(/导入合成图/).waitFor()
  assert.deepEqual(await stats(), expected)
  await btn(p, '综合看板').click()
  await p.locator('.stepper button').first().click()
  await ready()
  assert.equal(await library.inputValue(), 'local')
  if (await p.locator('.materials').count()) {
    await p.locator('.materials').click()
    await p.locator('#guide .actions .blue').click()
    await ready()
    assert.equal(await library.inputValue(), 'local')
    assert.equal(ctx.pages().length, 1)
  }
  assert.match(await p.locator('.viewtools').innerText(), /11:13:00/)
  await submit(p)
  await p.locator('.lesson-progress').waitFor({ state: 'hidden', timeout: 60000 })
  assert.equal(await p.getByLabel('数据空间').inputValue(), '1')
  const events = async (space) =>
    (await (await p.request.get(base + '/api/events?demo=' + space)).json()).rows
  const review = (await events(1)).find((r) => r.m === 1 && r.capture === '11:13:00')
  assert.equal(review.evidence.length, 3)
  assert.equal(review.series.length, 4)
  assert.equal((await events(0)).length, 0)
  await btn(p, '值班日报').click()
  await p.waitForURL(base + '/#report')
  await p.locator('.reportrow', { hasText: review.id }).waitFor()
  await p.getByLabel('数据空间').selectOption('0')
  assert.equal(await p.locator('.reportrow').count(), 0)
  await p.goto(base + '/admin.html#01')
  await p.getByLabel('审计来源').selectOption('1')
  await p.locator('.records .scroll button', { hasText: review.id }).waitFor()
  await p.getByLabel('审计来源').selectOption('0')
  await p.getByText(/当前无送核记录/).waitFor()
  await p.getByText('打开工作台').click()
  await ready()
  assert.equal(p.url(), base + '/#01')
  console.log('OK: 本批切回、材料页往返、附图、看板、日报和后台来源隔离')
})
