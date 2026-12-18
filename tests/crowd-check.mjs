import fs from 'node:fs'
import {chromium} from 'playwright-core'
import {foot,inside,area} from '../web/logic.mjs'
import {sameBox} from '../web/dense.mjs'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:'+(process.env.PORT||4642)
const dir=process.env.PROOFDIR || '.runtime/dense/'
const prev='.runtime/dense/baseline.json'
const approx=[[.25,.44],[.77,.52],[.88,.96],[.133,.96]]
const old=(fs.existsSync(prev)?JSON.parse(fs.readFileSync(prev)).objects:[]).filter(b=>b.label==='person')
const browser=await chromium.launch({channel:'chrome'})
try {
const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1.25})
p.setDefaultTimeout(12000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const url=base+'/#1'
const grab=async (f)=>{await p.mouse.move(1,1);await p.waitForTimeout(300);await p.screenshot({path:dir+f+'.jpg',quality:92,fullPage:true})}
const hit=name=>p.getByRole('button',{name,exact:true}).click()
const stats=async()=>p.locator('.field.output strong').allTextContents()
const result=[]
for(const [name,zone] of [['默认',area],['近似框',approx]]){
 await p.goto(url)
 if(name==='近似框'){
  await p.evaluate(area=>{localStorage.removeItem('rules-v5-1');localStorage.setItem('rules-v4-1',JSON.stringify({area,limits:[1.5,2.5,3.5],meters:60}))},zone)
  await p.reload()
 }
 const [r]=await Promise.all([p.waitForResponse(res=>res.url().includes('api/analyze?mode=1')),hit('实测本图')])
 const x=await r.json()
 const b=x.objects.filter(o=>o.label==='person'),n=b.filter(o=>inside(foot(o),zone)).length
 const before=old.filter(o=>inside(foot(o),zone)).length
 await p.locator('.viewtools .aqua').waitFor()
 const displayed=await stats()
 console.log(name,displayed,x.denseTiles,x.elapsed)
 assert.equal(parseInt(displayed[0]),n)
 assert.equal(parseInt(displayed[1]),b.length)
 assert.ok(b.length>100 && n>80 && x.denseTiles>0)
 assert.ok(b.every((o,i)=>!b.slice(0,i).some(v=>sameBox(o,v))))
 const total=await p.locator('.viewtools .aqua').innerText()
 result.push({name,zone,beforeAll:old.length,before,area:n,full:b.length,elapsed:x.elapsed,total,tiles:x.denseTiles})
 await grab(name+'-热力')
 await hit('检测框')
 await grab(name+'-标框')
 await hit('全图统计')
 assert.equal(parseInt((await stats())[0]),b.length)
}
assert.deepEqual(errors,[])
fs.writeFileSync(dir+'客流复测.json',JSON.stringify({input:'public/art/crowd.png',source:'内置 AI 合成图，没有人工真值。近似框根据截图位置重画，非用户浏览器精确配置。',result},null,2))
}finally{await browser.close()}

