import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { local, btn } from './harness.mjs'

const out = process.env.TOUR_DIR || '.runtime/finish'
mkdirSync(out, { recursive: true })
await local(async (p) => {
  const checks = []
  const pass = (text) => {
    console.log(text)
    checks.push(text)
  }
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await btn(p, '动态回放').click()
  await p.locator('.rx-tick').waitFor()
  const ai = p.getByLabel('样本来源')
  await ai.selectOption('ai')
  await p.getByLabel('播放速度').selectOption('4')
  await p.waitForFunction(() => Number(document.querySelector('.rx-controls input').value) >= 9)
  await btn(p, '暂停').click()
  await p.waitForTimeout(620)
  const card = p.locator('.rx-review')
  const box = await card.boundingBox()
  await p.mouse.move(box.x + 4, box.y + 30)
  await p.waitForFunction(() =>
    document
      .querySelector('.rx-review')
      .style.getPropertyValue('--edge-light')
      .includes('radial-gradient'),
  )
  const p1 = await card.evaluate((n) => n.style.getPropertyValue('--edge-light'))
  await p.mouse.move(box.x + 85, box.y + 2)
  await p.waitForFunction(
    (previous) =>
      document.querySelector('.rx-review').style.getPropertyValue('--edge-light') !== previous,
    p1,
  )
  assert.equal(await p.locator('.rx-tick').count(), 0)
  pass('4 倍速推进、暂停清除计时、边框高光随指针变化')
  await p.screenshot({ path: out + '/动态回放.jpg', quality: 90 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.waitForFunction(
    () => !document.querySelector('.rx-review').style.getPropertyValue('--edge-light'),
  )
  await p.reload()
  await btn(p, '播放').waitFor()
  assert.equal(await p.locator('.rx-tick').count(), 0)
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0)
  pass('减少动态效果：回放不自启，关闭边缘高光与页面动画')
  await btn(p, '实测报告').click()
  const tab = p.getByRole('button', { name: /密集版回归/ })
  await tab.waitFor()
  {
    const first = await p.locator('.measure strong').first().innerText()
    assert.match(first, /^[\d.]+%$/)
    await p.screenshot({ path: out + '/实测报告.jpg', quality: 90 })
    pass('实测面板优先展示密集版回归数据：' + first)
  }
  await btn(p, '关闭').click()
  await btn(p, '返回复核看板').click()
  await btn(p, '分析模块 · 09').click()
  await p.locator('.stage .picture').waitFor()
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: width > 1100 ? 900 : 844 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    const fields = await p
      .locator('.density-limits input')
      .evaluateAll((a) => a.map((e) => e.getBoundingClientRect().width))
    assert.equal(fields.length, 4)
    assert.ok(
      fields.every((n) => n >= 50),
      'threshold width ' + width + ' ' + fields.join(),
    )
  }
  pass('四级阈值控件：320–1440 像素 6 种宽度均可见、无页面横向溢出')
  writeFileSync(out + '/动效检查.json', JSON.stringify({ date: new Date(), checks }, null, 2))
})
