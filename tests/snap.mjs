import { chromium } from 'playwright-core'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const ctx = await b.newContext(),
    p = await ctx.newPage()
  p.on('pageerror', (e) => console.log('pageerror', String(e)))
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 200))
  })
  for (const entry of process.argv.slice(2)) {
    const [id, w, h] = entry.split(':').map(Number)
    await p.setViewportSize({ width: w, height: h })
    await p.goto('http://127.0.0.1:' + (process.env.PORT || 4611) + '/#' + id)
    await p.waitForTimeout(1250)
    await p.screenshot({ path: '.runtime/' + id + '-' + w + '.png', fullPage: true })
    console.log(
      id,
      w,
      await p.evaluate(() => [
        document.body.scrollWidth,
        document.body.scrollHeight,
        document.querySelector('.inspect-body')?.clientHeight,
        document.querySelector('.inspect-body')?.scrollHeight,
        document.querySelectorAll('canvas').length,
      ]),
    )
  }
} finally {
  await b.close()
}
