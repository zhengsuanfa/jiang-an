// 第 07 题演示视频：跨点位图片轨迹溯源（页面 /#07，导航「轨迹溯源」）。
//   node scripts/video/q07.mjs              豆包语音合成 3.0 配音，输出 提交视频/江岸智巡-07-演示视频.mp4
// 公共段落（1–4、6–7）在 jiangan.mjs；这里只写第 5 段「完整产品演示」和亮点。
// 内置九张 AI 合成分镜（时间是设定的时标）；讲到的张数、点位、时间、相似度范围、记录编号都在录制时对照页面和 /api/events 核对。
import { record, sleep } from './jiangan.mjs';

// 讲稿里报的时间：内置分镜的设定时标（web/lesson.mjs indexLesson：15:00 起每张隔 3 分钟，点位按序轮换）
const PERSON = [['街口', '15:12:00'], ['咖啡店', '15:15:00'], ['砖墙', '15:18:00'], ['江边', '15:21:00']];
const ITEM = [['咖啡店', '15:03:00'], ['砖墙', '15:06:00'], ['江边', '15:09:00']];
// 框选范围：查询图里那位游客（归一化坐标，左上、右下）
const ROI = [[0.33, 0.14], [0.71, 0.99]];

await record('07', {
  lines: {
    m1: '完整演示：内置九张 {AI|A I} 合成分镜，按设定时标分在四个点位，已由本机模型建好外观索引。',
    m1w: '九张分镜正逐张交给本机模型检测，建外观索引。',
    m1w2: '每个人和物品只提取颜色块特征，不存人脸。',
    r1a: '评分点一，给一张截图里的人：穿红外套、背黑色双肩包的背影。点「框选」框出这个人，交本机模型重新检测。',
    r1w: '模型先找人体框，再取衣着色块。',
    r1c: '只比对衣着色块，不用人脸；页面写着：相似度不等于身份。',
    r2a: '评分点二，阈值 {65%|百分之六十五}，九张抓拍里找出 4 张，分在 4 个点位，相似度在 {70% 到 90%|百分之七十到九十} 之间。',
    r3a: '评分点三，按时间连成轨迹，画在街区平面图上：{15:12|十五点十二分} 街口，到 {15:21|二十一分} 江边，可以逐站播放。',
    r4a: '物也一样：换成「物品」，查询一只黄色行李箱。',
    r4b: '另外三个点位各找到一张，{15:03|十五点零三分} 到 {15:09|零九分}，路线跟着重画。',
    r5a: '选中江边这张，提交人工复核。',
    r5b: '记录 {D0001|D 零零零一} 写进本机数据库，待人工复核，不自动处置。分镜是 {AI|A I} 合成的；四个点位同一目标的找回率还缺专门素材，记为未证实。',
    h1: '亮点：只比对外观颜色块，不用人脸；推理全在本机；候选按时间自动连线；每条都要人工复核。'
  },
  highlightTitle: '第 07 题的亮点：按外观找、按时间连',
  highlight: [
    ['只看外观，不用人脸', '人员比对人体框里的衣着色块，物品比对类别、长宽比和下部色块；页面注明「相似度不等于身份」', '隐私'],
    ['框选即查', '在查询图上点两下框出目标，裁出区域交本机 RT-DETR 重新检测，再提取外观特征', '本机'],
    ['按时间自动连线', '候选按时间排序，在街区平面图上连成路线，可逐站播放；点位位置可手工校准', '轨迹'],
    ['只给候选，人工复核', '「复核当前图」把候选写进本机 SQLite，进看板待复核，不自动处置', '复核']
  ],
  async demo({ st, app, srv, must, check, N }) {
    const live0 = await srv.live();
    const searchbar = app.locator('.searchbar');
    const cards = app.locator('.gallery .result');
    const sample = app.locator('.trace .sample');
    const pic = sample.locator('canvas[role=img]');
    const typeSel = sample.locator('select');
    const routeMap = app.locator('.route-map');
    const count = app.locator('.matches .caption small');
    const playBtn = app.locator('.matches button').filter({ hasText: /路线/ });
    const info = (i) => cards.nth(i).locator(':scope > button'); // 卡片底部的说明按钮（另一个是放大按钮）

    // 读页面上的真实结果：卡片（点位 · 时间 · 相似度）
    const readCards = async () => (await cards.locator(':scope > button').allInnerTexts()).map((s) => {
      const m = s.replace(/\s+/g, ' ').match(/\d\d · (\S+) (\d\d:\d\d:\d\d)(?: (\d+)%)?/);
      return m ? { cam: m[1], time: m[2], score: Number(m[3]) } : { raw: s };
    });
    const same = (list, want) => list.length === want.length && want.every(([cam, time], i) => list[i].cam === cam && list[i].time === time);
    const tapScreen = async (x, y) => { // 光标移到屏幕坐标、波纹、真实鼠标点击（穿过舞台落在页面上）
      await st.page.evaluate(([a, b]) => window.V.cursor(a, b, true), [Math.round(x), Math.round(y)]);
      await sleep(900);
      await st.page.evaluate(() => window.V.tap());
      await st.page.mouse.click(Math.round(x), Math.round(y));
      await sleep(400);
    };
    const tapPicture = async ([nx, ny]) => { // 查询图上按归一化坐标点一下（与页面 Picture 的 contain 换算一致）
      const off = await pic.evaluate((c, [nx, ny]) => {
        const b = c.getBoundingClientRect(), k = Math.min(b.width / c.width, b.height / c.height);
        return { x: b.width / 2 + (nx - 0.5) * c.width * k, y: b.height / 2 + (ny - 0.5) * c.height * k };
      }, [nx, ny]);
      const box = await st.sceneBox(pic);
      const p = st.toScreen({ x: box.x + off.x, y: box.y + off.y, w: 0, h: 0 });
      await tapScreen(p.x, p.y);
    };

    // ── 开场：内置分镜、本机索引 ──
    await st.chapter('5 · 完整演示 · 内置分镜，本机建索引');
    await searchbar.waitFor({ state: 'visible', timeout: 60000 });
    if (!(await cards.count())) { // 后台还在建索引：先讲，不留空白
      await st.zoom({ x: 20, y: 225, w: 1880, h: 90 }, { scale: 1.6, anchorY: 300 }).catch(() => {});
      await st.say(N.m1w);
      if (!(await cards.count())) await st.say(N.m1w2);
      await cards.first().waitFor({ state: 'visible', timeout: 240000 });
      await sleep(500);
      await st.unzoom(800);
    }
    const sbText = await searchbar.innerText();
    must(/AI 分镜/.test(sbText) && /9 张 · 已导入 4 \/ 4 个点位/.test(sbText), '图库是内置 AI 分镜：9 张、4 / 4 个点位（页面）');
    const liveIdx = await srv.live();
    check(liveIdx.done - live0.done >= 9 && liveIdx.failed === 0, `九张分镜由本机模型检测建索引（/api/live：本次推理 ${liveIdx.done} 次、失败 ${liveIdx.failed} 次）`);
    const sm1 = st.say(N.m1);
    await sleep(1000);
    await st.ring(searchbar.locator('.mutetext'));
    await sm1;
    await st.unring();

    // ── 评分点一：给一张截图里的人 ──
    await st.chapter('5 · 完整演示 · 给一张截图里的人');
    st.score('给一张截图里的人或物（按外观，不用人脸）');
    must((await typeSel.inputValue()) === '人员外观', '查询类型：人员外观（页面）');
    await st.zoom({ x: 32, y: 322, w: 484, h: 380 }, { ms: 900 });
    const s1 = st.say(N.r1a);
    await sleep(1500);
    await st.click(sample.getByRole('button', { name: '框选' }));
    await sample.getByRole('button', { name: '应用' }).waitFor({ timeout: 10000 });
    await tapPicture(ROI[0]);
    await tapPicture(ROI[1]);
    await sleep(300);
    const before = (await srv.live()).done;
    await st.click(sample.getByRole('button', { name: '应用' }));
    const cropDone = sample.getByRole('button', { name: '框选' }).waitFor({ state: 'visible', timeout: 120000 });
    await s1;
    let ready = false;
    cropDone.then(() => { ready = true; }, () => {});
    await sleep(100);
    if (!ready) await st.say(N.r1w); // 模型还在算就多讲一句
    await cropDone;
    await sleep(400);
    const liveCrop = await srv.live();
    check(liveCrop.done === before + 1 && liveCrop.recent[0].m === 7 && liveCrop.failed === 0, `框选区域交本机模型重新检测（/api/live：#07 推理 1 次，${liveCrop.recent[0]?.ms} ms）`);
    const hint = await sample.locator('small').innerText();
    must(/衣着色块/.test(hint) && /相似度不等于身份/.test(hint), `页面注明「${hint.trim()}」`);
    const s3 = st.say(N.r1c);
    await st.ring(sample.locator('small'));
    await s3;
    await st.unring();

    // ── 评分点二：在多个摄像头的抓拍图里找出来 ──
    await st.chapter('5 · 完整演示 · 在多个点位的抓拍里找出来');
    st.score('在多个摄像头的抓拍图里找出它出现过的图片');
    const person = await readCards();
    console.log('  人员外观候选：', JSON.stringify(person));
    must((await count.innerText()).replace(/\s+/g, ' ').trim() === '4 张 · 4 个点位', '候选 4 张 · 4 个点位（页面）');
    must(/外观阈值 65%/.test(await sample.innerText()), '外观阈值 65%（页面）');
    must(same(person, PERSON), '候选按时间：' + person.map((r) => `${r.cam} ${r.time}`).join('、'));
    must(person.every((r) => r.score >= 70 && r.score <= 90), '相似度都在 70%–90%：' + person.map((r) => r.score + '%').join(' / '));
    await st.unzoom(800);
    const s4 = st.say(N.r2a);
    await st.ring(count);
    await sleep(1800);
    await st.ring(app.locator('.matches'));
    await sleep(1800);
    await st.ring(info(0));
    await sleep(1400);
    await st.ring(info(3));
    await s4;
    await st.unring();

    // ── 评分点三：按时间串成轨迹，画在街区平面图上 ──
    await st.chapter('5 · 完整演示 · 按时间串成轨迹，画在平面图上');
    st.score('按时间串成轨迹，画在街区平面图上');
    const stops = (await routeMap.locator('.stop').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
    must(stops.join(' | ') === '01 · 街口 15:12:00 | 02 · 咖啡店 15:15:00 | 03 · 砖墙 15:18:00 | 04 · 江边 15:21:00', '平面图四个点位按时间：' + stops.join('，'));
    const s6 = st.say(N.r3a);
    await st.ring(routeMap);
    await sleep(1600);
    await st.unring();
    await st.click(playBtn);
    await app.waitForFunction(() => [...document.querySelectorAll('.matches button')].some((b) => b.textContent.includes('播放路线')), null, { timeout: 20000 }).catch(() => {});
    check(/04 · 江边/.test(await routeMap.locator('.stop.active').innerText().catch(() => '')), '播放路线逐站走到 04 · 江边（页面）');
    await s6;

    // ── 或物：行李箱 ──
    await st.chapter('5 · 完整演示 · 换成物品：行李箱');
    st.score('给一张截图里的人或物（按外观，不用人脸）');
    const s9 = st.say(N.r4a);
    await st.pointAt(typeSel);
    await st.page.evaluate(() => window.V.tap());
    await typeSel.selectOption('物品');
    await sleep(700);
    await st.ring(pic);
    await s9;
    await st.unring();
    const item = await readCards();
    console.log('  物品候选：', JSON.stringify(item));
    must((await count.innerText()).replace(/\s+/g, ' ').trim() === '3 张 · 3 个点位', '物品候选 3 张 · 3 个点位（页面）');
    must(same(item, ITEM), '物品候选按时间：' + item.map((r) => `${r.cam} ${r.time}`).join('、'));
    const s10 = st.say(N.r4b);
    await st.ring(app.locator('.matches'));
    await sleep(2600);
    await st.ring(routeMap);
    await s10;
    await st.unring();

    // ── 提交人工复核：写进本机数据库 ──
    await st.chapter('5 · 完整演示 · 提交人工复核，写进数据库');
    const s11 = st.say(N.r5a);
    await st.click(info(2));
    await st.click(app.getByRole('button', { name: '复核当前图' }));
    const dlg = app.locator('dialog').filter({ hasText: '提交人工复核' });
    await dlg.waitFor({ state: 'visible', timeout: 10000 });
    await sleep(400);
    await st.click(dlg.locator('label.agree input[type=checkbox]'));
    await st.click(dlg.getByRole('button', { name: '提交并查看记录' }));
    await s11;
    let ev = await srv.events(1);
    for (let i = 0; i < 20 && !ev.rows.length; i++) { await sleep(300); ev = await srv.events(1); }
    const row = ev.rows[0] || {};
    must(ev.rows.length === 1 && row.id === 'D0001' && row.m === 7 && row.s === 0, `数据库新增 1 条轨迹候选：${row.id}，#0${row.m}，状态待复核（/api/events）`);
    check(row.info === '外观候选 · 3 张' && row.place === '江边' && row.capture === '15:09:00' && row.demo === true, `记录内容：${row.info}，${row.place} ${row.capture}，归入 AI 合成实测（/api/events）`);
    check(/仅为外观候选，不确认身份/.test(row.log?.[0]?.msg || ''), '处置记录注明「仅为外观候选，不确认身份」（/api/events）');
    await sleep(600);
    const s12 = st.say(N.r5b);
    const mark = app.getByText('D0001').first();
    if (await mark.count()) await st.ring(mark).catch(() => {});
    await s12;
    await st.unring();
  }
});
