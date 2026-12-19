// 第 01 题 · 大客流风险识别与预警：第 5 段（完整产品演示）和亮点；其余段落在 jiangan.mjs。
//   node scripts/video/q01.mjs   豆包语音合成 3.0 配音，输出 提交视频/江岸智巡-01-演示视频.mp4
// 素材：工作台内置「连续分镜」（AI 合成的同一机位四张街区图，设定时标每分钟一张），打开页面即由本机模型逐张推理。
// 讲到的人数、密度、级别、进出、预测、记录编号都在录制时对照页面真实结果、/api/live、/api/events 核对。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { record, sleep, ROOT } from './jiangan.mjs';

// 现场重画的统计区：与内置分镜预设同一范围（先「全图统计」，再在画面上点四个顶点圈回来）
const AREA = [[0.08, 0.33], [0.93, 0.33], [0.96, 0.99], [0.04, 0.99]];
const FRAMES = [
  ['15:00:00', '蓝色预警', '5 人'],
  ['15:01:00', '黄色预警', '14 人'],
  ['15:02:00', '橙色预警', '19 人'],
  ['15:03:00', '橙色预警', '18 人']
];

export const spec = {
  lines: {
    m1: '下面实际操作。左边是 AI 合成的同一机位四张街区分镜，按每分钟一张设定时间，已由本机 {RT-DETR|R T DETR} 模型逐张检测，只给匿名人体框，不识别人脸。',
    r1a: '评分点一，划定区域计人数。先点「全图统计」，整张图 20 人；',
    r1b: '再点「统计区」，在画面上点四个顶点圈出范围，保存后区域里 18 人。',
    r1c: '橙线是出入口线，相邻两张图就近配对估算进出：到 {15:03|十五点零三分}，进入 1 人、离开 0 人。',
    r2a: '评分点二，热力图按每个人的站立点叠加，越红越挤。',
    r3a: '评分点三，四级预警：密度等于区域人数除以演示预设的 6 平方米。{15:00|十五点整} 5 人是蓝色，{15:01|十五点零一分} 14 人黄色，{15:02|十五点零二分} 19 人橙色。',
    r3b: '{15:03|十五点零三分}每平方米 3 人，橙色；把红色下限从 3.5 改成 3，保存，立刻升为红色预警。',
    r4a: '评分点四，未来 10 分钟趋势：实线从 5 人涨到 18 人，虚线按近期斜率中位数外推，10 分钟后约 68 人，这是外推，不是实测。',
    r5a: '要说明，自测里这题计数还没达标，23 张多人测试图平均误差约 22%，所以只作提示。点「提交人工复核」，',
    r5b: '截图和人数序列存进本机数据库，看板上出现 {D0001|D 零零零一} 红色预警，等值班人员处置。',
    h1: '亮点：区域和出入口线现画现算，热力图和检测框对照看，阈值页面上改、立刻生效，趋势外推不冒充实测。'
  },
  highlightTitle: '第 01 题的亮点',
  highlight: [
    ['区域、出入口线现画现算', '在画面上点选统计区和出入口线，保存后区域人数、密度、进出马上重算', '交互'],
    ['足点热力图 + 检测框对照', '按每个人框底中点叠加生成热力；检测框里青框计入区域、橙框只计全图', '可视化'],
    ['四级阈值页面可改', '蓝、黄、橙、红按密度分级，下限含本值、须严格递增，改完即生效并保存在本机', '规则'],
    ['趋势外推不冒充实测', '近期两两斜率中位数外推 10 分钟；不足 3 张或跨度不足 30 秒不给预测', '诚实']
  ],

  async demo({ st, app, srv, must, check, N }) {
    const chk = check || must;
    const R = app.locator('.pane.rules');
    const h2 = R.locator('h2');
    const row = (name) => R.locator('.field.output', { hasText: name }).first();
    const val = async (name) => (await row(name).locator('strong').innerText()).trim();
    const title = async () => (await h2.innerText()).trim();
    const button = (name) => app.getByRole('button', { name, exact: true });
    const chip = (t) => app.locator('.sequence button', { hasText: t });
    const toast = async () => (await app.locator('.toast').innerText().catch(() => '')).trim();
    const cv = app.locator('.stage canvas[role="img"]');
    const stored = async () => app.evaluate(() => JSON.parse(localStorage.getItem('rules-v5-1') || 'null'));

    // 在图片上按归一化坐标点一下：光标移过去、波纹、真实鼠标点击（镜头缩放已算进去）
    async function tapImage(nx, ny) {
      const g = await cv.evaluate((c) => { const b = c.getBoundingClientRect(); return { bw: b.width, bh: b.height, cw: c.width, ch: c.height }; });
      const k = Math.min(g.bw / g.cw, g.bh / g.ch);
      const px = g.bw / 2 + (nx - 0.5) * g.cw * k, py = g.bh / 2 + (ny - 0.5) * g.ch * k;
      const r = await st.sceneBox(cv);
      const s = st.toScreen({ x: r.x + px * (r.w / g.bw), y: r.y + py * (r.h / g.bh), w: 0, h: 0 });
      await st.page.evaluate(([x, y]) => window.V.cursor(x, y, true), [Math.round(s.x), Math.round(s.y)]);
      await sleep(800);
      await st.page.evaluate(() => window.V.tap());
      await st.page.mouse.click(s.x, s.y);
      await sleep(350);
    }

    // 开场：工作台已自动跑完内置连续分镜（第 1 段时在后台打开）
    await app.waitForFunction(() => /预警/.test(document.querySelector('.pane.rules h2')?.textContent || '') && !document.querySelector('.stage .loading'), null, { timeout: 300000 });
    const times = (await app.locator('.sequence button time').allInnerTexts()).map((s) => s.trim());
    must(times.join(',') === FRAMES.map((f) => f[0]).join(','), `连续分镜 4 张：${times.join('、')}（设定时标，每分钟一张）`);
    chk(/AI 分镜/.test(await app.locator('.viewtools').innerText()), '画面标注「AI 分镜 · 设定时标」：示例图是 AI 合成的');
    const live = await srv.live();
    must(live.done >= 4 && live.failed === 0 && live.recent.slice(0, 4).every((r) => r.m === 1), `本机模型已逐张分析 4 张分镜（/api/live done ${live.done}，失败 ${live.failed}）`);
    must(await title() === '橙色预警' && await val('区域人数') === '18 人' && await val('全图检出') === '20 人', '开场结果：橙色预警，区域 18 人，全图 20 人');

    await st.chapter('5 · 完整演示 · 本机模型分析四张分镜');
    await st.say(N.m1);

    // ── 评分点一：划定区域计人数 + 出入口进出 ──
    await st.chapter('5 · 完整演示 · 评分点一：划定区域计人数、出入口进出');
    st.score('划定区域实时计人数 · 出入口进出人数');
    await st.click(button('全图统计'));
    await sleep(300);
    must(await val('区域人数') === '20 人' && await val('全图检出') === '20 人', '全图统计：区域人数 20 人 = 全图检出 20 人');
    await st.ring(row('区域人数'));
    await st.say(N.r1a);
    await st.unring();
    await st.zoom({ x: 40, y: 330, w: 1340, h: 510 });
    await st.click(button('统计区'));
    const sr1b = st.say(N.r1b);
    for (const [x, y] of AREA) await tapImage(x, y);
    await st.click(button('保存区域'));
    await sleep(300);
    const area = (await stored())?.area || [];
    chk(area.length === 4 && area.every(([x, y], i) => Math.abs(x - AREA[i][0]) < 0.01 && Math.abs(y - AREA[i][1]) < 0.01), '画出的统计区已保存（四个顶点与目标相差 < 1%）');
    must(await val('区域人数') === '18 人' && await val('全图检出') === '20 人', '保存区域后：区域人数 18 人，全图检出 20 人');
    await st.unzoom(700);
    await st.ring(row('区域人数'));
    await sr1b;
    const gate = await val('过线进入 / 离开');
    must(gate === '1 / 0' && /15:03:00/.test(await app.locator('.viewtools').innerText()), `出入口线 A→B：到 15:03 过线进入 / 离开 = ${gate}`);
    await st.ring(row('过线进入 / 离开'));
    await st.say(N.r1c);
    await st.unring();

    // ── 评分点二：热力图 ──
    await st.chapter('5 · 完整演示 · 评分点二：人群密度热力图');
    st.score('人群密度热力图');
    chk(/active/.test((await button('热力图').getAttribute('class')) || ''), '热力图处于打开状态');
    await st.zoom({ x: 370, y: 335, w: 680, h: 445 });
    await st.say(N.r2a);
    await st.unzoom(700);

    // ── 评分点三：四级预警，阈值界面可改 ──
    await st.chapter('5 · 完整演示 · 评分点三：蓝黄橙红四级预警');
    st.score('蓝、黄、橙、红四级预警 · 阈值可在界面上改');
    must(await app.getByLabel('标定面积 (㎡)').inputValue() === '6', '标定面积 6 ㎡（演示预设）');
    const lv = [];
    await st.click(chip(FRAMES[0][0]), { pause: 100, after: 150 });
    lv.push([await title(), await val('区域人数')]);
    await st.ring(h2);
    const sr3a = st.say(N.r3a);
    await sleep(5200);
    for (const i of [1, 2]) {
      await st.click(chip(FRAMES[i][0]), { pause: 100, after: 150 });
      lv.push([await title(), await val('区域人数')]);
      await st.ring(h2);
      await sleep(800);
    }
    FRAMES.slice(0, 3).forEach(([t, level, n], i) => must(lv[i][0] === level && lv[i][1] === n, `${t}：${lv[i].join('，')}`));
    await sr3a;
    await st.click(chip(FRAMES[3][0]), { pause: 100, after: 150 });
    must(await title() === '橙色预警' && await val('区域人数') === '18 人' && await val('当前密度') === '3.00 人/㎡', '15:03：橙色预警，18 人，3.00 人/㎡');
    const red = app.getByLabel('红色阈值');
    must(await red.inputValue() === '3.5', '红色下限原为 3.5');
    const sr3b = st.say(N.r3b);
    await sleep(2600);
    await st.click(red, { pause: 100 });
    await red.fill('');
    await red.pressSequentially('3', { delay: 160 });
    await st.click(button('保存设置'), { pause: 100 });
    await sleep(300);
    chk(/设置已应用/.test(await toast()), '保存设置：提示「设置已应用，本机已保存」');
    must(await title() === '红色预警', '红色下限改为 3 后：3.00 人/㎡ 升为红色预警');
    await st.ring(h2);
    await sr3b;
    await st.unring();

    // ── 评分点四：未来 10 分钟趋势 ──
    await st.chapter('5 · 完整演示 · 评分点四：未来 10 分钟人数趋势');
    st.score('未来 10 分钟人数趋势');
    const chartText = (await app.locator('.chart').innerText()).replace(/\s+/g, ' ');
    const pred = (await R.locator('.predsteps').innerText()).replace(/\s+/g, ' ').trim();
    must(/未来 10 分钟预测 · 68 人/.test(chartText) && /\b5\b.*\b18\b.*\b68\b/.test(chartText) && /\+10 分 68 人$/.test(pred), `趋势：实测 5 → 18 人，10 分钟预测 68 人（${pred}）`);
    await st.zoom({ x: 40, y: 835, w: 1340, h: 200 });
    await st.say(N.r4a);
    await st.unzoom(700);

    // ── 自测状态 + 提交人工复核 → 数据库 ──
    await st.chapter('5 · 完整演示 · 提交人工复核，存进本机数据库');
    const hold = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', '验收', 'v21-holdout.json'), 'utf8')).totals.crowd;
    const report = fs.readFileSync(path.join(ROOT, 'docs', '验收', '逐项报告.md'), 'utf8');
    must(hold.n === 23 && Math.round(hold.mape * 100) === 22 && /01 大客流｜计数未达标/.test(report), `逐项自测：#01 计数未达标，增补独立集 ${hold.n} 张多人图平均误差 ${(hold.mape * 100).toFixed(2)}%`);
    const sr5a = st.say(N.r5a);
    await sleep(5500);
    await st.click(button('提交人工复核'));
    const dlg = app.locator('dialog[open]');
    await dlg.waitFor({ state: 'visible', timeout: 15000 });
    await sleep(500);
    chk(/附图 3 张/.test(await dlg.innerText()), '复核表单：主图 1 张、附图 3 张');
    await st.click(dlg.locator('label.agree input[type=checkbox]'), { pause: 100 });
    await st.click(dlg.getByRole('button', { name: '提交并查看记录' }), { pause: 100 });
    await app.waitForFunction(() => /已转入提示列表/.test(document.querySelector('.toast')?.textContent || ''), null, { timeout: 30000 });
    const t5 = await toast();
    const rec = (await srv.events(1)).rows.find((r) => r.id === 'D0001');
    must(/D0001/.test(t5) && rec && rec.m === 1 && /^红色预警 · 区域人数 18 人/.test(rec.info), `数据库记录 D0001：${rec && rec.info}`);
    chk(rec && rec.series.join(',') === '5,14,19,18' && rec.evidence.length === 3, '记录含人数序列 5→14→19→18 和 3 张附图');
    await sr5a;
    const item = app.locator('.feed .event').first();
    await item.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    if (await item.count()) await st.ring(item);
    await st.say(N.r5b);
    await st.unring();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await record('01', spec);
