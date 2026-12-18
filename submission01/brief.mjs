import fs from 'node:fs'
import {chromium} from 'playwright-core'
const root='提交-密集版/01-大客流风险识别与预警/',tmp='.runtime/submit01/'
const report=JSON.parse(fs.readFileSync(root+'03-实测记录/全图计数实测.json'))
const shots=JSON.parse(fs.readFileSync(root+'03-实测记录/界面核验.json')).shots
const rows=report.samples.map(({stats:s})=>'<tr><td>'+s.name+'</td><td>'+s.n+'</td><td>'+(s.mape*100).toFixed(2)+'%</td><td>'+s.within10+' / '+s.n+'</td><td>'+s.median+' ms</td><td>'+s.p95+' ms</td><td>'+s.max+' ms</td></tr>').join('')
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>江岸智巡 | #01 技术说明</title>
<style>
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;-webkit-print-color-adjust:exact}
body{width:210mm;height:296mm;background:white;font:14px/1.58 "PingFang SC",sans-serif;color:#24405a}
article{padding:12mm 14mm 8mm;display:flex;flex-direction:column;height:100%;justify-content:space-between}
.row,header,footer,.fields{display:flex;align-items:center;justify-content:space-between}
.strap{border-bottom:1px solid #d3dfe8;padding-bottom:11px;color:#40627b;font-size:13px;letter-spacing:1.3px}
.brand{font-size:18px;color:#073555;letter-spacing:2px;font-weight:680}
h1{font-size:29px;letter-spacing:1px;color:#082d4c;line-height:1.35}
h1 strong{color:#008e90;font:700 24px Menlo,monospace;letter-spacing:0}
.tag{color:#007c7c;font-size:13px;background:#e2f6f2;border-radius:6px;padding:4px 11px}
.fields{gap:14px;color:#526d80;font-size:13px;border-bottom:1px solid #c3d6df;padding-bottom:14px}
.fields i{display:block;border-bottom:1px solid #86a0ae;flex:1;height:24px}
.fields i:last-of-type{flex:.85}
h2{color:#0b3653;font-weight:660;font-size:16.5px;line-height:1.32;margin:0 0 8px;border-left:4px solid #0ba49e;padding-left:9px}
p{margin:4px 0} strong{color:#0c3d5d;font-weight:650}
a{color:#006f78;text-decoration:underline;text-decoration-color:#87bdc0;text-underline-offset:2px}
.flow{background:#f0f6fa;padding:10px 14px;border-radius:7px}
table{border-collapse:collapse;width:100%;font-size:13px;border-radius:6px;overflow:hidden;text-align:right;margin:9px 0}
th,td{font-variant-numeric:tabular-nums;padding:7px 9px}
th{background:#123d59;color:white;font-weight:560}
tr{background:#f0f5f9}tr:nth-child(2){background:#e3f4f2;font-weight:600;color:#134753}
th:first-child,td:first-child{text-align:left}
.caution{background:#fff4e8;color:#78441c;border-radius:7px;padding:9px 13px;font-size:13px;line-height:1.62}
.min{font-size:12.6px;color:#3f5f74}
footer{border-top:1px solid #bacfd9;padding-top:10px;color:#40617c;font-size:12px}
</style><article>
<header class="strap"><span class="brand">江岸智巡</span><span>江岸区公安分局　 /　 T01　公共安全视觉 AI</span></header>
<div class="row"><h1><strong>#01</strong>　大客流风险识别与预警</h1><span class="tag">离线程序 · 技术与自测说明</span></div>
<div class="fields">选手编号<i id="contestant"></i>提交时间<i id="submitted"></i>验收得分 / 导师签字<i></i></div>
<section><h2>处理方法与使用边界</h2>
<p><strong>区域计数：</strong>原图与镜像检测后融合，密集场景另做重叠分块检测与去重。按检测框底边中心是否落在手绘区域内计数，以足点生成相对热力图。相邻图片按空间近邻一对一匹配，穿越有限入口线时按方向累计进出。</p>
<p><strong>分级与趋势：</strong>区域人数除以标定面积。默认蓝、黄、橙、红下限为 0、1.5、2.5、3.5 人/㎡，后三项可改。至少 3 张同点位等间隔图片、跨度 ≥30 秒，才按近期两两斜率中位数外推未来 10 分钟。</p></section>
<section><h2>模型、许可与素材</h2>
<p><a href="https://huggingface.co/PekingU/rtdetr_r18vd">RT-DETR R18vd</a>（原模型卡 Apache-2.0，<a href="https://huggingface.co/onnx-community/rtdetr_r18vd">ONNX Community 转换版</a>），输入 640 × 640，全图阈值 0.36，分块 0.22 / 0.35。<a href="https://github.com/microsoft/onnxruntime/blob/v1.22.0/LICENSE">ONNX Runtime 1.22.0</a>（MIT）在本机 CPU 推理。React 与图标许可见「04-来源与许可」。</p>
<p>自测用 <a href="https://cocodataset.org/dataset/termsofuse.htm">COCO 2017 验证集</a>，实例标注 © COCO Consortium（CC BY 4.0）；照片仅取元数据许可编号 4（CC BY 2.0），不分发原照。界面截图使用 ImageGen 合成图片及设定时标，模型实际运行，不计入准确率。</p></section>
<section><h2>公开图片自测 <span class="min">　2026-12-18　/　全图计数　/　47 张不重复图片</span></h2>
<p class="min">取既有两批中所有多人组图片，每图 8–13 人，排除含 iscrowd 的图片。逐图误差＝|检测人数 − 标注人数| ÷ 标注人数。MAPE 是逐图误差的平均值。开发批参与参数选择，增补批为旧样本复测，不是新的盲测。</p>
<table><thead><tr><th>批次</th><th>张数</th><th>MAPE</th><th>误差 ≤10%</th><th>中位数</th><th>P95</th><th>最慢</th></tr></thead><tbody>${rows}</tbody></table>
<p class="caution"><b>增补批平均误差未达到 10% 目标。</b>公开图 47/47 在 1 秒内。另测 AI 密集图：全图 ${report.denseDemo.full} 人（无真值），${report.denseDemo.ms} ms，超过 1 秒。计时含预热后浏览器解码、编码、回环传输、推理及筛选，不含冷启动和界面绘制。四级边界与阈值修改已验证。无进出和未来人数真值，遮挡、远景及稀疏采样可能导致偏差。导师现场三张图另行验收。</p></section>
<section class="flow"><h2>离线启动与隐私</h2>
<p class="min">实测 Apple M4 · 16 GB · macOS 27.2.1 · Chrome 159。建议 Apple 芯片 Mac、16 GB 内存、1 GB 可用空间。完整解压，双击「01-离线程序 / 启动客流分析.command」，浏览器访问 127.0.0.1:4631。按 Ctrl+C 停止。</p>
<p class="min">只处理有权使用的非监控图片。不识别人脸、不关联身份、不上传图片。预警只作提示，须人工复核，不自动处置。</p></section>
<footer><span>证据索引　02 关键截图　 /　03 逐图计数、耗时及界面记录　 /　04 来源与许可</span><b>01　/　01</b></footer>
</article></html>`
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:794,height:1123}})
 await p.setContent(html);await p.emulateMedia({media:'print'})
 const dims=await p.evaluate(()=>[document.body.getBoundingClientRect().width,1122.52,...[...document.querySelectorAll('i[id]')].map(e=>[e.id,...['x','y','width','height'].map(x=>e.getBoundingClientRect()[x])])])
 console.log(dims,await p.locator('footer').boundingBox())
 fs.writeFileSync(tmp+'dims.json',JSON.stringify(dims))
 await p.pdf({path:tmp+'sheet.pdf',preferCSSPageSize:true,printBackground:true})
 const labels=['统计区内的足点形成相对热力图。区域内 16 人、全图 18 人，按示例面积 6 ㎡ 计算。','首张图无前序图片，进出和趋势保留为空。检测框用于检查计数范围。','重画统计区和 A→B 线后，区域内 14 人，密度 2.33 人/㎡，落在黄色区间。','将红色下限从 3.5 调至 2.6 后，同一帧由橙变红。虚线标示外推值，并非实测人数。','提交后状态为「待复核」。须由人查看截图、备注并选择确认或误报，系统不自动处置。']
 const slides=shots.map(({name},i)=>'<section><h1>江岸智巡　 /　 #01　　'+name.replace('-','　')+'</h1><img src="data:image/png;base64,'+fs.readFileSync(root+'02-关键截图/'+name+'.png').toString('base64')+'"><p>'+labels[i]+'　｜　合成分镜 · 本机实算</p></section>').join('')
 await p.setContent('<!doctype html><meta charset="utf-8"><title>江岸智巡 #01 · 五张关键截图</title><style>@page{size:1500px 1140px;margin:0}*{margin:0;box-sizing:border-box;-webkit-print-color-adjust:exact}section{background:#06121f;color:white;font:20px "PingFang SC";height:1140px;page-break-after:always}section:last-child{page-break-after:auto}h1,p{height:65px;padding:0 25px;display:flex;align-items:center}h1{color:#6dece3;font-size:25px}img{display:block;object-fit:contain;width:1500px;height:1010px}p{color:#b9d6e5}</style>'+slides)
 await p.evaluate(()=>Promise.all([...document.images].map(x=>x.decode())))
 await p.pdf({path:'提交-密集版/01-五张关键截图.pdf',preferCSSPageSize:true,printBackground:true})
}finally{await b.close()}

