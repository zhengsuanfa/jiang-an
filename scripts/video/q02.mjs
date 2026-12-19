// 第 02 题 · 车流与穿行识别：第 5 段（完整产品演示）和亮点；其余段落、服务端、核对、出片见 jiangan.mjs。
//   node scripts/video/q02.mjs              豆包语音合成 3.0 配音，输出 提交视频/江岸智巡-02-演示视频.mp4
// 演示路线（按题单顺序）：单图示例看三类目标 → 连续分镜看车流量 → 在画面上画步行区、禁行区 → 驶入提示 → 快速穿行 → 提交人工复核 → 看板与自测报告。
// 讲到的每个数字都在录制时对照页面上的真实结果、/api/analyze 的真实返回、/api/events 的入库记录和自测报告原文核对（must）；非关键项用 check，只记警告。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { record, sleep, ROOT } from './jiangan.mjs';

// 在画面上点的区域顶点（图片内的比例坐标）：步行区是整段人行道，禁行区是中间一段
const STREET = [[0.02, 0.62], [0.98, 0.62], [0.98, 0.98], [0.02, 0.98]];
const RESTRICTED = [[0.45, 0.66], [0.85, 0.66], [0.85, 0.98], [0.45, 0.98]];

export const spec = {
  lines: {
    m1: '下面实际操作。示例分镜是 AI 合成的：骑车人穿过步行街人群，四张各隔 1 秒，都已在本机推理。',
    // 等模型时的备用句（按顺序取用，用不到就不播）
    fA: '检测用的是 {RT-DETR|R T DETR} 模型，图片只发给本机的推理进程，不上传。',
    fB: '类别按模型标签归并：轿车、卡车、公交和摩托算机动车，自行车算非机动车。',
    fC: '推理结果回到浏览器后，区域、车流和速度规则都在前端按同一套逻辑计算。',
    fD: '画面右上方显示每张图的本机推理用时，都是真实耗时。',
    r1a: '评分点一，三类目标和车流量。切到单图示例，本机重新推理这一张。',
    r1b: '轿车和两轮摩托归机动车，共 {2 辆|两辆}；行人 7 个，含骑摩托的人。',
    r1c: '回到分镜，自行车归非机动车；车流按车辆跨过禁行区边界计数，到第四张累计 {2 车次|两车次}。',
    r2a: '评分点二，在画面上点四个角，画出步行区，保存；',
    r2b: '再圈出中间一段禁行区，保存后规则立即重算。',
    r2c: '第二张车在区外，不提示；第三张骑车人驶入，立即提示「疑似驶入禁行区」。',
    r3a: '评分点三，高速穿过人群：按相邻两张位移估速，第三张每秒 {21.4%|百分之二十一点四} 画幅，超过 {15%|百分之十五} 的阈值，路径附近有 {2 名|两名} 行人，判为疑似快速穿行。',
    r3b: '这是画面比例，不是真实车速，所以标为待核。',
    r4a: '提交人工复核，主图和 3 张附图存进本机数据库。',
    r4b: '看板新增 {D0001|D 零零零一}，状态待复核，由值班人员处置。',
    r5: '自测报告里本题是部分满足：增补集三类框 {F1|F 1} 为 {75.28%|百分之七十五点二八}；驶入和高速穿行还缺真值，没有验证。',
    h1: '亮点：区域在画面上直接画、保存即重算；驶入和快速穿行都看相邻两张的变化；推理全在本机，提示交人工复核。'
  },
  highlightTitle: '车流与穿行识别的亮点',
  highlight: [
    ['在画面上画区域', '步行区、禁行区在图上点几个角就能保存，规则立即按新区域重算，设置存在本机浏览器', '交互'],
    ['驶入与区内分开', '相邻两张从区外进到区内才报「驶入」；已经停在区内的车单独标注，不重复提示', '规则'],
    ['快速穿行看速度也看人群', '邻帧位移超过阈值、且路径附近至少 2 名行人才提示；按画幅比例估算，标「待核」，不冒充测速', '规则'],
    ['本机推理 · 人工复核', 'RT-DETR 在这台电脑上检测三类目标；提示连同前后附图交值班人员确认，不自动处置', '复核']
  ],
  async demo({ st, app, srv, must, check, N }) {
    check ||= must;
    const panel = app.locator('aside.rules');
    const title = panel.locator('h2');
    const rows = panel.locator('.field.output');
    const thumbs = app.locator('.sequence button');
    const source = app.locator('select[aria-label="分析素材"]');
    const canvas = app.locator('.stage canvas[role="img"]');
    const text = async (loc) => (await loc.innerText()).replace(/\s+/g, ' ').trim();
    const stats = async () => Object.fromEntries(await rows.evaluateAll((els) => els.map((e) => [e.firstChild.textContent.trim(), e.querySelector('strong').textContent.trim()])));
    const tap = () => st.page.evaluate(() => window.V.tap());

    // 讲稿里关于规则的说法，对照源码核对
    const logic = fs.readFileSync(path.join(ROOT, 'web', 'logic.mjs'), 'utf8');
    check(logic.includes("b.label === 'bicycle'") && logic.includes("['bus', 'truck', 'car', 'motorbike', 'motorcycle'].includes(b.label)"), '源码 logic.mjs：自行车归非机动车；轿车、卡车、公交、摩托归机动车');
    check(logic.includes('2: { street, restricted, fast: 15 }') && logic.includes('count >= 2') && logic.includes('const last = span.slice(-2)'), '源码 logic.mjs：快速位移阈值默认 15 %/秒、路径附近至少 2 人、只看相邻两张');

    // 等页面上的本机推理结束；还没好就按顺序补一句备用讲解，不留空白
    const fills = [N.fA, N.fB, N.fC, N.fD];
    const busy = () => app.evaluate(() => !!document.querySelector('.stage .loading'));
    async function waitDone(ready, ms = 300000) {
      const t0 = Date.now();
      for (;;) {
        if (!(await busy()) && (await app.evaluate(ready))) return;
        if (Date.now() - t0 > ms) throw new Error('本机推理超过 ' + ms / 1000 + ' 秒没有完成');
        if (fills.length && (await st.idle().then(() => busy()))) { await st.say(fills.shift()); continue; }
        await sleep(300);
      }
    }
    const lessonReady = () => document.querySelectorAll('.sequence button').length === 4 && document.querySelector('.viewtools').innerText.includes('AI 分镜');
    const singleReady = () => document.querySelector('.viewtools').innerText.includes('AI 合成 · 实测') && !document.querySelector('.sequence');

    // 选择「分析素材」：原生下拉框在录屏里不显示弹层，光标点过去后直接选值
    async function pick(value) { await st.pointAt(source); await tap(); await source.selectOption(value); await sleep(300); }
    async function frame(i) { await st.click(thumbs.nth(i), { after: 350 }); }

    // 在图片上按比例坐标点一下（光标、波纹、真实鼠标点击；Picture 组件按 object-fit: contain 换算回比例坐标）
    async function tapAt([fx, fy]) {
      const box = await st.sceneBox(canvas);
      const d = await canvas.evaluate((c) => { const b = c.getBoundingClientRect(); return { w: c.width, h: c.height, bw: b.width, bh: b.height }; });
      const k = Math.min(d.bw / d.w, d.bh / d.h);
      const p = st.toScreen({ x: box.x + (d.bw / 2 + (fx - 0.5) * d.w * k) * (box.w / d.bw), y: box.y + (d.bh / 2 + (fy - 0.5) * d.h * k) * (box.h / d.bh), w: 0, h: 0 });
      await st.page.evaluate(([x, y]) => window.V.cursor(x, y, true), [Math.round(p.x), Math.round(p.y)]);
      await sleep(560);
      await tap();
      await st.page.mouse.click(p.x, p.y);
      await sleep(160);
    }
    async function drawZone(name, poly) {
      await st.click(app.getByRole('button', { name, exact: true }), { pause: 150, after: 250 });
      for (const pt of poly) await tapAt(pt);
      check(new RegExp(`依次点选${name} · ${poly.length} 点`).test(await text(app.locator('.bar.tools'))), `${name}：在画面上点了 ${poly.length} 个顶点`);
      await st.click(app.getByRole('button', { name: '保存区域' }), { pause: 150 });
      const saved = JSON.parse(await app.evaluate(() => localStorage.getItem('rules-v5-2')) || '{}')[name === '步行区' ? 'street' : 'restricted'] || [];
      must(saved.length === poly.length && saved.every(([x, y], i) => Math.abs(x - poly[i][0]) < 0.015 && Math.abs(y - poly[i][1]) < 0.015), `${name}已保存，顶点与点选位置一致（本机浏览器存储）`);
    }

    // ── 开场：连续分镜（页面打开时已在后台逐张推理）──
    await st.chapter('5 · 完整演示 · 车流与穿行识别');
    await sleep(500);
    await waitDone(lessonReady);
    const times = await thumbs.evaluateAll((els) => els.map((e) => e.querySelector('time').textContent.trim()));
    must(times.join(',') === '15:00:00,15:00:01,15:00:02,15:00:03', `连续分镜 4 张、各隔 1 秒：${times.join(' ')}`);
    check((await text(app.locator('.viewtools'))).includes('AI 分镜'), '画面标注「AI 分镜」：示例图是 AI 合成的');
    const sm1 = st.say(N.m1);
    await sleep(2400); await st.ring(app.locator('.sequence'));
    await sm1; await st.unring();

    // ── 评分点一：三类目标 + 车流量 ──
    await st.chapter('5 · 完整演示 · 评分点一：三类目标与车流量');
    st.score('识别机动车、非机动车、行人三类，统计车流量');
    let single = null;
    const grab = async (r) => { if (r.url().includes('/api/analyze?mode=2')) single = await r.json().catch(() => null); };
    st.page.on('response', grab);
    const s1 = st.say(N.r1a);
    await pick('single');
    await s1;
    await waitDone(singleReady);
    st.page.off('response', grab);
    const S1 = await stats();
    must(S1['机动车'] === '2' && S1['非机动车'] === '0' && S1['行人'] === '7', `单图示例：机动车 ${S1['机动车']}、非机动车 ${S1['非机动车']}、行人 ${S1['行人']}`);
    const objs = single?.objects || [];
    const moto = objs.find((o) => o.label === 'motorcycle' || o.label === 'motorbike');
    must(objs.some((o) => o.label === 'car') && moto, `模型返回的机动车类别：${objs.map((o) => o.label).filter((l) => ['car', 'motorcycle', 'motorbike', 'bus', 'truck'].includes(l)).join('、')}（轿车 + 两轮摩托）`);
    must(objs.filter((o) => o.label === 'person' && o.score >= 0.5).some((o) => { const cx = o.rect[0] + o.rect[2] / 2; return cx > moto.rect[0] && cx < moto.rect[0] + moto.rect[2] && o.rect[1] < moto.rect[1]; }), '行人框里包括摩托上的骑车人（人框中心落在摩托框上方）');
    const s1b = st.say(N.r1b);
    await st.zoom({ x: 57, y: 340, w: 1302, h: 500 });
    await sleep(2400);
    await st.unzoom(700);
    await st.ring(rows.nth(0));
    await s1b;

    await pick('2');
    await waitDone(lessonReady);
    await frame(3);
    const S3 = await stats();
    must(S3['非机动车'] === '1' && S3['累计车流（过界）'] === '2 车次' && S3['累计驶入 / 驶出'] === '1 / 1', `预设禁行区 · 第四张：非机动车 1，累计车流 ${S3['累计车流（过界）']}，驶入 / 驶出 ${S3['累计驶入 / 驶出']}`);
    const s1c = st.say(N.r1c);
    await st.ring(rows.nth(1));
    await sleep(2600);
    await st.ring(rows.nth(3));
    await s1c; await st.unring();

    // ── 评分点二：在画面上画步行区、禁行区，驶入即提示 ──
    await st.chapter('5 · 完整演示 · 评分点二：画区域与驶入提示');
    st.score('在画面上画出步行区、禁行区，车辆驶入即提示');
    await st.zoom({ x: 40, y: 300, w: 1345, h: 610 });
    const s2a = st.say(N.r2a);
    await drawZone('步行区', STREET);
    await s2a;
    const s2b = st.say(N.r2b);
    await drawZone('禁行区', RESTRICTED);
    await s2b;
    await st.unzoom(700);
    await frame(1);
    must((await text(title)) === '未发现区域命中', '新区域 · 第二张：车在区外，「未发现区域命中」');
    const s2c = st.say(N.r2c);
    await st.ring(title);
    await sleep(2000);
    await frame(2);
    const t2 = await text(title);
    must(/疑似驶入禁行区/.test(t2), `新区域 · 第三张：「${t2}」`);
    check(/flagged/.test(await thumbs.nth(2).getAttribute('class')), '第三张缩略图已标记');
    await st.ring(title);
    await s2c;

    // ── 评分点三：非机动车高速穿过人群 ──
    await st.chapter('5 · 完整演示 · 评分点三：高速穿过人群');
    st.score('识别非机动车高速穿过人群');
    const F2 = await stats();
    const thr = await panel.locator('input[aria-label="快速位移阈值 (%/秒)"]').inputValue();
    const hint = await text(panel.locator('p.hint'));
    must(F2['快速穿行'] === '待核 · 21.4% / 秒' && thr === '15' && /路径附近 2 人/.test(hint) && /疑似快速穿行/.test(t2), `第三张快速穿行 ${F2['快速穿行']}，阈值 ${thr}%/秒，路径附近 2 人，「疑似快速穿行」`);
    const s3a = st.say(N.r3a);
    await st.ring(rows.nth(4));
    await sleep(4200);
    await st.ring(panel.locator('input[aria-label="快速位移阈值 (%/秒)"]'));
    await sleep(2600);
    await st.ring(panel.locator('p.hint'));
    await s3a;
    await st.ring(rows.nth(4));
    await st.say(N.r3b);
    await st.unring();

    // ── 提交人工复核 → 看板 ──
    await st.chapter('5 · 完整演示 · 提交人工复核');
    await st.click(app.getByRole('button', { name: '提交人工复核' }));
    const dlg = app.locator('dialog form.form').filter({ hasText: '提交并查看记录' });
    await dlg.waitFor({ state: 'visible', timeout: 15000 });
    must(/附图 3 张/.test(await text(dlg)), '复核表单：主图 1 张，附图 3 张');
    const s4a = st.say(N.r4a);
    await st.click(dlg.locator('label.agree input[type="checkbox"]'), { pause: 200 });
    await st.click(dlg.getByRole('button', { name: '提交并查看记录' }), { pause: 200 });
    await app.locator('.toast').filter({ hasText: '已转入提示列表' }).waitFor({ timeout: 30000 });
    const toast = await text(app.locator('.toast'));
    const ev = await srv.events(1);
    const row = ev.rows.find((r) => r.id === 'D0001');
    must(toast.includes('D0001') && row && row.m === 2 && row.s === 0 && /疑似驶入禁行区/.test(row.info) && /21\.4% \/ 秒/.test(row.info) && row.evidence.length === 3, `入库：${row && row.id} · 第 ${row && row.m} 题 · 待复核 · 附图 ${row && row.evidence.length} 张（/api/events）`);
    check((await srv.events(0)).rows.length === 0, '合成图记录归入「AI 合成实测」，本地记录仍为空');
    await s4a;
    const review = app.locator('section.pane.inspector');
    const s4b = st.say(N.r4b);
    try {
      await review.locator('.ref').filter({ hasText: 'D0001' }).waitFor({ timeout: 15000 });
      check(/待复核/.test(await text(review.locator('.title-line'))), '看板「人工复核」：D0001 · 车辆穿行 · 待复核');
      await st.ring(review.locator('.ref'));
      await sleep(2200);
      await st.ring(review.locator('.title-line'));
    } catch (e) { check(false, '看板复核面板高亮：' + e.message.split('\n')[0]); }
    await s4b; await st.unring();

    // ── 自测报告：如实说明本题的验证状态 ──
    const report = fs.readFileSync(path.join(ROOT, 'docs', '验收', '逐项报告.md'), 'utf8');
    const p02 = (report.match(/\*\*02 交通｜[^\n]*/) || [''])[0];
    must(/部分满足/.test(p02) && /F1 75\.28%/.test(p02) && /驶入召回 ≥80%、每小时误报 ≤3、高速穿行事件都缺相应真值/.test(p02), '逐项报告 #02：部分满足；增补集 F1 75.28%；驶入、高速穿行缺真值');
    const s5 = st.say(N.r5);
    try {
      await st.click(app.getByRole('button', { name: '实测报告' }), { pause: 150 });
      await st.click(app.getByRole('button', { name: /v2\.1 增补集/ }), { pause: 150 });
      const m02 = app.locator('.validation .measure').filter({ hasText: '#02' });
      check(/75\.28%/.test(await text(m02)), `自测报告页面 · v2.1 增补集 #02：${await text(m02)}`);
      await st.ring(m02);
    } catch (e) { check(false, '自测报告页面展示：' + e.message.split('\n')[0]); }
    await s5; await st.unring();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) await record('02', spec);
