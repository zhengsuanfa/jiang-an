// 第 09 题演示视频：一句话查图（页面 /#09，导航「一句话查图」）。
//   node scripts/video/q09.mjs              豆包语音合成 3.0 配音，输出 提交视频/江岸智巡-09-演示视频.mp4
// 公共段落（1–4、6–7）在 jiangan.mjs；这里只写第 5 段「完整产品演示」和亮点。
// 没有本机图库时用内置九张 AI 合成分镜（web/lesson.mjs indexLesson：15:00 起每张隔 3 分钟、点位按序轮换，都是设定值）。
// 讲到的张数、点位、时间、导出文件、本机推理次数都在录制时对照页面、下载的 ZIP 和 /api/live 核对。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { record, sleep } from './jiangan.mjs';

const Q09 = '下午3点后穿红外套、背黑色双肩包的人'; // 页面预设「红外套＋黑背包」的原句
const Q09B = '下午3点20分以后穿红外套的人';
// 内置分镜里穿红外套、背黑色双肩包的五张人像（第 5–9 张），其余四张（15:00–15:09）是黄色行李箱街景
const PERSON_TIMES = ['15:12:00', '15:15:00', '15:18:00', '15:21:00', '15:24:00'];
const SUITCASE_TIMES = ['15:00:00', '15:03:00', '15:06:00', '15:09:00'];
const DL = path.join(os.tmpdir(), 'jiangan-video-09-download'); // 导出的 ZIP 只放临时目录，不进仓库

