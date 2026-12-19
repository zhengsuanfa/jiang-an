// These captions are weak labels for individual poses, not event ground truth.
import { local } from '../tests/harness.mjs'
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const plan = readFileSync('docs/验收/动作对照.json')
const hash = (x) => createHash('sha256').update(x).digest('hex')
assert.equal(hash(plan), '2306f503c1a9a14d50390ead121ca7063f4a48ed7aef195363082f6a55937e1e')
const { rows } = JSON.parse(plan)
const groups = ['lying', 'seated', 'sport']
const checksums = readFileSync('docs/验收/对照校验.sha256', 'utf8')
const out = process.env.FALL_OUTPUT || '.runtime/fall-test'
mkdirSync(out, { recursive: true })
const probe = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
  import {analyzeImage} from './web/lesson.mjs'
  import {loadFile} from './web/media.mjs'
  import {reportFrame,normalConfig,isLying} from './web/logic.mjs'
  window.poseProbe=async(file)=>{
    const frame=await analyzeImage(await loadFile(file),3,null)
    const r=reportFrame(3,[frame],normalConfig[3],0)
    return {pose:r.fall.focus?.name||'没有候选',horizontal:isLying(frame),ms:frame.total}
  }`,
  },
  bundle: true,
  write: false,
})
const samples = []
await local(async (p) => {
  await p.evaluate(probe.outputFiles[0].text)
  await p.evaluate(() => {
    const el = document.createElement('input')
    el.type = 'file'
    el.id = 'probe'
    document.body.append(el)
  })
  const el = p.locator('#probe')
  for (const row of rows.filter((r) => r.groups.some((x) => groups.includes(x)))) {
    const file = '.runtime/bench/images/' + row.file
    assert.ok(checksums.includes(hash(readFileSync(file)) + '  ' + file))
    await el.setInputFiles(file)
    const result = await el.evaluate((el) => window.poseProbe(el.files[0]))
    samples.push({ id: row.id, groups: row.groups, ...result })
  }
})
const summary = groups.map((group) => {
  const r = samples.filter((x) => x.groups.includes(group))
  return {
    group,
    n: r.length,
    horizontal: r.filter((x) => x.horizontal).length,
    unknown: r.filter((x) => ['没有候选', '动作待核'].includes(x.pose)).length,
  }
})
console.log('COCO val2017', samples.length, summary)
writeFileSync(
  join(out, 'controls.json'),
  JSON.stringify(
    {
      source: 'COCO val2017 CC BY 2.0。描述词弱标签、不同组可能重合；无事件时标，不能据此评估持续倒地。',
      summary,
      samples,
    },
    null,
    2,
  ),
)
