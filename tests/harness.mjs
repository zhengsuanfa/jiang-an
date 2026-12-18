import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
export const base = 'http://127.0.0.1:' + (process.env.TEST_PORT || 4621)
export const btn = (p, name) => p.getByRole('button', { name, exact: true })
export async function local(test) {
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: process.env.TEST_APP || process.cwd(),
    env: { ...process.env, PORT: new URL(base).port, TEST_DB: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  let b
  try {
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => {
        throw Error('isolated server failed')
      }),
    ])
    b = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader'],
    })
    const ctx = await b.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: process.env.TEST_MOTION === 'on' ? 'no-preference' : 'reduce',
      acceptDownloads: true,
    })
    const errors = []
    ctx.setDefaultTimeout(14000)
    await ctx.route('**/*', (route) => {
      const u = route.request().url()
      if (u.startsWith(base + '/') || /^(blob:|data:)/.test(u)) return route.continue()
      errors.push('unexpected external request')
      return route.abort()
    })
    ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
    const p = await ctx.newPage()
    p.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text().slice(0, 140))
    })
    await p.goto(base)
    await p.getByText('引擎就绪').waitFor()
    await test(p, ctx)
    assert.deepEqual(errors, [])
  } finally {
    await b?.close()
    child.kill('SIGTERM')
  }
}
export async function analyze(p, file, time = '12:00:00') {
  await btn(p, '导入图片').waitFor()
  await p.locator('.loading').waitFor({ state: 'hidden' })
  await p.locator('input[type=file]').first().setInputFiles(file)
  await p.locator('dialog input[type=time]').fill(time)
  await p.locator('dialog input[name=consent]').check()
  await btn(p, '在本机分析').click()
  await p.locator('.viewtools .aqua').waitFor()
  await p.locator('.loading').waitFor({ state: 'hidden' })
}
export async function submit(p) {
  await btn(p, '提交人工复核').click()
  await p.locator('dialog input[type=checkbox]').check()
  await btn(p, '提交并查看记录').click()
  await p.locator('.inspector').waitFor()
}
export async function loadArchive(p, files, cam, at) {
  await p.waitForFunction(
    () => document.querySelector('.searchbar input[type=file]')?.disabled === false,
  )
  await p.locator('.searchbar input[type=file]').first().setInputFiles(files)
  await p.locator('dialog select').selectOption(String(cam))
  await p.locator('dialog input[type=time]').fill(at)
  await p.locator('dialog input[type=checkbox][required]').check()
  await btn(p, '保存并建立索引').click()
  await p.getByText('已添加至本地图库', { exact: true }).waitFor()
  await p.waitForFunction(() => !document.querySelector('.searchbar input[type=file]').disabled)
}
export async function enable8(p) {
  await p.getByLabel('开始时段').fill('00:00')
  await p.getByLabel('结束时段').fill('23:59')
  await p.getByRole('switch').check()
  await btn(p, '保存设置').click()
  await p.waitForFunction(() => !document.querySelector('.viewer input[type=file]').disabled)
}
