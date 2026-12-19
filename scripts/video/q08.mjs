// 第 08 题演示视频：特殊装束与遮面提示（页面 /#08，题号条「08 遮面与包裹」）。
//   node scripts/video/q08.mjs              豆包语音合成 3.0 配音，输出 提交视频/江岸智巡-08-演示视频.mp4
// 公共段落（1–4、6–7）在 jiangan.mjs；这里只写第 5 段「完整产品演示」和亮点。
// 内置分镜是 AI 合成图（web/lesson.mjs：plaza 第 12–14 格为同一人戴全脸面具、间隔 15 秒的设定时标，第 15 格为抱大纸箱；
// controls 第 12–15 格为医用口罩、汉服、cosplay、草帽四张正常对照）。每张都在录制时交给本机模型推理；
// 讲到的状态、秒数、时段、记录编号都在录制时对照页面和 /api/events 核对，不一致就中止。
// 逐项报告里本题是「开关实测，识别证据不足」：口播只讲页面上真实发生的结果，并说明准确率尚未验证。
import fs from 'node:fs';
import path from 'node:path';
import { record, sleep, ROOT } from './jiangan.mjs';
import { checklist } from '../../web/checklist.mjs';

// 评分点：题单原文（web/checklist.mjs），按顺序
const REQ = checklist[8].map((s) => s.replace(/^\d+\./, ''));
const pad = (n) => String(n).padStart(2, '0');
const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const secsOf = (t) => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + s; };
const inWin = (now, a, b) => (a <= b ? now >= a && now < b : now >= a || now < b); // 与 web/logic.mjs 的 inWindow 相同
const REPORT = fs.readFileSync(path.join(ROOT, 'docs', '验收', '逐项报告.md'), 'utf8');

