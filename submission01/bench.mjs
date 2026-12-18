import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dest = '提交-密集版/01-大客流风险识别与预警/03-实测记录/'
const origin = 'http://127.0.0.1:4631/'
const hash = (b) => createHash('sha256').update(b).digest('hex')
const code = (
  await build({
    stdin: {
      contents:
        "import {count} from './submission01/src/counter.mjs';window.measure=async blob=>{const a=await count(blob);return [a.points.length,a.elapsed,a.total,a.denseTiles]}",
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
  })
).outputFiles[0].text
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage()
  await p.route('**/*', (r) => {
    const url = r.request().url()
    if (url === origin) return r.fulfill({ contentType: 'text/html', body: '<html></html>' })
    if (url.startsWith(origin + 'test/'))
      return r.fulfill({
        contentType: 'image/jpeg',
        path: '.runtime/bench/images/' + url.split('/').pop(),
      })
    if (url === origin + 'count') return r.continue()
    return r.abort()
  })
  await p.goto(origin)
  await p.addScriptTag({ content: code })
  for (let i = 0; i < 4; i++) {
    await p.route(origin + 'frame' + i + '.png', (r) => r.continue())
    console.log(i, await p.evaluate(async (url) => window.measure(url), '/frame' + i + '.png'))
  }
  await p.route(origin+'crowd.png',r=>r.continue())
  const dense = await p.evaluate(()=>window.measure('/crowd.png'))
  console.log('Dense stress:',dense)
  const result = {
    denseDemo:{input:'crowd.png',source:'AI 合成压力测试；无标注，不进入准确率',full:dense[0],engine:dense[1],ms:dense[2],tiles:dense[3]},
    date: new Date().toISOString(),
    browser: b.version(),
    model: hash(read('models/rt.onnx')),
    program: hash(read('提交-密集版/01-大客流风险识别与预警/01-离线程序/bin/crowd')),
    counter: hash(read('submission01/src/counter.mjs')),
    samples: [],
  }
  for (const [name, a, truth, check] of [
    [
      '开发回归',
      '样本与题单',
      'bc9266b0e02c8796c039c1301c0924077e4c66bb962efa1e1951a4e9bf5208e9',
      '图像校验',
    ],
    [
      '增补复测',
      '增补盲测',
      '69256f66e0f04842bb2ed9b4c2a19477417d9f34d290c44405b95e15aa2d9d34',
      '增补校验',
    ],
  ]) {
    const bytes = read('docs/验收/' + a + '.json')
    assert.equal(hash(bytes), truth)
    const selection = JSON.parse(bytes).rows.filter((r) => r.groups.includes('crowd'))
    const records = []
    for (const { id, file, credit, url, license, labels } of selection) {
      const f = '.runtime/bench/images/' + file,
        sha256 = hash(read(f))
      assert.ok(read('docs/验收/' + check + '.sha256', 'utf8').includes(sha256 + '  ' + f))
      const [pred, engine, ms, tiles] = await p.evaluate(
        async (url) => window.measure(await (await fetch(url)).blob()),
        origin + 'test/' + file,
      )
      const gt = labels.filter((l) => l.label === 'person').length
      records.push({
        id,
        gt,
        pred,
        ape: Math.abs(pred - gt) / gt,
        tiles,
        engine,
        ms,
        credit,
        url,
        license,
        sha256,
      })
    }
    const t = records.map((x) => x.ms).sort((a, b) => a - b)
    const n = t.length
    const stats = {
      name,
      n,
      mape: records.reduce((s, x) => s + x.ape, 0) / n,
      within10: records.filter((x) => x.ape <= 0.1).length,
      median: (t[Math.floor((n - 1) / 2)] + t[Math.floor(n / 2)]) / 2,
      p95: t[Math.ceil(n * 0.95) - 1],
      max: t.at(-1),
      within1000: t.filter((x) => x <= 1000).length,
    }
    console.log(stats)
    result.samples.push({ stats, records })
  }
  write(dest + '全图计数实测.json', JSON.stringify(result, null, 2))
  write(
    dest + '逐图计数与许可.csv',
    '\uFEFF批次,COCO ID,标注人数,检测人数,绝对百分比误差,误差不超过10%,引擎毫秒,端到端毫秒,照片许可,原图归属链接,数据集图片链接,SHA256\r\n' +
      result.samples
        .flatMap(({ stats, records }) =>
          records.map((r) =>
            [
              stats.name,
              r.id,
              r.gt,
              r.pred,
              (100 * r.ape).toFixed(2) + '%',
              r.ape <= 0.1 ? '是' : '否',
              r.engine,
              r.ms,
              r.license,
              r.credit,
              r.url,
              r.sha256,
            ].join(','),
          ),
        )
        .join('\r\n'),
  )
} finally {
  await b.close()
}
