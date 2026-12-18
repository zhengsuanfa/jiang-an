// Actual UI in a disposable database, using only the distributed AI artwork.
// Never compute benchmark metrics from these pictures.
import { local, base, btn, submit, enable8, loadArchive } from './harness.mjs'
import { pad, stamp } from '../web/records.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dest = 'docs/验收/运行截图'
mkdirSync(dest, { recursive: true })
const counts = Array(11).fill(0)
await local(async (p) => {
  async function snap(m, label) {
    const n = ++counts[m]
    await p.waitForTimeout(400)
    assert.equal(await p.locator('.broken').count(), 0)
    const path = dest + '/' + pad(m) + '-' + n + '-' + label + '.jpg'
    await p.screenshot({ path, type: 'jpeg', quality: 90, fullPage: true })
    console.log(path)
  }
  await snap(10, '空库三维街区')
  for (const m of [1, 2, 3, 4, 5, 6, 8]) {
    await p.goto(base + '/#' + m)
    await p
      .locator('.rules .ref')
      .getByText('#' + pad(m), { exact: true })
      .or(p.locator('.rules .ref', { hasText: '#' + pad(m) }))
      .first()
      .waitFor()
    await p.locator('.loading').waitFor({state:'hidden'})
    await snap(m, m===8?'默认关闭':'合成分镜实测')
    if (m === 8) await enable8(p)
    await p.getByLabel('分析素材').selectOption('single')
    await p.getByText(/AI 合成 · 实测/).waitFor()
    if (m === 1) await btn(p, '全图统计').click()
    await snap(m, '本机实测')
    await btn(p, '查看大图').first().click()
    await snap(m, '大图核查')
    await btn(p, '关闭').click()
    if (m === 1) await btn(p, '热力图').click()
    else if (m === 2) await btn(p, '禁行区').click()
    else if (m === 5) await btn(p, '排队区').click()
    else if (m === 6) await btn(p, '框选放大').click()
    else await btn(p, '原图').click()
    await snap(m, '对照与规则')
    if ([2, 5, 6].includes(m)) await btn(p, '取消').click()
    await btn(p, '提交人工复核').click()
    await snap(m, '复核资料')
    await p.locator('dialog input[type=checkbox]').check()
    await btn(p, '提交并查看记录').click()
    await p.locator('.inspector').waitFor()
  }
  await p.locator('.event').last().click()
  await snap(10, '列表与三维联动')
  await p.locator('.acts').getByText('确认', { exact: true }).click()
  await p.locator('.inspector .tag.s1').waitFor()
  await btn(p, '平面').click()
  await snap(10, '确认与平面点位')
  await p.locator('.acts button.primary', { hasText: '已处置' }).click()
  await p.locator('.inspector .tag.s2').waitFor()
  await snap(10, '处置记录')
  await p.goto(base + '/#report')
  await p.locator('.reportrow').first().waitFor()
  await snap(10, '合成实测日报')
  await p.goto(base + '/#9')
  await p.locator('.query').waitFor()
  await snap(9, '空图库')
  const img = 'public/art/archive.png'
  await loadArchive(p, img, 1, stamp().slice(11))
  await snap(9, '合成素材索引')
  await p.getByLabel('图片描述').fill('有人')
  await btn(p, '搜索').click()
  await snap(9, '中文搜索')
  await p.getByLabel('摄像头').selectOption('1')
  await snap(9, '点位过滤')
  await btn(p, '重置').click()
  await p.locator('.result .expand').first().click()
  await snap(9, '原图核查')
  await btn(p, '关闭').click()
  await p.goto(base + '/#7')
  await p.locator('.trace').waitFor()
  await snap(7, '外观检索')
  await btn(p, '设置点位').click()
  await snap(7, '编辑点位')
  await btn(p, '保存').click()
  await p.locator('.sample input[type=file]').setInputFiles(img)
  await p.locator('.sample canvas').first().waitFor()
  await snap(7, '合成参考图')
  await btn(p, '框选').click()
  await snap(7, '局部框选')
  await btn(p, '取消').click()
  await p.locator('.trace select').last().selectOption('人员外观')
  await snap(7, '衣着色块')
  for (const n of counts.slice(1)) assert.equal(n, 5)
})
writeFileSync(
  dest + '/说明.txt',
  '仅用于界面演示。图片均为内置 AI 合成素材，结果由本机模型实际推理；图库使用导入时间，未绑定真实摄像头。处置步骤为隔离库中的人工流程测试。非验收准确率、真实事件或跨点位证据。\n',
)
