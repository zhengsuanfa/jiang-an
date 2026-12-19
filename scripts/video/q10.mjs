// 第 10 题演示视频：统一预警与人工复核看板（第 5 段 + 亮点；其余段落见 jiangan.mjs）
//   node scripts/video/q10.mjs
// 第 5 段：空看板 → #09 一句话查图提交复核 → #07 轨迹溯源提交复核 → 看板（列表、地图、截图）
//          → 确认 → 已处置、误报（带备注）→ 值班日报、导出 CSV。全部真实服务端 + 本机模型 + 真实点击。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { record, sleep } from './jiangan.mjs';

const DL = path.join(os.tmpdir(), 'jiangan-video-10', 'download');

await record('10', {
  appPath: '/#09', // 一句话查图在第 1–4 段期间先用本机模型给 AI 合成抓拍图建索引
  lines: {
    w1: '一句话查图正在用本机模型给 AI 合成抓拍图建索引，稍等片刻。',
    m1: '下面是完整演示。先看综合看板：临时库开场是空的，提示总数为零。',
    r1: '评分点一，把各题提示汇到一个看板。提示要由工作台的真实推理产生，先到 {#09|零九} 一句话查图。',
    r1b: '9 张 AI 合成抓拍图已在本机建好索引，搜“红外套加黑背包”，命中 5 张，把第一张提交人工复核。',
    r2: '再到 {#07|零七} 轨迹溯源：同一个图库按衣着外观找人，候选按时间串成轨迹，也提交一条。',
    r3: '回到看板：左边提示列表，中间地图点位，右边是截图和摘要。地图是 {Three.js|three j s} 示意街区，不是真实地理坐标。',
    r3b: '示例图都是 AI 合成的，记录归入「AI 合成实测」空间，和本地记录分开统计；这个空间里，看板还会在本机把 {#01|零一} 到 {#06|零六} 的示例逐个跑一遍，满足规则的列为候选，不会自动处置。',
    r4: '评分点二，每条提示有确认、误报、已处置三个按钮。这条查图候选先点确认，再点已处置，处置记录逐条写进数据库。',
    r4b: '轨迹这条，复核后只是外观相似、不是同一人：写上备注，标记误报。',
    r5: '评分点三，值班日报按当天新增和每一步操作自动汇总：已处置 1 条、误报 1 条，明细里是处置记录。',
    r5b: '一键导出 {CSV|C S V}，也可以直接打印。',
    h1: '亮点：各题提示统一入库，列表、地图、截图联动；三个按钮按顺序把关，每一步都留处置记录；值班日报自动生成、可导出。'
  },
  highlightTitle: '统一预警与人工复核看板的亮点',
  highlight: [
    ['统一入库', '#01–#09 的提示经 /api/add 写进 SQLite，SSE 推回看板', '后端'],
    ['列表 · 地图 · 截图联动', 'Three.js 示意街区，同点位并图钉，列表保留每条记录', '看板'],
    ['按顺序复核、全程留痕', '确认后才能已处置；误报、重新复核、备注都写进处置记录', '复核'],
    ['值班日报自动生成', '按当天新增和操作记录汇总，可导出 CSV、打印', '日报']
  ],
  async demo({ st, app, srv, must, check, N }) {
    const btn = (name) => app.getByRole('button', { name, exact: true });
    const indexReady = () => app.evaluate(() => document.querySelectorAll('.matches .result').length > 0 && !/建索引|建立索引/.test(document.querySelector('.searchbar')?.innerText || '')).catch(() => false);
    const waitIndex = () => app.waitForFunction(() => document.querySelectorAll('.matches .result').length > 0 && !/建索引|建立索引/.test(document.querySelector('.searchbar')?.innerText || ''), null, { timeout: 400000 });

    await st.chapter('5 · 完整演示 · 开场空看板');
    if (!(await indexReady())) { await st.say(N.w1); await waitIndex(); }
    const e0 = await srv.events(0), e1 = await srv.events(1);
    must(e0.rows.length === 0 && e1.rows.length === 0, '演示开始时本地记录、AI 合成实测都为 0 条');

    // ── 空看板 ──
    const sm1 = st.say(N.m1);
    await st.click(app.locator('header nav button', { hasText: '综合看板' }));
    await app.waitForSelector('.board .overview');
    check(/提示总数\s*00/.test(await app.locator('.overview').innerText()), '看板提示总数显示 00');
    await st.ring(app.locator('.overview'));
    await sm1;
    await st.unring();

    // ── 评分点一：#09 一句话查图 → 提交复核 ──
    await st.chapter('5 · 完整演示 · 工作台真实推理后提交复核');
    st.score('#01–#09 的提示汇到一个看板');
    const sr1 = st.say(N.r1);
    await st.click(app.locator('.launch button', { hasText: '图像检索' }));
    await waitIndex();
    await sr1;
    const pool = await app.locator('.searchbar').innerText();
    const cap = await app.locator('.matches .caption').first().innerText();
    check(/9 张/.test(pool), '一句话查图：AI 分镜图库 9 张');
    check(/候选图片\s*5 张/.test(cap) && (await app.locator('.query input').inputValue()).includes('红外套'), '「红外套＋黑背包」命中 5 张');
    await st.ring(app.locator('.matches .result').first());
    const sr1b = st.say(N.r1b);
    await sleep(2500);
    await st.unring();
    await st.click(btn('复核当前图'));
    await app.waitForSelector('form.form .agree input');
    await sr1b;
    await st.click(app.locator('form.form .agree input'));
    await st.click(btn('提交并查看记录'));
    await app.waitForSelector('.inspector', { timeout: 30000 });
    const a1 = (await srv.events(1)).rows.find((r) => r.m === 9);
    must(a1 && a1.s === 0 && /提交复核/.test(a1.log[0].msg), `#09 查图候选已写入数据库：${a1 && a1.id}，待复核`);

    // ── #07 轨迹溯源（同一图库，不再推理）→ 提交 ──
    const sr2 = st.say(N.r2);
    await st.click(app.locator('header nav button', { hasText: '轨迹溯源' }));
    await app.waitForFunction(() => document.querySelectorAll('.matches .result').length > 0, null, { timeout: 120000 });
    await st.ring(app.locator('.trace'));
    await sleep(2500);
    await st.unring();
    await st.click(btn('复核当前图'));
    await app.waitForSelector('form.form .agree input');
    await st.click(app.locator('form.form .agree input'));
    await st.click(btn('提交并查看记录'));
    await app.waitForSelector('.inspector', { timeout: 30000 });
    await sr2;
    const a2 = (await srv.events(1)).rows.find((r) => r.m === 7);
    must(a2 && a2.s === 0 && /提交复核/.test(a2.log[0].msg), `#07 外观候选已写入数据库：${a2 && a2.id}，待复核`);

    // ── 看板：列表、地图、截图 ──
    await st.chapter('5 · 完整演示 · 看板：列表、地图点位、截图');
    st.score('#01–#09 的提示汇到一个看板');
    const sr3 = st.say(N.r3);
    await sleep(600);
    await st.ring(app.locator('.feed'));
    await sleep(2600);
    await st.ring(app.locator('.city'));
    await sleep(3000);
    await st.ring(app.locator('.inspector .evidence'));
    await sr3;
    await st.unring();
    const sp = await app.locator('.pagebar select').inputValue();
    check(sp === '1', '看板数据空间已切到「AI 合成实测」');
    const lessons = (await srv.events(1)).rows.filter((r) => r.lesson).length;
    const chip = await app.locator('.lesson-progress').count();
    check(chip > 0 || lessons > 0, `看板正在本机分析 #01–#06 示例（进度条 ${chip ? '在' : '无'}，已加入候选 ${lessons} 条）`);
    await st.ring(app.locator('.pagebar select'));
    const sr3b = st.say(N.r3b);
    await sleep(3500);
    if (await app.locator('.lesson-progress').count()) await st.ring(app.locator('.lesson-progress'));
    await sr3b;
    await st.unring();

    // ── 评分点二：确认 → 已处置；误报 ──
    await st.chapter('5 · 完整演示 · 确认 / 误报 / 已处置');
    st.score('确认 / 误报 / 已处置 三个按钮和处置记录');
    await st.click(app.locator('.feed .event', { hasText: '图像检索' }));
    await st.zoom({ x: 1335, y: 360, w: 570, h: 680 });
    const ins = app.locator('.inspector');
    const sr4 = st.say(N.r4);
    await st.ring(ins.locator('.acts'));
    await sleep(1800);
    await st.unring();
    await st.click(ins.getByRole('button', { name: '确认', exact: true }));
    await app.waitForFunction(() => /人工确认/.test(document.querySelector('.inspector .history')?.innerText || ''), null, { timeout: 15000 });
    await st.click(ins.getByRole('button', { name: '已处置', exact: true }));
    await app.waitForFunction(() => /已处置/.test(document.querySelector('.inspector .history')?.innerText || ''), null, { timeout: 15000 });
    await st.ring(ins.locator('.history'));
    await sr4;
    const b1 = (await srv.events(1)).rows.find((r) => r.id === a1.id);
    must(b1.s === 2 && b1.log.map((l) => l.msg).slice(1).join('|') === '人工确认|已处置', `${a1.id} 状态 已处置；处置记录：提交复核 → 人工确认 → 已处置`);
    await st.unring();
    await st.unzoom(700);
    await st.click(app.locator('.feed .event', { hasText: '轨迹候选' }));
    await st.zoom({ x: 1335, y: 360, w: 570, h: 680 });
    const sr4b = st.say(N.r4b);
    await st.type(ins.locator('.notes input'), '外观相似，非同一人', { delay: 120 });
    await st.click(ins.getByRole('button', { name: '误报', exact: true }));
    await app.waitForFunction(() => /标记误报/.test(document.querySelector('.inspector .history')?.innerText || ''), null, { timeout: 15000 });
    await st.ring(ins.locator('.history'));
    await sr4b;
    const b2 = (await srv.events(1)).rows.find((r) => r.id === a2.id);
    must(b2.s === 3 && b2.log.at(-1).msg === '标记误报 · 外观相似，非同一人', `${a2.id} 状态 误报；处置记录「标记误报 · 外观相似，非同一人」`);
    await st.unring();
    await st.unzoom(700);

    // ── 评分点三：值班日报 ──
    await st.chapter('5 · 完整演示 · 自动出值班日报');
    st.score('自动出值班日报');
    await st.click(app.locator('header nav button', { hasText: '值班日报' }));
    await app.waitForSelector('.report .reportstats');
    await sleep(600);
    const stats = await app.locator('.reportstats').innerText();
    const all = (await srv.events(1)).rows;
    must(all.filter((r) => r.s === 2).length === 1 && all.filter((r) => r.s === 3).length === 1, '数据库：已处置 1 条、误报 1 条');
    must(/1\s*已处置/.test(stats) && /1\s*误报/.test(stats), '日报页显示 已处置 1、误报 1');
    const sr5 = st.say(N.r5);
    await st.ring(app.locator('.reportstats'));
    await sleep(3000);
    await st.ring(app.locator('.reportbody .reportrow', { hasText: a1.id }));
    await sr5;
    await st.unring();
    fs.mkdirSync(DL, { recursive: true });
    const sr5b = st.say(N.r5b);
    const dlP = app.page().waitForEvent('download', { timeout: 30000 });
    await st.click(btn('导出 CSV'));
    const dl = await dlP;
    const file = path.join(DL, dl.suggestedFilename());
    await dl.saveAs(file);
    const csv = fs.readFileSync(file, 'utf8');
    must(/^值班日报-\d{4}-\d\d-\d\d\.csv$/.test(dl.suggestedFilename()) && csv.includes(a1.id) && csv.includes('人工确认') && csv.includes('已处置') && csv.includes('标记误报 · 外观相似'), `导出 ${dl.suggestedFilename()}：含 ${a1.id}、${a2.id} 的处置记录`);
    await st.ring(btn('导出 CSV'));
    await sr5b;
    await st.unring();
  }
});
