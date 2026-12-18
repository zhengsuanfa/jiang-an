import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const origin = 'http://127.0.0.1:' + (process.env.PORT || 4610)
const hash = (b) => createHash('sha256').update(b).digest('hex')
const all = JSON.parse(readFileSync('docs/验收/样本与题单.json')).rows.filter((r) => r.split === 'test')
const plan = readFileSync('docs/验收/动作对照.json')
if (hash(plan) !== '2306f503c1a9a14d50390ead121ca7063f4a48ed7aef195363082f6a55937e1e')
  throw Error('selection')
const control = JSON.parse(plan).rows
const digests = ['对照', '图像']
  .map((s) => readFileSync('docs/验收/' + s + '校验.sha256', 'utf8'))
  .join('\n')
for (const r of [...all, ...control]) {
  const f = '.runtime/bench/images/' + r.file
  if (!digests.includes(hash(readFileSync(f)) + '  ' + f)) throw Error('changed ' + f)
}
const js = (
  await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
import {loadFile,infer,crop} from './web/media.mjs'
import {indexImage,appearance,describe} from './web/search.mjs'
import {reportFrame,isLying,mergePeople,foot,normalConfig} from './web/logic.mjs'
const index=[]
const load=async file=>loadFile(await (await fetch('/'+file)).blob())
window.single=async(file,m,id)=>{
 const img=await load(file)
 const begin=performance.now(),r=await infer(img,m)
 if(m===9){index.push({...indexImage(img,r),id});return {id,m,ms:performance.now()-begin}}
 const boxes=mergePeople(r),f={...r,boxes,points:boxes.map(foot),aspect:img.width/img.height}
 // Single photograph: NO acquisition time, duration or trajectory assigned.
 if(m===8){
 const scores=r.concepts
 const mask=boxes.length===1&&scores.fullMask-Math.max(scores.medical,scores.walk,scores.dance)>.021&&(scores.fullMask>.235||r.labels.mask>.35)
 const parcel=reportFrame(8,[{...f,time:''}],normalConfig[8],0).stats[2][1]
 return {id,m,ms:performance.now()-begin,maskCue:!!mask,parcelCue:parcel}
 }
 const res=reportFrame(m,[f],m===5?{...normalConfig[5],gathering:[[0,0],[1,0],[1,1],[0,1]],exempt:false}:normalConfig[m],0)
 return {id,m,ms:performance.now()-begin,flag:res.flag,lyingCue:m===3?isLying(f):undefined,n:res.values[0]}
}
window.query=async(file,id,rect)=>{
 const img=await load(file),q=crop(img,rect)
 const begin=performance.now()
 const r=await infer(q,7),ref=indexImage(q,r)
 const scores=index.filter(f=>f.id!==id).map(f=>({id:f.id,score:appearance(ref,f,'物品')})).sort((a,b)=>b.score-a.score)
 return {ids:scores.filter(f=>f.score>=.51).map(f=>f.id),ms:performance.now()-begin}
}
`,
    },
    bundle: true,
    write: false,
  })
).outputFiles[0].text
const browser = await chromium.launch({ channel: 'chrome' })
const evidence = []
try {
  const p = await browser.newPage()
  await p.route('**/*', (r) => {
    const u = r.request().url()
    if (!u.startsWith(origin + '/')) return r.abort()
    if (u === origin + '/') return r.fulfill({ body: '<html></html>', contentType: 'text/html' })
    if (/\d{12}\.jpg$/.test(u))
      return r.fulfill({
        path: '.runtime/bench/images/' + u.split('/').pop(),
        contentType: 'image/jpeg',
      })
    return r.continue()
  })
  await p.goto(origin)
  await p.addScriptTag({ content: js })
  const run = (r, m) => p.evaluate((a) => window.single(...a), [r.file, m, r.id])
  for (const row of control) {
    for (const g of row.groups) {
      const m = { seated: 3, lying: 3, sport: 4, hat: 8 }[g]
      evidence.push({ ...(await run(row, m)), group: g })
    }
  }
  for (const row of all) {
    if (row.groups.includes('crowd'))
      evidence.push({
        ...(await run(row, 5)),
        truth: row.labels.filter((l) => l.label === 'person').length,
      })
    await run(row, 9)
  }
  const q = []
  for (const cat of ['suitcase', 'backpack', 'handbag', 'bicycle']) {
    for (const row of all.filter((r) => r.groups.includes(cat))) {
      const rect = row.labels.find((x) => x.label === cat).rect
      const { ids, ms } = await p.evaluate((a) => window.query(...a), [row.file, row.id, rect])
      const valid = all
        .filter((r) => r.id !== row.id && r.labels.some((x) => x.label === cat))
        .map((r) => r.id)
      q.push({
        cat,
        id: row.id,
        rect,
        ms,
        valid: valid.length,
        ids,
        hits: ids.filter((i) => valid.includes(i)).length,
      })
    }
  }
  const summary = {}
  for (const g of ['seated', 'lying', 'sport', 'hat']) {
    const a = evidence.filter((x) => x.group === g)
    summary[g] = {
      n: a.length,
      flags: a.filter((x) => x.flag).length,
      horizontal: a.filter((x) => x.lyingCue).length,
      mask: a.filter((x) => x.maskCue).length,
      parcel: a.filter((x) => x.parcelCue === '有').length,
      maxMS: Math.max(...a.map((x) => x.ms)),
    }
  }
  const five = evidence.filter((x) => x.m === 5)
  summary.crowd = {
    n: five.length,
    flags: five.filter((x) => x.flag).length,
    mape: five.reduce((s, x) => s + Math.abs(x.truth - x.n) / x.truth, 0) / five.length,
  }
  const hits = q.reduce((s, r) => s + r.hits, 0)
  summary.retrieval = {
    n: q.length,
    maxMS: Math.max(...q.map((x) => x.ms)),
    categoryRecall: hits / q.reduce((s, r) => s + r.valid, 0),
    precision: hits / q.reduce((s, r) => s + r.ids.length, 0),
  }
  writeFileSync(
    (process.env.EVAL_DIR || 'docs/验收') + '/补充实测.json',
    JSON.stringify({ date: new Date().toISOString(), summary, evidence, q }, null, 1),
  )
  console.log(summary)
} finally {
  await browser.close()
}
