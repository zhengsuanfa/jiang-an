import assert from 'node:assert/strict'
import { local, base } from './harness.mjs'

// localhost -> 127.0.0.1 makes Chrome perform a real cross-site link click.
// Only the page containing the link is a fixture. The target is the local app.
await local(async (page) => {
  const from = base.replace('127.0.0.1', 'localhost') + '/test-link'
  await page.route(from, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<a id="open" href="${base}/?teach=1#10">Open</a>
             <a id="records" href="${base}/api/events?demo=1">Records</a>`,
    }),
  )
  async function clickLink(selector) {
    await page.goto(from)
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().isNavigationRequest()),
      page.locator(selector).click(),
    ])
    return response.status()
  }
  assert.equal(await clickLink('#records'), 403)
  assert.equal(await clickLink('#open'), 200)
  await page.waitForURL(base + '/#0')
  await page.getByLabel('数据空间').selectOption('1')
  await page.getByRole('button', { name: '讲解单' }).waitFor()
  await page.locator('.event').nth(5).waitFor({ timeout: 45000 })
  assert.equal((await page.reload()).status(), 200)
  await page.locator('.event').nth(5).waitFor()
  await page.keyboard.press('ArrowLeft')
  await page.waitForURL(base + '/#09')
  await page.locator('.result').first().waitFor()
  console.log('OK: cross-site link → #10 → reload → #09; direct cross-site records blocked')
})
