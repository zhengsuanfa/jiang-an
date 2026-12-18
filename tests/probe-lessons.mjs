import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ channel: 'chrome' }),
  base = 'http://127.0.0.1:' + (process.env.PORT || 4627)
try {
  const js = (
    await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
 import * as lesson from './web/lesson.mjs'
 import * as search from './web/search.mjs'
 import * as logic from './web/logic.mjs'
 window.probe=async m=>{
 if(m===9){
 const rows=await lesson.indexLesson()
 const qs=['下午3点后穿红外套、背黑色双肩包的人','黄色拉杆箱','红外套','双肩包']
 return {rows:rows.map(({pic,features,...r})=>({...r,features:features.map(({h,...f})=>f)})),trace:rows.map(a=>rows.map(b=>[search.appearance(a,b,'物品'),search.appearance(a,b,'人员外观')])),hits:qs.map(q=>search.matches(rows,q,0,'00:00','23:59').map(x=>x.id))}
 }
 const fs=await lesson.analyzeLesson(m),k=m==='parcel'?8:Number(String(m).replace('control-',''))
 const cfg={...(lesson.demoConfig?.(k)||logic.normalConfig[k]),...(k===8?{enabled:true,start:'00:00',end:'23:59',stay:30}:{})}
 return fs.map(({image,...v},i)=>({...v,report:logic.reportFrame(k,fs,cfg,i)}))
 }`,
      },
      bundle: true,
      write: false,
    })
  ).outputFiles[0].text
  const p = await b.newPage()
  await p.route(base + '/', (r) => r.fulfill({ contentType: 'text/html', body: '<html></html>' }))
  await p.goto(base)
  await p.addScriptTag({ content: js })
  for (const m of process.argv.includes('--control')
    ? [
        'control-3',
        'control-4',
        'control-6',
        ...(process.argv.includes('--enable8') ? ['control-8', 'parcel', 8] : []),
      ]
    : [1, 2, 3, 4, 5, 6, 9, ...(process.argv.includes('--enable8') ? [8, 'parcel'] : [])]) {
    const a = await p.evaluate((m) => window.probe(m), m)
    writeFileSync('.runtime/scenario-' + m + '.json', JSON.stringify(a))
    console.log(m, m === 9 ? a.hits : a.map((x) => x.report.title))
  }
} finally {
  await b.close()
}
