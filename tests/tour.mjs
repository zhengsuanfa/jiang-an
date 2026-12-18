import { local, btn, base, submit } from './harness.mjs'
import { checklist } from '../web/checklist.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { pad } from '../web/records.mjs'
const dest = process.env.TOUR_DIR || 'docs/倒序讲解'
mkdirSync(dest, { recursive: true })
const results = {}
await local(async (p) => {
  p.on('pageerror', (e) => console.error(e.message))
  p.on('console', (m) => {
    if (m.type() === 'warning' && /react/i.test(m.text())) console.log(m.text().slice(0, 120))
  })
  p.setDefaultTimeout(14000)
  const expect = async (t) => p.getByText(t, { exact: true }).first().waitFor()
  const hit = async (t) => btn(p, t).first().click()
  const snap = async (n) => {
    await p.waitForTimeout(process.env.TEST_MOTION === 'on' ? 670 : 360)
    const name = Number.isInteger(n) ? pad(n) : n
    const stats = await p.locator('.rules h2,.field.output,.predsteps,.reportbody h2').allTextContents()
    const info = {
      stats,
      nFrames: await p.locator('.sequence button').count(),
      nResults: await p.locator('.result').count(),
    }
    console.log(name, stats.join(' '), info.nFrames, info.nResults)
    results[name] = info
    await p.screenshot({ path: dest + '/' + name + '.jpg', type: 'jpeg', quality: 90, fullPage: true })
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1))
  }
  const controls = async (m) => {
    await hit('正常对照')
    await p
      .getByText(/AI 独立对照/)
      .first()
      .waitFor()
    await p.locator('.loading').waitFor({ state: 'hidden' })
    await snap('对照-' + pad(m))
    assert.equal(await p.locator('.sequence button').count(), 4)
    assert.equal(await p.locator('.sequence button.flagged').count(), 0)
    for (let i = 0; i < 4; i++) {
      await p.locator('.sequence button').nth(i).click()
      assert.equal(await p.locator('h2.amber').count(), 0)
    }
  }
  const next = async (m) => {
    await p.keyboard.press('ArrowLeft')
    await p.waitForFunction((n) => location.hash === '#0' + n, m)
    if ([1, 2, 3, 4, 5, 6].includes(m)) {
      await p.locator('.sequence button').first().waitFor()
      await p.locator('.loading').waitFor({ state: 'hidden' })
    }
  }
  try {
    await p.goto(base + '/#0')
    await hit('运行合成样例')
    await p.locator('.event').nth(5).waitFor({ timeout: 45000 })
    await p.locator('.lesson-progress').waitFor({ state: 'hidden' })
    await snap(10)
    const historyVisible = await p
      .locator('.history')
      .evaluate(
        (el) => el.firstElementChild.getBoundingClientRect().top >= el.getBoundingClientRect().top - 1,
      )
    assert.ok(historyVisible, 'first log line clipped')
    assert.equal(checklist.flat().length, 31)
    await hit('讲解单')
    assert.equal(await p.locator('.guide-list details >div').count(), 31)
    await hit('关闭')
    const records = async () => (await (await p.request.get(base + '/api/events?demo=1')).json()).rows
    const events = await records()
    assert.equal(events.length, 6)
    assert.ok(events.every((e) => e.s === 0 && e.lesson))
    assert.deepEqual(
      events.find((e) => e.m === 4).evidence.map((x) => x.offset),
      [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5],
    )
    assert.equal(events.find((e) => e.m === 6).evidence.length, 1)
    assert.equal(events.find((e) => e.m === 5).series.length, 4)
    await p.locator('.event').first().click()
    await p
      .getByText(/查看时序证据/)
      .first()
      .click()
    await p.locator('.proof').waitFor()
    assert.equal(await p.locator('.proof canvas[role=img]').count(), 10)
    await snap('10-证据')
    await hit('关闭')
    await hit('确认')
    await p.locator('.inspector .tag.s1').waitFor()
    await p.locator('.acts button.primary').click()
    await p.locator('.inspector .tag.s2').waitFor()
    await p.locator('.event').nth(1).click()
    await p.locator('.acts button', { hasText: '误报' }).click()
    await p.locator('.inspector .tag.s3').waitFor()
    await hit('值班日报')
    await p.locator('.reportrow').first().waitFor()
    await snap('10-日报')
    await next(9)
    await p.locator('.result').first().waitFor()
    await snap(9)
    await p.getByLabel('摄像头').selectOption('2')
    assert.ok((await p.locator('.result').count()) >= 1)
    const [zip] = await Promise.all([
      p.waitForEvent('download'),
      p.getByRole('button', { name: /导出 .* 张/ }).click(),
    ])
    assert.equal(await zip.failure(), null)
    await next(8)
    await expect('需在允许时段开启')
    await hit('手动开启 15 分钟')
    await expect('持续遮挡待复核')
    await snap(8)
    await hit('大件包裹')
    await expect('大件包裹待复核')
    await snap('08-大件')
    await controls(8)
    await hit('关闭提示')
    await expect('需在允许时段开启')
    await next(7)
    await p.locator('.result').first().waitFor()
    await snap(7)
    assert.equal(await p.locator('.stop:not(.muted)').count(), 4)
    const times = await p.locator('.result time').allTextContents()
    assert.deepEqual(times, [...times].sort())
    await hit('播放路线')
    if (process.env.TEST_MOTION === 'on') {
      const hop = p.locator('.route-hop')
      await hop.waitFor({ timeout: 1100 })
      const first = await hop.boundingBox()
      await p.waitForTimeout(260)
      const second = await hop.boundingBox()
      assert.ok(first && second && second.x > first.x, 'route cursor did not advance')
    }
    await p.waitForFunction(
      (t) => document.querySelector('.result.active time')?.textContent === t,
      times[1],
    )
    assert.equal(await p.locator('.result.active time').innerText(), times[1])
    await hit('暂停路线')
    await p.locator('.route-hop').waitFor({ state: 'detached' })
    await p.locator('.sample select').selectOption('物品')
    await snap('07-行李')
    assert.ok((await p.locator('.result').count()) >= 3)
    await next(6)
    await expect('疑似刀具类物品')
    await snap(6)
    await hit('放大候选')
    await expect('物品局部放大')
    await hit('关闭')
    for (const i of [1, 2, 3]) {
      await p.locator('.sequence button').nth(i).click()
      assert.equal(await p.locator('h2.amber').count(), 0)
    }
    await controls(6)
    await next(5)
    await snap(5)
    await p.locator('.sequence button').nth(2).click()
    await p.locator('h2', { hasText: '人数突增' }).waitFor()
    await p.getByLabel('开始时段').fill('15:00')
    await p.getByLabel('结束时段').fill('16:00')
    await p.getByRole('switch').last().check()
    await hit('保存设置')
    await expect('白名单时段 · 不提示')
    assert.ok(await btn(p, '提交人工复核').isDisabled())
    p.once('dialog', (dialog) => dialog.accept())
    await hit('恢复预设')
    await expect('人数突增 · 持续围聚')
    await next(4)
    await snap(4)
    assert.equal(await p.locator('.toast').count(), 0, 'stale status after task switch')
    assert.equal(await p.locator('.sequence button').count(), 12)
    await expect('疑似激烈接触 · 待甄别')
    await controls(4)
    await next(3)
    await snap(3)
    await expect('疑似持续倒地')
    await p.locator('.sequence button').first().click()
    assert.equal(await p.locator('h2.amber').count(), 0)
    await controls(3)
    await next(2)
    await snap(2)
    await expect('疑似驶入禁行区 · 疑似快速穿行')
    await next(1)
    await snap(1)
    assert.equal(await p.locator('.predsteps b').count(), 5)
    await p.getByLabel('红色阈值').fill('2.6')
    await hit('保存设置')
    await expect('红色预警')
    p.once('dialog', (dialog) => dialog.accept())
    await hit('恢复预设')
    await expect('橙色预警')
    await hit('综合看板')
    await p.locator('.event').first().waitFor()
    assert.equal((await records()).length, 6)
    for (const m of [9, 8, 7]) {
      await p.goto(base + '/#0' + m)
      if (m === 8) {
        await hit('手动开启 15 分钟')
        await expect('持续遮挡待复核')
        await hit('提交人工复核')
      } else {
        await p.locator('.result').first().waitFor()
        await hit('复核当前图')
      }
      await p.locator('dialog input[type=checkbox]').check()
      await hit('提交并查看记录')
      await p.locator('.inspector').waitFor()
    }
    const submitted = await records()
    assert.deepEqual(submitted.map((e) => e.m).sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9])
    const localData = await (await p.request.get(base + '/api/events?demo=0')).json()
    assert.equal(localData.rows.length, 0)
    await snap('10-九路复核')
    for (const m of [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]) {
      await p.setViewportSize({ width: 390, height: 844 })
      await p.goto(base + '/#' + (m === 10 ? '0' : pad(m)))
      if (m === 10) {
        if (await p.locator('.board.detailed .back').isVisible())
          await p.locator('.board.detailed .back').click()
        await p.locator('.feed .event').first().waitFor()
      } else if (m === 7 || m === 9) {
        await p.locator('.result').first().waitFor()
      } else {
        await p.locator('.rules h2').waitFor()
        if (m === 8) await expect('需在允许时段开启')
        else await p.locator('.sequence button').first().waitFor()
        await p.locator('.loading').waitFor({ state: 'hidden' })
      }
      await p.waitForTimeout(450)
      if (m === 4) {
        const strip = p.locator('.sequence')
        await hit('逐张回看')
        await p.waitForFunction(
          () => document.querySelector('.sequence button.selected time').textContent === '15:00:07',
        )
        await hit('暂停')
        await p.waitForTimeout(480)
        assert.ok(
          await strip.evaluate((el) => {
            const current = el.querySelector('button.selected').getBoundingClientRect(),
              b = el.getBoundingClientRect()
            return el.scrollLeft > 0 && current.left >= b.left - 1 && current.right <= b.right + 1
          }),
          'filmstrip did not follow selected frame',
        )
      }
      if (m === 7) {
        assert.ok(
          await p.locator('.anchors').evaluate((el) => {
            const labels = Array.from(el.querySelectorAll('button'), (b) => b.getBoundingClientRect())
            return labels.every((a, i) =>
              labels
                .slice(i + 1)
                .every(
                  (b) =>
                    a.right <= b.left || b.right <= a.left || a.top >= b.bottom || b.top >= a.bottom,
                ),
            )
          }),
          'overlapping mobile route labels',
        )
      }
      assert.ok(
        await p.evaluate(() => document.body.scrollWidth <= innerWidth + 1),
        'mobile overflow ' + m,
      )
      if ([10, 7, 1].includes(m)) await snap('mobile-' + pad(m))
    }
  } catch (e) {
    console.error((await p.locator('body').innerText()).slice(0, 540))
    await p.screenshot({
      path: process.env.TOUR_DIR ? dest + '/err.png' : '.runtime/err.png',
      fullPage: true,
    })
    throw e
  }
})
writeFileSync(
  dest + '/课堂分镜回归.json',
  JSON.stringify(
    {
      time: new Date().toISOString(),
      source: '合成分镜与教学时间，只核验流程，不计入真实识别准确率。',
      results,
    },
    null,
    1,
  ),
)
console.log('OK: reverse tour, actual inference in disposable browser and database')
