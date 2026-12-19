// 第 05 题 · 异常聚集识别：第 5 段（完整产品演示）和亮点；其余段落由 jiangan.mjs 统一录制。
//   node scripts/video/q05.mjs
// 演示素材是页面内置的四张 AI 合成连续分镜（同一机位、设定时标每 60 秒一张），打开页面即由本机 RT-DETR 逐张推理。
// 讲到的人数、净增、持续秒数、白名单效果、提交编号都在录制时对照页面真实结果、/api/live 与 /api/events 核对。
import { fileURLToPath } from 'node:url';
import { record, sleep } from './jiangan.mjs';
import { normalConfig } from '../../web/logic.mjs';

const T = ['15:00:00', '15:01:00', '15:02:00', '15:03:00'];
// 表演区四个角（图片内归一化坐标）：围住 15:03 那张中间围观的人群
const SHOW = [[0.25, 0.45], [0.8, 0.45], [0.85, 0.92], [0.2, 0.92]];

export const spec = {
  highlightTitle: '第 05 题的亮点',
  lines: {
    m1: '下面实际操作。页面一打开，本机 {RT-DETR|R T DETR} 模型已把内置的四张 AI 合成分镜逐张分析完：同一机位，设定时标每隔一分钟一张。',
    r1a: '评分点一，人数短时间快速上升：青色观察区里，{15:00|十五点} 5 人，{15:01|十五点零一分} 12 人，',
    r1b: '{15:02|十五点零二分} 到了 19 人，两分钟净增 14 人，超过设定的 8 人，提示「人数突增」。',
    r2a: '评分点二，长时间滞留围聚：{15:03|十五点零三分} 还有 18 人，不少于 10 人已持续 120 秒，超过设定的 1 分钟，提示「持续围聚」；默认是 10 分钟，可在右边改。',
    r4a: '有提示就点「提交人工复核」，勾选确认后提交。',
    r4b: '截图、人数序列和附图存进本机数据库，看板上出现待复核提示 {D0001|D 零零零一}。',
    r3a: '评分点三，白名单。回到 {15:01|十五点零一分}：右上角绿框是排队区，默认免提示，现在不提示；',
    r3b: '关掉排队区免提示，排队的 2 人算进来，净增 9 人，就成了「人数突增」；再打开，恢复不提示。',
    r3c: '再围着中间的人群画一个表演区，四个角点完、保存。',
    r3d: '打开表演区免提示，围观的人不再计入，「持续围聚」的提示随之取消。',
    r3e: '最后打开活动时段免提示，填 {15:00 到 16:00|十五点到十六点}，这段时间一律不提示，提交按钮也变灰。',
    r5: '以上是规则在合成分镜上的演示，真实场景的事件还没有实测验证。',
    h1: '亮点：突增看两分钟净增，围聚看连续时长；三种白名单直接作用在计数和时段上；每条提示留截图和人数序列，交人工复核。'
  },
  highlight: [
    ['两分钟窗口看净增', '当前图减去往前 120 秒内的最低人数；增量阈值可在界面上改', '突增'],
    ['按设定时标累计时长', '连续不少于人数下限才累计；采集间隔超过 60 秒不累计', '围聚'],
    ['三种白名单', '排队区、表演区从计数里剔除；活动时段内整段不提示，也不能送核', '白名单'],
    ['提交即留证', '截图、人数序列、前后附图写进本机 SQLite，看板人工复核', '复核']
  ],
  async demo({ st, app, srv, must, N }) {
    const seqBtn = (t) => app.locator('.sequence button', { hasText: t });
    const title = app.locator('.rules h2');
    const stat = (k) => app.locator('.rules .field.output', { hasText: k });
    const field = (k) => app.locator('.params label.field', { hasText: k });
    const sw = (k) => field(k).locator('input');
    const saveBtn = app.locator('.rules form button', { hasText: '保存设置' });
    const commitBtn = app.locator('.commit button', { hasText: '提交人工复核' });
    const canvas = app.locator('.stage .picture canvas[role=img]');
    // 右侧「分析结果」的真实文字 → 数字
    const read = async () => {
      await sleep(250);
      const o = await app.evaluate(() => ({
        title: document.querySelector('.rules h2')?.textContent || '',
        stats: [...document.querySelectorAll('.rules .field.output')].map((e) => e.innerText.replace(/\s+/g, ' ')).join(' | '),
        commit: !!document.querySelector('.commit button')?.disabled
      }));
      const num = (re) => { const m = o.stats.match(re); return m ? Number(m[1]) : NaN; };
      return { ...o, n: num(/区域人数 (\d+) 人/), rise: num(/净增 \+(\d+)/), stay: num(/持续 ≥ 10 人 (\d+) 秒/) };
    };
    const show = (r) => `「${r.title}」${r.stats}`;
    const inputVal = async (k) => Number(await field(k).locator('input').inputValue());
    // 图片内归一化坐标 → 页面坐标（与 Picture 组件的换算一致，contain 模式）
    const imgPt = (x, y) => canvas.evaluate((c, [x, y]) => {
      const b = c.getBoundingClientRect(), k = Math.min(b.width / c.width, b.height / c.height);
      return { x: b.left + b.width / 2 + (x - 0.5) * c.width * k, y: b.top + b.height / 2 + (y - 0.5) * c.height * k };
    }, [x, y]);
    const imgBox = async (x0, y0, x1, y1) => { const a = await imgPt(x0, y0), b = await imgPt(x1, y1); return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; };
    const ringBox = async (b) => { const r = st.toScreen(b); await st.page.evaluate(([x, y, w, h]) => window.V.ring(x, y, w, h), [r.x, r.y, r.w, r.h].map(Math.round)); };
    const ringAll = async (locs) => {
      const bs = await Promise.all(locs.map((l) => st.sceneBox(l)));
      const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
      await ringBox({ x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y });
    };
    // 在图片上点一个点（画表演区）：光标、波纹和真实点击用同一个屏幕坐标
    const clickImg = async (x, y) => {
      const p = await imgPt(x, y), s = st.toScreen({ x: p.x, y: p.y, w: 0, h: 0 });
      await st.page.evaluate(([x, y]) => window.V.cursor(x, y, true), [Math.round(s.x), Math.round(s.y)]);
      await sleep(860);
      await st.page.evaluate(() => window.V.tap());
      await st.page.mouse.click(s.x, s.y);
      await sleep(380);
    };
    let r;

    // ── 开场：内置分镜已在后台由本机模型分析完 ──
    await st.chapter('5 · 完整演示 · 四张连续分镜，本机推理');
    await app.waitForFunction(() => document.querySelectorAll('.sequence button').length === 4 && !document.querySelector('.stage .loading'), null, { timeout: 180000 });
    const live = await srv.live();
    const runs5 = live.recent.filter((x) => x.m === 5).length;
    must(live.failed === 0 && runs5 >= 4 && live.done >= 4, `本机模型已逐张分析四张分镜（/api/live：#05 推理 ${runs5} 次，失败 ${live.failed}）`);
    const times = await app.locator('.sequence button time').allInnerTexts();
    must(times.join(',') === T.join(','), `四张分镜，设定时标 ${times.join(' / ')}，每隔 60 秒`);
    must(/AI 分镜 · 设定时标/.test(await app.locator('.viewtools').innerText()), '页面标注「AI 分镜 · 设定时标」（合成图、示例时间）');
    const sm1 = st.say(N.m1);
    await sleep(2200);
    await st.ring(app.locator('.sequence'));
    await sleep(3000);
    await st.ring(app.locator('.viewtools span').nth(1));
    await sm1;
    await st.unring();

    // ── 评分点一：人数短时间快速上升 ──
    await st.chapter('5 · 完整演示 · 评分点一：人数短时间快速上升');
    st.score('识别某区域人数在短时间内快速上升');
    const s1 = st.say(N.r1a);
    await sleep(1800);
    await ringBox(await imgBox(0.05, 0.32, 0.97, 0.995)); // 青色观察区
    await sleep(1700);
    await st.unring();
    await st.click(seqBtn(T[0]));
    r = await read(); must(r.n === 5 && r.title === '未触发聚集规则', `15:00 观察区 5 人：${show(r)}`);
    await st.ring(stat('区域人数'));
    await sleep(600);
    await st.click(seqBtn(T[1]));
    r = await read(); must(r.n === 12 && r.rise === 7 && r.title === '未触发聚集规则', `15:01 观察区 12 人：${show(r)}`);
    await st.ring(stat('区域人数'));
    await s1;
    const s2 = st.say(N.r1b);
    await st.click(seqBtn(T[2]));
    r = await read(); must(r.n === 19 && r.rise === 14 && /人数突增/.test(r.title), `15:02 观察区 19 人、两分钟净增 14：${show(r)}`);
    must(await inputVal('2 分钟增量') === 8, '规则设置「2 分钟增量」= 8 人（内置分镜预设）');
    await st.ring(stat('近两分钟净增'));
    await sleep(2600);
    await st.ring(title);
    await s2;
    await st.ring(app.locator('.chart'), { ms: 1200 });

    // ── 评分点二：长时间滞留围聚 ──
    await st.chapter('5 · 完整演示 · 评分点二：长时间滞留围聚');
    st.score('识别人群长时间滞留围聚');
    const s3 = st.say(N.r2a);
    await st.click(seqBtn(T[3]));
    r = await read(); must(r.n === 18 && r.stay === 120 && r.title === '持续围聚', `15:03 观察区 18 人、≥10 人已持续 120 秒：${show(r)}`);
    must(await inputVal('持续时间') === 1 && await inputVal('围聚人数下限') === 10, '规则设置「持续时间」= 1 分钟、「围聚人数下限」= 10 人');
    await st.ring(stat('区域人数'));
    await sleep(2400);
    await st.ring(stat('持续'));
    await sleep(3000);
    await st.ring(title);
    await s3;
    must(normalConfig[5].stay === 10, `默认持续时间 ${normalConfig[5].stay} 分钟（web/logic.mjs normalConfig）`);

    // ── 数据保存：提交人工复核 → 本机数据库 → 看板 ──
    await st.chapter('5 · 完整演示 · 提交人工复核，存进本机数据库');
    const s5 = st.say(N.r4a);
    await st.click(commitBtn);
    const dlg = app.locator('dialog[open]');
    await dlg.waitFor({ timeout: 15000 });
    const dt = await dlg.innerText();
    must(/持续围聚 · 区域人数 18 人/.test(dt) && /附图 3 张/.test(dt), '提交弹窗：持续围聚 · 区域人数 18 人，主图 1 张、附图 3 张');
    await st.ring(dlg.locator('strong').first(), { ms: 1600 });
    await st.click(dlg.locator('label.agree input[type=checkbox]'));
    await st.click(dlg.getByRole('button', { name: '提交并查看记录' }));
    const toast = app.locator('.toast', { hasText: '已转入提示列表' });
    await toast.waitFor({ timeout: 20000 });
    const tt = await toast.innerText();
    must(/D0001/.test(tt), `页面提示「${tt.trim()}」`);
    const ev = await srv.events(1);
    const row = ev.rows.find((x) => x.id === 'D0001');
    must(row && row.m === 5 && row.place === '滨江步道' && row.info.startsWith('持续围聚') && row.s === 0, `数据库 events：D0001 · 第 ${row && row.m} 题 · ${row && row.place} · ${row && row.info.split(' · ')[0]} · 待复核（/api/events）`);
    must(JSON.stringify(row.series) === '[5,12,19,18]' && row.evidence.length === 3 && row.capture === '15:03:00', `D0001 存了人数序列 ${JSON.stringify(row.series)}、附图 ${row.evidence.length} 张、设定时标 ${row.capture}`);
    must((await srv.events(0)).rows.length === 0, '合成分镜的提交归入「AI 合成实测」，本地记录空间未写入');
    await s5;
    const s6 = st.say(N.r4b);
    await app.locator('.pane.inspector', { hasText: 'D0001' }).waitFor({ timeout: 15000 });
    await sleep(500);
    await st.ring(app.locator('.pane.inspector'));
    await sleep(2600);
    await st.ring(app.locator('.pane.feed button.event', { hasText: '异常聚集' }).first());
    await s6;
    await st.unring();

    // ── 评分点三：白名单（排队区、表演区、活动时段）──
    await st.chapter('5 · 完整演示 · 评分点三：白名单');
    st.score('可设“白名单”：排队区、表演区、活动时段不提示');
    const s7 = st.say(N.r3a);
    await st.click(app.getByRole('button', { name: /第 05 题/ }));
    await app.waitForFunction(() => document.querySelectorAll('.sequence button').length === 4 && !document.querySelector('.stage .loading'), null, { timeout: 60000 });
    r = await read(); must(r.title === '持续围聚' && r.n === 18, `回到第 05 题，分镜结果不变：${show(r)}`);
    await st.click(seqBtn(T[1]));
    r = await read(); must(r.n === 12 && r.rise === 7 && r.title === '未触发聚集规则' && await sw('排队区免提示').isChecked(), `15:01 排队区免提示（默认开）：${show(r)}`);
    await ringBox(await imgBox(0.71, 0.11, 1.0, 0.55)); // 绿色排队区
    await sleep(2200);
    await st.ring(stat('近两分钟净增'));
    await s7;
    const s8 = st.say(N.r3b);
    await st.click(sw('排队区免提示'));
    await st.click(saveBtn);
    r = await read(); must(r.n === 14 && r.rise === 9 && r.title === '人数突增', `关掉排队区免提示：${show(r)}（排队区内 2 人计入）`);
    await st.ring(title);
    await sleep(2200);
    await st.click(sw('排队区免提示'));
    await st.click(saveBtn);
    r = await read(); must(r.n === 12 && r.rise === 7 && r.title === '未触发聚集规则', `重新打开排队区免提示：${show(r)}`);
    await st.unring();
    await s8;
    // 表演区：在图片上画四个角
    const s9 = st.say(N.r3c);
    await st.click(seqBtn(T[3]));
    await st.click(app.getByRole('button', { name: '表演区', exact: true }));
    await st.zoom({ x: 370, y: 335, w: 680, h: 445 }, { ms: 800 });
    for (const [x, y] of SHOW) await clickImg(x, y);
    must(/表演区 · 4 点/.test(await app.locator('.bar.tools').innerText()), '表演区已点 4 个角');
    await st.unzoom(700);
    await st.click(app.getByRole('button', { name: '保存区域' }));
    await s9;
    const s10 = st.say(N.r3d);
    await st.click(sw('表演区免提示'));
    await st.click(saveBtn);
    r = await read(); must(r.n < 10 && r.stay === 0 && r.title === '未触发聚集规则', `打开表演区免提示：${show(r)}`);
    await st.ring(title);
    await s10;
    await st.unring();
    // 活动时段
    const s11 = st.say(N.r3e);
    await st.click(sw('表演区免提示'));
    await st.click(sw('活动时段免提示'));
    const from = app.getByLabel('开始时段'), to = app.getByLabel('结束时段');
    await st.click(from, { after: 150 }); await from.fill('15:00'); await sleep(300);
    await st.click(to, { after: 150 }); await to.fill('16:00'); await sleep(300);
    await st.click(saveBtn);
    r = await read(); must(r.title === '白名单时段 · 不提示' && r.commit === true, `活动时段 15:00–16:00 免提示：${show(r)}，「提交人工复核」不可点`);
    await st.ring(title);
    await sleep(2600);
    await st.ring(commitBtn);
    await s11;
    await st.unring();
    await st.say(N.r5);
  }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) await record('05', spec);
