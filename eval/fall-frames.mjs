import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
const root = process.env.FALL_SET || '演示与提交/03-跨场景验证'
const { boards } = JSON.parse(readFileSync(join(root, '设计与生成词.json')))
const subset = process.argv[2] || 'dev'
const hash = (data) => createHash('sha256').update(data).digest('hex')
const app = await build({
  entryPoints: ['web/lesson.mjs'],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'lesson',
})
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage()
  await p.setContent('<input type="file">')
  await p.evaluate(app.outputFiles[0].text + ';window.extract=lesson.cell')
  const data = [],
    seen = new Set()
  for (const board of boards.filter((x) => x.id.startsWith(subset))) {
    const f = join(root, '原始图板', board.id + '.png')
    assert.ok(existsSync(f), f)
    await p.locator('input').setInputFiles(f)
    const assets = await p.evaluate(async () => {
      const file = document.querySelector('input').files[0]
      const url = URL.createObjectURL(file)
      try {
        const images = []
        for (let i = 0; i < 16; i++) {
          const frame = await window.extract(url, i)
          images.push(frame.toDataURL('image/png').split(',')[1])
        }
        return images
      } finally {
        URL.revokeObjectURL(url)
      }
    })
    for (const [i, caseData] of board.rows.entries()) {
      const id = board.id + '-' + (i + 1)
      const dir = join(root, subset, id)
      mkdirSync(dir, { recursive: true })
      const images = assets.slice(4 * i, 4 * i + 4).map((src, k) => {
        const b = Buffer.from(src, 'base64'),
          sha256 = hash(b)
        assert.ok(!seen.has(sha256), 'duplicate: ' + id)
        seen.add(sha256)
        const name = String(k + 1) + '_1500' + String(k * 4).padStart(2, '0') + '.png'
        writeFileSync(join(dir, name), b)
        return { name, sha256 }
      })
      data.push({ id, ...caseData, images })
    }
  }
  assert.ok(data.length)
  writeFileSync(join(root, subset + '.json'), JSON.stringify(data, null, 2))
  console.log(subset, data.length, 'sequences,', seen.size, 'unique images')
} finally {
  await browser.close()
}
