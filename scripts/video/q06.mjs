// 第 06 题演示视频：刀具类物品复核（/#06）。公共段落见 jiangan.mjs；这里只写第 5 段和亮点。
//   node scripts/video/q06.mjs
// 讲到的结果都在录制时对照页面真实推理结果、/api/events 和逐项报告核对。
import fs from 'node:fs';
import path from 'node:path';
import { record } from './jiangan.mjs';

await record('06', {
  lines: {
    m1: '下面是完整演示。打开 {#06|零六} 页面时，工作台已把四张 AI 合成的物品图交给本机模型：菜刀、雨伞、长面包和折扇。',
    m1b: '推理只在这台电脑上进行，图片不上传；模型算完之前，页面不下结论。',
    r1a: '评分点一，识别露出的长刀。样本一的菜刀，本机模型画出刀类框，结论是「疑似刀具类物品」。',
    r1b: '实话实说：召回还没达标，逐项报告里增补集 18 个刀类真值只定位到 5 个，手持小刀可能漏检。',
    r2a: '评分点二，控制长条物误报。样本二雨伞：模型给过刀类框，但图文对照不支持，规则判为{「多模型分歧 · 已抑制」|多模型分歧、已抑制}，不报。',
    r2b: '长面包、折扇也没有刀类框，图文对照分别最接近长面包和折扇；自拍杆样本在「正常对照」组，总体误报率还没验证。',
    r3a: '评分点三，置信度和局部放大。框上标着「待核」和模型置信度 {>99.9%|大于百分之九十九点九}，这不是危险概率；右侧自动截出候选局部。',
    r3b: '点「提交人工复核」，主图加一张局部放大附图，写进本机 {SQLite|S Q Lite}，状态待复核，由值班员确认或判误报。',
    h1: '亮点：检测框、图文对照、形状候选分开显示；长条物有专门的抑制规则；命中才给置信度和局部图，最后都交人工复核。'
  },
  highlight: [
    ['三路证据分开显示', 'RT-DETR 刀类框、CLIP 图文对照、长条形状候选各自列出；形状候选不算命中、不自动提示', '证据'],
    ['长条物误报抑制', '和雨伞、自拍杆、长面包、折扇做图文对照；多模型分歧时压下不报', '规则'],
    ['置信度 + 局部放大', '命中才显示模型置信度并自动截出候选局部；提交复核时作为附图存进本机 SQLite', '复核'],
    ['如实自测', '增补集普通刀类召回 5/18，未达标；分数是检测模型置信度，不是危险概率', '自测']
  ],
  async demo({ st, app, srv, must, check, N, Q, ROOT }) {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const $ = (s) => app.locator(s);
    const seq = (i) => $('.sequence button').nth(i);
    const row = (k) => $('.rules-scroll .field.output').filter({ hasText: k });
    const read = () => app.evaluate(() => ({
      h2: document.querySelector('.rules-scroll h2')?.textContent.trim(),
      stats: Object.fromEntries([...document.querySelectorAll('.rules-scroll .field.output')].map((e) => [e.firstChild.textContent.trim(), e.querySelector('strong').textContent.trim()])),
      view: [...document.querySelectorAll('.viewtools span')].map((e) => e.textContent.trim()).join(' | '),
      src: document.querySelector('select[aria-label="分析素材"]')?.value,
      n: document.querySelectorAll('.sequence button').length,
      sel: [...document.querySelectorAll('.sequence button')].findIndex((b) => b.classList.contains('selected')),
      loupe: !!document.querySelector('.rules-scroll .loupe')
    }));
    const report = fs.readFileSync(path.join(ROOT, 'docs', '验收', '逐项报告.md'), 'utf8');
    const groupDone = () => !document.querySelector('.stage .loading') && document.querySelectorAll('.sequence button').length === 4 && /样本 1 \/ 4/.test(document.querySelector('.viewtools')?.textContent || '');

    // ── 开场：物品组图在第 1 段时已在后台交给本机模型 ──
    const sm1 = st.say(N.m1);
    await st.ring($('.sequence'));
    await sm1;
    if (!(await app.evaluate(groupDone))) await st.say(N.m1b);
    await app.waitForFunction(groupDone, null, { timeout: 180000, polling: 250 });
    await wait(400);
    await st.unring();
    let r = await read();
    must(r.src === '6' && r.n === 4 && r.sel === 0 && /AI 独立对照/.test(r.view), `物品组图 4 张 AI 合成样本已由本机模型推理完（${r.view.split(' | ')[1]}）`);

    // ── 评分点一 ──
    await st.chapter('5 · 完整演示 · 评分点一：识别长刀');
    st.score('一 · ' + Q.reqs[0]);
    must(r.h2 === '疑似刀具类物品' && r.stats['刀类框'] === '1', `样本一（菜刀）：${r.h2}，刀类框 ${r.stats['刀类框']} 个`);
    const s1 = st.say(N.r1a);
    await st.zoom(await st.sceneBox($('.stage')));
    await wait(2200);
    await st.unzoom(700);
    await st.ring($('.rules-scroll h2'));
    await s1;
    await st.unring();
    check(report.includes('18 个普通 knife 真值只定位 5 个') && report.includes('**5/18**'), '逐项报告：增补集 18 个刀类真值只定位 5 个（召回 5/18，未达标）');
    await st.say(N.r1b);

    // ── 评分点二 ──
    await st.chapter('5 · 完整演示 · 评分点二：长条物误报控制');
    st.score('二 · ' + Q.reqs[1]);
    const s2a = st.say(N.r2a);
    await st.click(seq(1));
    r = await read();
    must(r.sel === 1 && r.stats['刀类框'] === '0' && r.stats['语义对照 · 最接近'] === '多模型分歧 · 已抑制', `样本二（雨伞）：${r.h2}，刀类框 ${r.stats['刀类框']}，${r.stats['语义对照 · 最接近']}`);
    await st.ring(row('语义对照'));
    await s2a;
    const s2b = st.say(N.r2b);
    await st.click(seq(2));
    const r3 = await read();
    check(r3.sel === 2 && r3.stats['刀类框'] === '0' && r3.stats['语义对照 · 最接近'] === '长面包', `样本三（长面包）：刀类框 ${r3.stats['刀类框']}，图文对照最接近 ${r3.stats['语义对照 · 最接近']}`);
    await st.ring(row('语义对照'));
    await wait(1500);
    await st.click(seq(3));
    const r4 = await read();
    check(r4.sel === 3 && r4.stats['刀类框'] === '0' && r4.stats['语义对照 · 最接近'] === '折扇', `样本四（折扇）：刀类框 ${r4.stats['刀类框']}，图文对照最接近 ${r4.stats['语义对照 · 最接近']}`);
    await st.ring(row('语义对照'));
    await wait(1500);
    check(report.includes('不能证明自拍杆、扇子、面包等总体误报'), '逐项报告：自拍杆、扇子、面包总体误报未证实');
    await st.ring($('.tools').getByRole('button', { name: '正常对照' }));
    await s2b;
    await st.unring();

    // ── 评分点三 ──
    await st.chapter('5 · 完整演示 · 评分点三：置信度、局部放大、人工复核');
    st.score('三 · ' + Q.reqs[2]);
    const s3a = st.say(N.r3a);
    await st.click(seq(0));
    r = await read();
    must(r.sel === 0 && r.h2 === '疑似刀具类物品' && r.stats['模型置信度'] === '>99.9%' && r.loupe, `样本一：模型置信度 ${r.stats['模型置信度']}，右侧有候选局部`);
    await st.ring(row('模型置信度'));
    await wait(1800);
    await st.click($('.rules-scroll .loupe'));
    const dlg = app.locator('dialog[open]').filter({ hasText: '物品局部放大' });
    await dlg.waitFor({ state: 'visible', timeout: 10000 });
    await st.unring();
    await st.ring(dlg);
    await s3a;
    await st.unring();
    await st.click(dlg.getByRole('button', { name: '关闭' }));

    const s3b = st.say(N.r3b);
    await st.click($('.commit button'));
    const sub = app.locator('dialog[open]').filter({ hasText: '提交人工复核' });
    await sub.waitFor({ state: 'visible', timeout: 10000 });
    const note = sub.locator('p').filter({ hasText: '附图' });
    const noteText = (await note.innerText()).trim();
    check(/主图 1 张，附图 1 张/.test(noteText), `提交窗：${noteText}`);
    await st.ring(note);
    await wait(1200);
    await st.unring();
    await st.click(sub.locator('label.agree input[type=checkbox]'));
    await st.click(sub.getByRole('button', { name: '提交并查看记录' }));
    const insp = $('.inspector');
    await insp.locator('.ref').filter({ hasText: /^D\d{4}$/ }).waitFor({ timeout: 20000 });
    const id = (await insp.locator('.ref').innerText()).trim();
    const ev = await srv.events(1);
    const rec = ev.rows.find((x) => x.id === id);
    // 切到「AI 合成实测」看板后，页面会按设计在本机分析内置示例并自动加入「本机分析」候选（带 lesson 标记），不算本次提交
    must(rec && rec.m === 6 && rec.s === 0 && rec.evidence.length === 1 && rec.info.startsWith('疑似刀具类物品') && !rec.lesson && rec.log[0].by === '值班岗',
      `提交复核写进 SQLite（/api/events）：${id}，#06，待复核，附图 ${rec && rec.evidence.length} 张`);
    await st.ring(insp.locator('.title-line'));
    await wait(1500);
    await st.unring();
    await st.click(insp.getByRole('button', { name: /查看局部放大/ }));
    const proof = app.locator('dialog[open]').filter({ hasText: '局部放大' });
    await proof.waitFor({ state: 'visible', timeout: 10000 });
    await s3b;
    await st.click(proof.getByRole('button', { name: '关闭' }));
    await st.ring(insp.locator('.acts'));
    await wait(1200);
    await st.unring();
  }
});