export const spec = {
  lines: {
    m1: '下面实际操作。示例图是 AI 合成的，推理在这台电脑上完成。打开页面时，提示默认关闭，提交按钮是灰的。',
    m3: '值班人员点「手动开启 15 分钟」，允许时段从现在开始，页面在本机分析同一点位的三张连续分镜。',
    r1a: '评分点一，全脸遮挡并持续停留。同一个人戴全脸面具站在原地，每张间隔 15 秒。',
    r1w: '只有单人、位置不变才累计停留；不做人脸识别，服装风格不作依据。',
    r1x: '本机推理进程正在逐张分析，图片不出这台电脑。',
    r1x2: '三张都分析完，才按时间顺序累计停留。',
    r1b: '结果：全遮挡线索「有」，持续 30 秒，达到停留时长 30 秒，判为「持续遮挡待复核」。',
    r2a: '评分点二，超大件不明包裹。点「大件包裹」，这张合成图里有人抱着大纸箱走过。',
    r2x: '包裹要矩形线索紧贴人体、面积够大，语义也要像包裹，不像行李箱或背包。',
    r2x2: '本机模型还在分析这张图，稍等片刻。',
    r2b: '结果是「大件包裹待复核」。提交人工复核，记录写进本机数据库。',
    r2d: '统一看板上多了一条「遮面与包裹」，编号 {D0001|D 零零零一}，等人工确认。',
    r3a: '评分点三，回到第 {08|零八} 题，提示又是关闭的，开启状态不会保存。',
    r3b: '打开开关，时段是默认的 18 点到 20 点；现在不在时段内，点保存被拒绝：当前不在指定时段，不能开启。',
    r3b2: '打开开关，把时段设成早上 8 点到 10 点；现在不在时段内，点保存被拒绝：当前不在指定时段，不能开启。',
    r3d: '说明：示例都是 AI 合成的，逐项报告写明还缺真实正例，准确率尚未验证。',
    h1: '亮点：默认关闭、按时段手动开启；遮挡要持续停留才提示，不认人；包裹要形状和语义同时满足。'
  },
  highlight: [
    ['默认关闭 · 按时段手动开启', '开启状态不保存；不在允许时段，保存设置会被拒绝', '开关'],
    ['遮挡看停留，不认人', '单人、同位置、间隔 ≤15 秒才累计；不做人脸识别，服装风格不作依据', '规则'],
    ['包裹两条同时满足', '矩形线索紧贴人体且面积够大 + CLIP 包裹语义，单图即可判断', '模型'],
    ['提交即入库', '人工提交复核后写进本机 SQLite，统一看板待人工确认', '复核']
  ],

  async demo({ st, app, srv, must, check, N }) {
    check = check || must;
    const rules = app.locator('aside.rules');
    const h2 = rules.locator('h2');
    const statRow = (k) => rules.locator('.field.output', { hasText: k });
    const stat = (k) => statRow(k).locator('strong');
    const sw = app.getByRole('switch');
    const times = app.locator('label.times');
    const tStart = app.getByLabel('开始时段'), tEnd = app.getByLabel('结束时段');
    const stay = app.getByLabel('停留时长 (秒)');
    const submitBtn = app.getByRole('button', { name: '提交人工复核' });
    const saveBtn = app.getByRole('button', { name: '保存设置' });
    const seq = app.locator('.sequence button');
    const toast = app.locator('.toast');
    const view = app.locator('.viewtools');
    const txt = async (loc) => (await loc.innerText()).trim();
    const until = (fn, arg) => { const p = app.waitForFunction(fn, arg, { timeout: 240000, polling: 250 }); p.catch(() => {}); return p; };
    // 模型在想的时候用讲解填满，不留空白
    const cover = async (p, lines) => {
      let done = false;
      p.then(() => (done = true), () => (done = true));
      for (const l of lines) { await st.idle(); if (done) break; await st.say(l); }
      await p;
    };
    const ZR = { x: 560, y: 230, w: 1340, h: 620 };
    const ZD = { x: 700, y: 300, w: 1200, h: 720 };

    // ── 打开即关闭 ──
    await st.chapter('5 · 完整演示 · 打开时提示默认关闭');
    await h2.waitFor({ timeout: 30000 });
    check((await txt(view)).includes('AI 合成'), '示例图标注 AI 合成');
    must((await txt(h2)) === '需在允许时段开启', '打开 #08：「需在允许时段开启」');
    must(!(await sw.isChecked()) && (await submitBtn.isDisabled()), '开关默认关闭，提交按钮不可用');
    const s1 = st.say(N.m1);
    await sleep(3500); await st.ring(h2);
    await sleep(1800); await st.ring(submitBtn);
    await s1;
    await st.unring();

    // ── 评分点一：手动开启 15 分钟 → 持续遮挡 ──
    await st.chapter('5 · 完整演示 · 全脸遮挡并持续停留');
    await st.click(app.getByRole('button', { name: '手动开启 15 分钟' }));
    const doneB = until(() => !document.querySelector('.stage .loading') && document.querySelectorAll('.sequence button').length === 3 && /持续遮挡|线索/.test(document.querySelector('aside.rules h2')?.textContent || ''));
    const sB = st.say(N.m3);
    await sleep(300);
    const a = await tStart.inputValue(), b = await tEnd.inputValue();
    must(await sw.isChecked(), '点「手动开启 15 分钟」后开关打开');
    must((mins(b) - mins(a) + 1440) % 1440 === 15 && inWin(hm(new Date()), a, b), `允许时段 ${a}–${b}：从现在开始 15 分钟`);
    await st.zoom(ZR);
    await sleep(1500);
    await st.ring(times);
    await sB;
    await st.unring();
    st.score(REQ[0]);
    st.say(N.r1a);
    st.say(N.r1w);
    await cover(doneB, [N.r1x, N.r1x2]);
    const tl = await app.locator('.sequence button time').allInnerTexts();
    const ts = tl.map(secsOf);
    must(tl.length === 3 && ts[1] - ts[0] === 15 && ts[2] - ts[1] === 15, `三张连续分镜 ${tl.join('、')}：每张间隔 15 秒（设定时标）`);
    must((await txt(h2)) === '持续遮挡待复核', '结果：持续遮挡待复核');
    must((await txt(stat('全遮挡线索'))) === '有' && (await txt(stat('持续时间'))) === '30 秒', '全遮挡线索 有 · 持续时间 30 秒');
    must((await stay.inputValue()) === '30', '停留时长设定 30 秒');
    const sR = st.say(N.r1b);
    await st.ring(statRow('全遮挡线索'));
    await sleep(1600); await st.ring(statRow('持续时间'));
    await sleep(1700); await st.ring(stay);
    await sleep(1400); await st.ring(h2);
    await sR;
    await st.unring();
    await st.unzoom(700);

    // ── 评分点二：大件包裹 → 提交复核 ──
    await st.chapter('5 · 完整演示 · 超大件不明包裹');
    await st.click(app.getByRole('button', { name: '大件包裹' }));
    const doneP = until(() => !document.querySelector('.stage .loading') && document.querySelector('select[aria-label="分析素材"]')?.value === 'parcel' && /包裹|线索/.test(document.querySelector('aside.rules h2')?.textContent || ''));
    st.score(REQ[1]);
    st.say(N.r2a);
    await cover(doneP, [N.r2x, N.r2x2]);
    must((await txt(h2)) === '大件包裹待复核', '结果：大件包裹待复核');
    check((await txt(stat('包裹线索'))) === '有', '包裹线索 有');
    await st.ring(h2);
    await sleep(600);
    await st.click(submitBtn);
    const sP = st.say(N.r2b);
    const confirm = app.getByRole('button', { name: '提交并查看记录' });
    const form = app.locator('form.form', { has: confirm });
    await form.waitFor({ timeout: 15000 });
    check((await txt(form.locator('strong').first())).startsWith('遮面与包裹 · 大件包裹待复核'), '复核单：遮面与包裹 · 大件包裹待复核');
    await st.click(form.locator('input[type=checkbox][required]'), { after: 300 });
    await st.click(confirm);
    await app.locator('section.inspector').waitFor({ timeout: 30000 });
    const ev = await srv.events(1);
    const row = ev.rows.find((r) => r.id === 'D0001');
    must(row && row.m === 8 && row.s === 0 && /^大件包裹待复核/.test(row.info), `数据库记录 D0001：#08、待复核、${row && row.info}（/api/events）`);
    await sP;
    const sD = st.say(N.r2d);
    await st.ring(app.locator('button.event', { hasText: '遮面与包裹' }).first());
    await sleep(2400);
    await st.ring(app.locator('section.inspector'));
    await sD;
    await st.unring();

    // ── 评分点三：回到 #08 又是关闭；时段外保存被拒绝 ──
    await st.chapter('5 · 完整演示 · 默认关闭，按时段手动开启');
    await st.click(app.locator('.stepper button', { hasText: '遮面与包裹' }));
    await until(() => document.querySelector('aside.rules h2')?.textContent === '需在允许时段开启');
    must(!(await sw.isChecked()) && (await submitBtn.isDisabled()), '回到 #08：开关关闭、提交按钮不可用（开启状态不保存）');
    st.score(REQ[2]);
    const s3a = st.say(N.r3a);
    await st.zoom(ZD);
    await st.ring(h2);
    await s3a;
    await st.unring();
    const a0 = await tStart.inputValue(), b0 = await tEnd.inputValue();
    const soon = [0, 1, 2].map((k) => hm(new Date(Date.now() + k * 60000)));
    const useDefault = a0 === '18:00' && b0 === '20:00' && soon.every((t) => !inWin(t, a0, b0));
    await st.click(sw);
    must(await sw.isChecked(), '打开「手动启用提示」开关');
    const s3b = st.say(useDefault ? N.r3b : N.r3b2);
    if (!useDefault) {
      must(soon.every((t) => !inWin(t, '08:00', '10:00')), '现在不在 08:00–10:00');
      await st.click(tStart, { after: 150 }); await tStart.fill('08:00');
      await st.click(tEnd, { after: 150 }); await tEnd.fill('10:00');
    }
    const [ra, rb] = [await tStart.inputValue(), await tEnd.inputValue()];
    must(useDefault ? ra === '18:00' && rb === '20:00' : ra === '08:00' && rb === '10:00', `时段 ${ra}–${rb}`);
    must(!inWin(hm(new Date()), ra, rb), `现在 ${hm(new Date())} 不在 ${ra}–${rb}`);
    await sleep(useDefault ? 1200 : 300);
    await st.ring(times);
    await sleep(1600);
    await st.click(saveBtn, { after: 200 });
    await toast.waitFor({ timeout: 5000 });
    must((await txt(toast)) === '当前不在指定时段，不能开启', '时段外点保存：「当前不在指定时段，不能开启」');
    must((await txt(h2)) === '需在允许时段开启', '提示仍是关闭');
    await st.ring(toast);
    await s3b;
    await st.unring();
    check(REPORT.includes('08 遮挡与包裹｜开关实测，识别证据不足') && REPORT.includes('无全脸遮挡停留和超大包裹正例'), '逐项报告：#08 识别证据不足，无真实正例');
    await st.say(N.r3d);
  }
};

if (!process.env.Q08_DRAFT) await record('08', spec);
