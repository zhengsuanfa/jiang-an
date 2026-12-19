// End-to-end, not a replay of stored detections. Only test inputs come from the manifest.
// Validation labels stay in Node. The browser receives only PNG bytes and a synthetic clock.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { local, base, btn } from './harness.mjs'
const root = process.env.FALL_SET || '演示与提交/03-跨场景验证'
const subset = process.argv[2] || 'test'
const out = process.env.FALL_OUTPUT || '.runtime/fall-test'
mkdirSync(out, { recursive: true })
const sha = (b) => createHash('sha256').update(b).digest('hex')
const manifest = readFileSync(join(root, subset + '.json'))
const cases = JSON.parse(manifest)
const seen = new Set()
const names = { P: '水平倒地', s: '坐下', q: '蹲下', c: '蹲姿拍照', b: '系鞋带' }
for (const row of cases) {
  assert.ok(names[row.action])
  assert.equal(row.images.length, 4)
  for (const f of row.images) {
    assert.equal(sha(readFileSync(join(root, subset, row.id, f.name))), f.sha256)
    assert.ok(!seen.has(f.sha256))
    seen.add(f.sha256)
  }
}
const results = []
await local(async (p) => {
  p.setDefaultTimeout(24000)
  await p.goto(base + '/#03')
  const sequence = p.locator('.sequence button')
  await sequence.first().waitFor()
  await p.locator('.loading').waitFor({ state: 'hidden' })
  const check = p.getByLabel('持续时长 (秒)')
  assert.equal(await check.inputValue(), '10')
  const requests = []
  p.on('response', (r) => {
    if (r.url().endsWith('/api/analyze?mode=3')) requests.push(r.status())
  })
  for (const [index, row] of cases.entries()) {
    const place = '合成点位 ' + String(index + 1).padStart(2, '0')
    const files = row.images.map((f, i) => ({
      name: 'frame' + i + '.png',
      mimeType: 'image/png',
      buffer: readFileSync(join(root, subset, row.id, f.name)),
    }))
    const start = requests.length
    await p.locator('.viewer input[type=file]').setInputFiles(files)
    await p.locator('dialog input[maxlength="50"]').fill(place)
    await p.locator('dialog input[type=time]').fill('15:00:00')
    await p.getByLabel('采集间隔 (秒)').fill('4')
    await p.locator('dialog input[name=consent]').check()
    await p.locator('dialog input[name=synthetic]').check()
    await p.evaluate(() =>
      document.querySelector('dialog form').addEventListener(
        'submit',
        () => {
          window.startedAt = performance.now()
        },
        { once: true },
      ),
    )
    await btn(p, '在本机分析').click()
    await p.locator('.viewtools', { hasText: place }).waitFor()
    await p.locator('.loading').waitFor({ state: 'hidden' })
    const metrics = await p.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const el = document.querySelector('.stage canvas[role=img]')
      return {
        ms: Math.ceil(performance.now() - window.startedAt),
        pic: !!el?.width && !!el?.height,
        flags: [...document.querySelectorAll('.sequence button')].map((b) =>
          b.classList.contains('flagged'),
        ),
        stamp: document.querySelector('.fall-card time')?.innerText,
        heading: document.querySelector('.rules h2')?.innerText,
        location: document.querySelector('.fall-card')?.innerText || '',
      }
    })
    assert.equal(await p.getByLabel('分析素材').inputValue(), 'local')
    assert.deepEqual(requests.slice(start), [200, 200, 200, 200])
    assert.equal(metrics.flags.length, 4)
    const alert = metrics.flags.indexOf(true)
    const item = {
      id: row.id,
      expected: names[row.action],
      positive: row.action === 'P',
      alert: alert !== -1,
      durationAtAlert: alert === -1 ? null : alert * 4,
      batchMs: metrics.ms,
      delayMs: alert === -1 ? null : 12000 + metrics.ms,
      evidence:
        alert === -1
          ? null
          : metrics.pic &&
            metrics.location.includes(place) &&
            metrics.stamp === '15:00:' + String(alert * 4).padStart(2, '0') &&
            metrics.heading === '疑似持续倒地',
      labels: [],
      flags: metrics.flags,
    }
    if (item.alert) {
      await btn(p, '提交人工复核').click()
      await p.locator('dialog .picture canvas').first().waitFor()
      item.evidence &&=
        (await p.locator('dialog input[name=place]').inputValue()) === place &&
        (await p.locator('dialog time').innerText()) === metrics.stamp &&
        (await p.locator('dialog form').innerText()).includes('附图 3 张')
      await p.keyboard.press('Escape')
      await p.locator('dialog').waitFor({ state: 'hidden' })
    }
    if (index < 4 || item.alert !== item.positive)
      await p.screenshot({ path: join(out, row.id + '.jpg'), quality: 90 })
    for (let i = 0; i < 4; i++) {
      await sequence.nth(i).click()
      const stats = await p.locator('.rules .output strong').allTextContents()
      item.labels.push(stats[2])
    }
    results.push(item)
    console.log(
      row.id,
      item.expected,
      item.alert ? 'ALERT' : '-',
      item.batchMs,
      item.labels.join('/'),
      item.evidence,
    )
    writeFileSync(join(out, subset + '-rows.json'), JSON.stringify(results, null, 2))
  }
  assert.equal(requests.length, 4 * cases.length)
})
const events = results.filter((r) => r.positive),
  normal = results.filter((r) => !r.positive)
const hit = events.filter((r) => r.alert),
  falseAlarm = normal.filter((r) => r.alert)
const actions = normal.flatMap((r) => r.labels.map((x) => x === r.expected))
const times = results.map((x) => x.batchMs).sort((a, b) => a - b)
const report = {
  date: new Date(),
  source:
    'AI 合成分镜，每组 4 张以 4 秒等间隔导入，计时为设定的 12 秒采样窗加实测整批提交至界面完成的时间。不是人员真实跌倒到现场到达的时间。',
  manifest: sha(manifest),
  events: events.length,
  hit: hit.length,
  normal: normal.length,
  falseAlarm: falseAlarm.length,
  recall: hit.length / events.length,
  falseRate: falseAlarm.length / normal.length,
  timely: hit.filter((x) => x.durationAtAlert > 10 && x.delayMs <= 15000).length,
  maxAlertMs: hit.length ? Math.max(...hit.map((r) => r.delayMs)) : null,
  complete: hit.filter((x) => x.evidence).length,
  frameActions: actions.length,
  actionCorrect: actions.filter(Boolean).length,
  medianBatchMs: times[Math.floor(times.length / 2)],
  maxBatchMs: times.at(-1),
}
console.log(JSON.stringify(report))
writeFileSync(join(out, subset + '-report.json'), JSON.stringify({ ...report, results }, null, 2))
assert.ok(
  report.recall >= 0.85 &&
    report.falseRate <= 0.1 &&
    report.timely === hit.length &&
    report.complete === hit.length,
  '未满足自测门槛',
)