await record('09', {
  lines: {
    m1: '下面是完整演示。内置分镜是 9 张 {AI|A I} 合成街景，分在 4 个点位，点位和时间是设定值。',
    w1: '页面一打开，本机模型就逐张给分镜建索引，右上角的按钮显示进度。',
    w2: '索引只建一次；之后的查询都用这份索引，不再调用模型。',
    w4: '还剩最后几张，稍等它建完。',
    m2: '本机的 {RT-DETR|R T DETR} 和 {CLIP|clip} 给每张图推理一次，建好了索引。',
    r1a: '评分点一，输入中文描述：下午3点后，穿红外套、背黑色双肩包的人。',
    r1c: '返回 5 张，每张标着点位和时间点，从 {15:12|十五点十二分} 到 {15:24|十五点二十四分}；4 张行李箱图没有混进来。',
    r1g: '句子拆成时间、颜色和衣物条件，再和检测框、局部颜色、{CLIP|clip} 分数比对；词汇有限，不是通用问答。',
    r2b: '评分点二，筛选。摄像头选 {01|零一} 号街口，只剩 {15:12|十五点十二分} 和 {15:24|十五点二十四分} 两张。',
    r2c: '换回全部点位，时段设成 {15:14|十五点十四分} 到 {15:20|十五点二十分}，剩下 {15:15|十五点十五分} 和 {15:18|十五点十八分} 两张。',
    r3a: '评分点三，一键导出。恢复条件后点「导出 5 张」，浏览器下载一个 {ZIP|zip} 包。',
    r3b: '录制脚本解开核对：5 张 {JPEG|J peg}，文件名含序号、摄像头和时间。',
    r3e: '搜索、筛选、导出都在浏览器里完成，整段只在建索引时调用了 9 次本机模型。',
    h1: '亮点：一句话拆成时间、颜色和物品；索引只建一次，筛选、导出即时完成；推理全在本机。'
  },
  highlightTitle: '第 09 题的亮点：一句话拆成条件，即查即导',
  highlight: [
    ['一句话拆成可核对的条件', '「下午3点后」变成时间下限；「红外套」「黑色双肩包」把颜色绑定到对应的衣物和物品', '解析'],
    ['本机建索引，每张只推理一次', 'RT-DETR 检测框 + 局部颜色块 + CLIP 图文分数，存成检索特征，不存人脸', '本机'],
    ['描述与筛选叠加，即时出结果', '时间段、摄像头在已建好的索引上过滤排序，搜索和筛选不再调用模型', '即时'],
    ['一键导出 ZIP', '全部或勾选的候选图打包下载，文件名含序号、摄像头编号和时间', '导出']
  ],
  async demo({ st, app, srv, must, check, N, Q }) {
    const page = app.page();
    const kb = page.keyboard;
    const tap = () => st.page.evaluate(() => window.V.tap());
    const searchbar = app.locator('.searchbar');
    const libRow = searchbar.locator(':scope > .tools').first();
    const libSel = app.locator('select[aria-label="图库来源"]');
    const libInfo = searchbar.locator('.mutetext');
    const fileBtn = searchbar.locator('button', { hasText: /导入图库|建索引|建立/ });
    const input = app.locator('input[aria-label="图片描述"]');
    const queryForm = app.locator('form.query');
    const searchBtn = app.getByRole('button', { name: '搜索', exact: true });
    const resetBtn = app.getByRole('button', { name: '重置', exact: true });
    const presetBtn = app.getByRole('button', { name: '红外套＋黑背包', exact: true });
    const camSel = app.locator('select[aria-label="摄像头"]');
    const tStart = app.locator('input[aria-label="起始"]'), tEnd = app.locator('input[aria-label="截止"]');
    const count = app.locator('.matches .caption h3 small');
    const exportBtn = app.locator('.matches .caption button', { hasText: '导出' });
    const gallery = app.locator('.gallery');
    const cards = app.locator('.gallery .result');

    // 读页面上的真实结果：每张卡片的点位与时间（页面显示顺序）
    const readCards = () => app.evaluate(() => [...document.querySelectorAll('.gallery .result > button')].map((b) => {
      const m = b.querySelector('span').textContent.trim().match(/^(\d\d) · (\S+)$/);
      return { cam: m ? Number(m[1]) : 0, place: m ? m[2] : '', time: b.querySelector('time').textContent.trim() };
    }));
    const countText = async () => (await count.innerText()).trim();
    const sameSet = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
    const pick = async (loc, value) => { await st.pointAt(loc); await tap(); await loc.selectOption(String(value)); await sleep(600); };
    // 时间框：点一下落在分钟段，← 回到小时段，再用键盘输入四位数字
    const setTime = async (loc, hhmm) => {
      await st.click(loc, { after: 150 });
      await kb.press('ArrowLeft');
      await kb.type(hhmm, { delay: 170 });
      await sleep(350);
      const want = hhmm.slice(0, 2) + ':' + hhmm.slice(2);
      if ((await loc.inputValue()) !== want) await loc.fill(want);
      check((await loc.inputValue()) === want, `时段输入框显示 ${want}`);
    };
    const download = async (tag) => {
      fs.mkdirSync(DL, { recursive: true });
      const wait = page.waitForEvent('download', { timeout: 30000 });
      await st.click(exportBtn);
      const d = await wait;
      const file = path.join(DL, tag + '-' + d.suggestedFilename());
      await d.saveAs(file);
      const zip = unzipSync(fs.readFileSync(file));
      console.log(`  下载 ${d.suggestedFilename()}（${fs.statSync(file).size} 字节）→ ${file}：${Object.keys(zip).join('、')}`);
      return { name: d.suggestedFilename(), zip };
    };
    const zipMatches = (zip, list) => {
      const names = Object.keys(zip);
      return names.length === list.length
        && list.every((r, i) => names[i] === `${i + 1}-CAM${r.cam}-${r.time.replaceAll(':', '')}.jpg`)
        && Object.values(zip).every((u) => u.length > 1000 && u[0] === 0xff && u[1] === 0xd8);
    };

    // ── 开场：内置分镜，本机建索引 ──
    await st.chapter('5 · 完整演示 · 内置分镜，本机建索引');
    await libRow.waitFor({ timeout: 60000 });
    const state = () => app.evaluate(() => {
      const s = document.querySelector('.searchbar');
      const busy = !!s && /建索引|建立/.test(s.innerText);
      const n = document.querySelectorAll('.gallery .result').length;
      return { ready: !!s && !busy && n > 0 };
    });
    await st.ring(libRow);
    const t0 = Date.now();
    await st.say(N.m1);
    if (!(await state()).ready) {
      await st.ring(fileBtn);
      for (const w of [N.w1, N.w2, N.w4]) { if ((await state()).ready) break; await st.say(w); }
      await app.waitForFunction(() => {
        const s = document.querySelector('.searchbar');
        return s && !/建索引|建立/.test(s.innerText);
      }, null, { timeout: 300000, polling: 500 });
      await sleep(600);
    }
    console.log(`  建索引：第 5 段开始后又等了 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`);
    must((await state()).ready, '内置分镜索引建好，候选图片已列出');
    check((await libSel.inputValue()) === 'class', '图库来源是「AI 分镜 · 设定时标」');
    must((await libInfo.innerText()).trim() === '9 张 · 已导入 4 / 4 个点位', '内置分镜 9 张、4 个点位（页面：9 张 · 已导入 4 / 4 个点位）');
    const live0 = await srv.live();
    console.log('  本机推理：', JSON.stringify({ done: live0.done, failed: live0.failed, recent: live0.recent.map((r) => r.m + ':' + r.ms) }));
    check(live0.done === 9 && live0.failed === 0, '本次服务本机推理 9 次、失败 0 次（/api/live）');
    await st.ring(app.locator('.pagebar .status'));
    await st.say(N.m2);
    await st.unring();

    // ── 评分点一：输入中文描述，返回图片和时间点 ──
    await st.chapter('5 · 评分点一 · 一句话返回图片和时间点');
    await st.score(Q.reqs[0]);
    const s1 = st.say(N.r1a);
    await st.click(resetBtn);
    check((await countText()) === '9 张', '重置后 9 张图全部列出');
    await st.zoom({ x: 32, y: 225, w: 1150, h: 330 }, { ms: 800 });
    await st.type(input, Q09, { delay: 110 });
    await st.unzoom(600);
    await st.click(searchBtn);
    await sleep(400);
    const hit = await readCards();
    console.log('  搜索结果：', hit.map((r) => `${r.cam}${r.place} ${r.time}`).join('；'));
    must((await countText()) === '5 张' && hit.length === 5, `「${Q09}」返回 5 张`);
    must(sameSet(hit.map((r) => r.time), PERSON_TIMES), '5 张的时间点 15:12 到 15:24（分镜里穿红外套、背黑包的 5 张人像）');
    must(!hit.some((r) => SUITCASE_TIMES.includes(r.time)), '15:00–15:09 的 4 张行李箱图没有混进结果');
    await s1;
    await st.ring(count);
    const s2 = st.say(N.r1c);
    await sleep(2500);
    await st.ring(cards.first().locator(':scope > button'));
    await s2;
    await st.ring(queryForm);
    await st.say(N.r1g);
    await st.unring();

    // ── 评分点二：按时间段、摄像头筛选 ──
    await st.chapter('5 · 评分点二 · 按时间段、摄像头筛选');
    await st.score(Q.reqs[1]);
    await st.zoom({ x: 32, y: 225, w: 1300, h: 820 }, { ms: 800 });
    const s3 = st.say(N.r2b);
    await sleep(1500);
    await pick(camSel, 1);
    const cam1 = await readCards();
    must((await countText()) === '2 张' && cam1.every((r) => r.cam === 1) && sameSet(cam1.map((r) => r.time), ['15:12:00', '15:24:00']), '摄像头 01 街口：只剩 15:12 和 15:24 两张');
    await st.ring(count);
    await s3;
    await st.unring();
    const s4 = st.say(N.r2c);
    await pick(camSel, 0);
    await setTime(tStart, '1514');
    await setTime(tEnd, '1520');
    await sleep(300);
    const mid = await readCards();
    must((await countText()) === '2 张' && sameSet(mid.map((r) => r.time), ['15:15:00', '15:18:00']), '全部点位、时段 15:14–15:20：剩下 15:15 和 15:18 两张');
    await st.ring(count);
    await s4;
    await st.unring();
    await st.unzoom(700);

    // ── 评分点三：一键导出图片 ──
    await st.chapter('5 · 评分点三 · 一键导出图片');
    await st.score(Q.reqs[2]);
    const s5 = st.say(N.r3a);
    await st.click(resetBtn);
    await st.click(presetBtn);
    await sleep(400);
    const five = await readCards();
    must(five.length === 5 && (await exportBtn.innerText()).trim() === '导出 5 张', '恢复条件后候选 5 张，按钮「导出 5 张」');
    await st.ring(exportBtn);
    await sleep(800);
    await st.unring();
    const d1 = await download('全部');
    must(d1.name === '江岸智巡-候选图片.zip', '浏览器下载 江岸智巡-候选图片.zip');
    must(zipMatches(d1.zip, five), 'ZIP 里 5 张 JPEG，序号、摄像头编号、时间和页面候选一一对应');
    await s5;
    await st.ring(gallery);
    await st.say(N.r3b);
    const live1 = await srv.live();
    must(live1.done === 9 && live1.failed === 0, '整段演示本机推理 9 次：搜索、筛选、导出没有调用模型（/api/live）');
    await st.ring(app.locator('.pagebar .status'));
    await st.say(N.r3e);
    await st.unring();
  }
});
