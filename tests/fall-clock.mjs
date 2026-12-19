// Physical time test: read each synthetic PNG at its own four-second mark.
// Stagger independent sequences but submit only one batch at a time to the UI.
// No clock mocking, screen fixtures or injected predictions.
import { local, base, btn } from './harness.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const root = process.env.FALL_SET || '演示与提交/03-跨场景验证'
const out = process.env.FALL_OUTPUT || '.runtime/fall-test'
const subset = process.argv[2] || 'test'
const list = JSON.parse(readFileSync(join(root, subset + '.json'))).filter((r) => r.action === 'P')
mkdirSync(out, { recursive: true })
await local(async (p) => {
  await p.goto(base + '/#03')
  await p.locator('.sequence button').first().waitFor()
  await p.locator('.loading').waitFor({ state: 'hidden' })
  assert.equal(await p.getByLabel('持续时长 (秒)').inputValue(), '10')
  const run = [],
    measured = []
  p.on('response', (r) => {
    if (r.url().endsWith('/api/analyze?mode=3')) run.push(r.status())
  })
  const epoch = performance.now()
  const schedule = list.map(async (row, index) => {
    const t = epoch + index * 3500
    const files = [],
      arrivals = []
    let start
    for (let i = 0; i < 4; i++) {
      await wait(Math.max(0, (start ?? t) + 4000 * i - performance.now()))
      if (i === 0) start = performance.now()
      const f = row.images[i]
      const buffer = readFileSync(join(root, subset, row.id, f.name))
      assert.equal(createHash('sha256').update(buffer).digest('hex'), f.sha256)
      files.push({ name: 'image' + i + '.png', mimeType: 'image/png', buffer })
      arrivals.push(Math.ceil(performance.now() - start))
    }
    return { files, arrivals, start }
  })
  for (const [index, item] of schedule.entries()) {
    const { files, arrivals, start } = await item
    const before = run.length
    const site = '演练点位' + (index + 1)
    await p.locator('.viewer input[type=file]').setInputFiles(files)
    await p.locator('dialog input[maxlength="50"]').fill(site)
    await p.locator('dialog input[type=time]').fill('15:00:00')
    await p.getByLabel('采集间隔 (秒)').fill('4')
    await p.locator('dialog input[name=consent]').check()
    await p.locator('dialog input[name=synthetic]').check()
    await btn(p, '在本机分析').click()
    await p.locator('.viewtools', { hasText: site }).waitFor()
    await p.locator('.loading').waitFor({ state: 'hidden' })
    await p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    const hit = await p.locator('.rules h2.amber').isVisible()
    const ms = Math.ceil(performance.now() - start)
    assert.deepEqual(run.slice(before), [200, 200, 200, 200])
    const entry = {
      id: list[index].id,
      arrivalMs: arrivals,
      elapsedMs: ms,
      alert: hit,
      timely: hit && ms <= 15000,
    }
    measured.push(entry)
    console.log(entry.id, arrivals, ms, hit)
    writeFileSync(join(out, subset + '-clock.json'), JSON.stringify(measured, null, 2))
  }
  const valid = measured.filter((x) => x.timely)
  console.log(
    '15 秒内提示',
    valid.length,
    '/',
    list.length,
    '峰值毫秒',
    Math.max(...measured.map((x) => x.elapsedMs)),
  )
  assert.ok(valid.length / list.length >= 0.85)
  assert.ok(measured.every((r) => !r.alert || r.timely))
})
