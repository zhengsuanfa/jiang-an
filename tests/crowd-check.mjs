import fs from 'node:fs'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { foot, inside, area } from '../web/logic.mjs'
import { sameBox } from '../web/dense.mjs'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:' + (process.env.PORT || 4642)
const dir = process.env.PROOFDIR || '.runtime/dense/'
const prev = '.runtime/dense/baseline.json'
const approx = [
  [0.25, 0.44],
  [0.77, 0.52],
  [0.88, 0.96],
  [0.133, 0.96],
]
const old = (fs.existsSync(prev) ? JSON.parse(fs.readFileSync(prev)).objects : []).filter(
  (b) => b.label === 'person',
)
fs.mkdirSync(dir, { recursive: true })
// Portable engine returns proposals for browser-side tiling. Recompute the
// merge using the actual tile responses to check the two UI counts.
const check = await build({
  entryPoints: ['submission01/src/counter.mjs'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'counter',
})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.25 })
  p.setDefaultTimeout(12000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const url = base + '/#01'
  const grab = async (f) => {
    await p.mouse.move(1, 1)
    await p.waitForTimeout(300)
    await p.screenshot({ path: dir + f + '.jpg', quality: 92, fullPage: true })
  }
  const hit = (name) => p.getByRole('button', { name, exact: true }).click()
  const stats = async () => p.locator('.field.output strong').allTextContents()
  const result = []
  for (const [name, zone] of [
    ['默认', area],
    ['近似框', approx],
  ]) {
    await p.goto(url)
    await p.evaluate((area) => {
      localStorage.removeItem('rules-v5-1')
      localStorage.setItem('rules-v4-1', JSON.stringify({ area, limits: [1.5, 2.5, 3.5], meters: 60 }))
    }, zone)
    await p.reload()
    await p.locator('.sequence button').first().waitFor()
    const tiles = []
    const onResponse = (r) => {
      if (r.url().endsWith('mode=1&tile=1')) tiles.push(r.json())
    }
    p.on('response', onResponse)
    const [r] = await Promise.all([
      p.waitForResponse((res) => res.url().endsWith('api/analyze?mode=1')),
      p.getByLabel('分析素材').selectOption('single'),
    ])
    await p.getByText(/AI 合成 · 实测/).waitFor()
    p.off('response', onResponse)
    const x = await r.json()
    if (x.proposals) {
      await p.evaluate(check.outputFiles[0].text + ';window.scanCheck=counter.scanDense')
      const merged = await p.evaluate(
        async ({ model, tiles }) => {
          const image = new Image()
          image.src = '/art/crowd.png'
          await image.decode()
          const canvas = document.createElement('canvas')
          const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
          canvas.width = image.width * scale
          canvas.height = image.height * scale
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
          const result = await window.scanCheck(canvas, model, async () => tiles.shift())
          return { objects: result.boxes, denseTiles: result.denseTiles, elapsed: result.elapsed }
        },
        { model: { ...x.proposals, elapsed: x.elapsed }, tiles: await Promise.all(tiles) },
      )
      assert.equal(merged.denseTiles, tiles.length)
      assert.ok(merged.denseTiles > 0)
      Object.assign(x, merged)
    }
    const b = x.objects.filter((o) => o.label === 'person'),
      n = b.filter((o) => inside(foot(o), zone)).length
    const before = old.filter((o) => inside(foot(o), zone)).length
    await p.locator('.viewtools .aqua').waitFor()
    const displayed = await stats()
    console.log(name, displayed, x.denseTiles, x.elapsed)
    assert.equal(parseInt(displayed[0]), n)
    assert.equal(parseInt(displayed[1]), b.length)
    assert.ok(b.length > 100 && n > 80)
    assert.ok(b.every((o, i) => !b.slice(0, i).some((v) => sameBox(o, v))))
    const total = await p.locator('.viewtools .aqua').innerText()
    result.push({
      name,
      zone,
      beforeAll: old.length,
      before,
      area: n,
      full: b.length,
      elapsed: x.elapsed,
      total,
      tiles: x.denseTiles,
    })
    await grab(name + '-热力')
    await hit('检测框')
    await grab(name + '-标框')
    await hit('全图统计')
    assert.equal(parseInt((await stats())[0]), b.length)
  }
  assert.deepEqual(errors, [])
  fs.writeFileSync(
    dir + '客流复测.json',
    JSON.stringify(
      {
        input: 'public/art/crowd.png',
        source: '内置 AI 合成图，没有人工真值。近似框根据截图位置重画，非用户浏览器精确配置。',
        result,
      },
      null,
      2,
    ),
  )
} finally {
  await browser.close()
}
