// 第 03 题 · 疑似倒地识别：第 5 段（完整产品演示）和亮点；其余段落、服务端、核对、出片见 jiangan.mjs。
//   node scripts/video/q03.mjs              豆包语音合成 3.0 配音，输出 提交视频/江岸智巡-03-演示视频.mp4
// 演示路线（按题单顺序）：滨江分镜逐张看计时（4 → 8 → 12 秒）→ 正常对照四张单图（坐下、蹲下、系鞋带、蹲拍）→
//   回到滨江提交人工复核 → 复核看板。
// 讲到的每个数字、状态都在录制时对照页面上的真实结果、/api/events 的入库记录、前端规则源码核对。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { record, sleep, ROOT } from './jiangan.mjs';

const T = (s) => '{' + s + '|' + s.replace(/^(\d\d):(\d\d):(\d\d)$/, (_, h, m, x) => `${+h} 点 ${+m} 分 ${+x} 秒`) + '}';

export const spec = {
  lines: {
    m1: '下面实际演示。这组滨江分镜是 AI 合成的四张图，同一机位，每 4 秒一张，打开页面时已在本机推理完。',
    r1a: '评分点一，持续超过设定时间才提示。第二张持续 4 秒、第三张 8 秒，都没超过 10 秒，只标「水平姿态待核时」。',
    r1c: '第四张持续 12 秒，超过默认的 10 秒，变成「疑似持续倒地」；阈值在右边规则里可以改。',
    r2a: '评分点二，分清正常动作。点「正常对照」，本机现场分析四张 AI 合成单图。',
    r2w: '每张都要过目标检测、人体姿态和图文对照三步，全在这台电脑上算。',
    r2b: '坐下、系鞋带、蹲姿拍照都分对了；正面下蹲这张证据不足，标成「动作待核」交人工。四张都没有倒地提示。',
    r3a: '评分点三，提示带截图、时间和摄像头位置。回到滨江分镜，点「提交人工复核」。',
    r3b: `复核单里有带框截图、时刻 ${T('15:00:12')}、点位滨江步道，附前面 3 张图；时间是分镜设定的示例时标。`,
    r3d: '确认提交后写进本机数据库，编号 {D0001|D 零零零一}；看板上由值班人员确认或标误报，系统不自动处置。',
    h1: '亮点：严格超过设定时间才提示，断档就重新计时；检测、姿态、图文三路证据交叉；提示连同截图、时间、点位一起存档，不识别人脸。'
  },
  highlightTitle: '疑似倒地识别的亮点',
  highlight: [
    ['严格超过才提示', '持续时长大于设定阈值（默认 10 秒）才提示；相邻间隔超过 5 秒、站起或失去证据就重新计时', '计时'],
    ['三路证据交叉', 'RT-DETR 找人和座椅，苹果 Vision 算躯干与关节角度，CLIP 做图文对照；证据不足标「动作待核」', '本机模型'],
    ['提示即证据包', '带框截图、采集时刻、点位和前面附图一起存进本机 SQLite，看板实时同步', '复核'],
    ['只看姿态不看人', '不识别人脸、不保存个人标识；连续计时只按位置做短时一对一关联', '隐私']
  ],
  async demo({ st, app, srv, must, check, N }) {
    check = check || must;
    const sel = app.locator('select[aria-label="分析素材"]');
    const title = app.locator('.rules-scroll h2');
    const stat = (k) => app.locator('.rules-scroll .field.output', { hasText: k });
    const seq = app.locator('.sequence button');
    const tap = () => st.page.evaluate(() => window.V.tap());
    const pick = async (loc, v) => { await st.pointAt(loc); await tap(); await loc.selectOption(String(v)); await sleep(450); };
    const read = () => app.evaluate(() => {
      const t = (s) => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' ').trim();
      return {
        title: t('.rules-scroll h2'),
        stats: Object.fromEntries([...document.querySelectorAll('.rules-scroll .field.output')].map((e) => [e.firstChild.textContent.trim(), e.querySelector('strong').textContent.trim()])),
        view: t('.viewtools'),
        seq: [...document.querySelectorAll('.sequence button')].map((b) => ({ time: b.innerText.trim(), sel: b.classList.contains('selected'), flag: b.classList.contains('flagged') }))
      };
    });
    // 等本机推理结束：页面「分析素材」切到目标、加载层消失
    const ready = (key) => app.waitForFunction((k) => document.querySelector('select[aria-label="分析素材"]')?.value === k && !document.querySelector('.stage .loading') && document.querySelectorAll('.sequence button').length === 4, key, { timeout: 240000 });
    const at = async (i) => { await st.click(seq.nth(i), { pause: 150 }); await sleep(200); return read(); };

    const fallSrc = fs.readFileSync(path.join(ROOT, 'web', 'fall.mjs'), 'utf8');
    check(/now - time <= 5/.test(fallSrc) && /const flag = duration > seconds/.test(fallSrc), '计时规则（web/fall.mjs）：相邻间隔 ≤ 5 秒才累计，持续时长严格大于阈值才提示（亮点页）');

    // ── 开场：滨江分镜在前几段时已在后台推理完 ──
    await ready('3');
    let r = await read();
    must(r.seq.map((s) => s.time).join(',') === '15:00:00,15:00:04,15:00:08,15:00:12' && /AI 分镜 · 设定时标/.test(r.view) && /滨江步道（合成点位）/.test(r.view), '滨江分镜：4 张 AI 合成图，同一点位，设定时标间隔 4 秒，本机推理完成');
    await st.chapter('5 · 完整演示 · 持续超过设定时间才提示');
    await st.ring(app.locator('.sequence'));
    await st.say(N.m1);
    await st.unring();

    // ── 评分点一 ──
    st.score('倒地持续超过设定时间（默认 10 秒）后提示');
    r = await at(1);
    must(r.title === '水平姿态待核时' && r.stats['持续时长'] === '4 秒' && r.stats['触发阈值'] === '超过 10 秒', '第 2 张：持续 4 秒，水平姿态待核时，阈值超过 10 秒');
    await st.ring(stat('持续时长'));
    const s1a = st.say(N.r1a);
    await sleep(2400);
    r = await at(2);
    must(r.title === '水平姿态待核时' && r.stats['持续时长'] === '8 秒', '第 3 张：持续 8 秒，水平姿态待核时');
    await st.ring(stat('持续时长'));
    await s1a;
    r = await at(3);
    must(r.title === '疑似持续倒地' && r.stats['持续时长'] === '12 秒' && r.seq.map((s) => s.flag).join() === 'false,false,false,true', '第 4 张：持续 12 秒 > 10 秒，疑似持续倒地（只有这一张标记提示）');
    await st.ring(title);
    const s1c = st.say(N.r1c);
    await sleep(3600);
    const secIn = app.locator('input[aria-label="持续时长 (秒)"]');
    check(await secIn.inputValue() === '10', '规则设置：持续时长默认 10 秒');
    await st.ring(secIn);
    await s1c;
    await st.unring();

    // ── 评分点二 ──
    await st.chapter('5 · 完整演示 · 分清坐下、蹲下、系鞋带、拍照');
    st.score('分清坐下、蹲下、系鞋带、拍照下蹲等正常动作');
    await st.click(app.getByRole('button', { name: '正常对照' }));
    const tCtl = Date.now();
    let ctlDone = false;
    const ctl = ready('control-3');
    ctl.then(() => { ctlDone = true; }, () => { ctlDone = true; });
    await st.say(N.r2a);
    if (!ctlDone) await st.say(N.r2w);
    await ctl;
    console.log(`  正常对照 4 张本机推理用时 ${((Date.now() - tCtl) / 1000).toFixed(1)} 秒`);
    r = await read();
    must(/AI 独立对照/.test(r.view) && r.seq.every((s) => !s.flag), '正常对照：4 张 AI 合成独立单图，本机推理完成，没有任何一张标记提示');
    const got = {};
    r = await at(0); got[0] = r;
    await st.ring(stat('重点姿态'));
    const s2b = st.say(N.r2b);
    r = await at(2); got[2] = r;
    r = await at(3); got[3] = r;
    r = await at(1); got[1] = r;
    await st.ring(title);
    must(got[0].stats['重点姿态'] === '坐下' && got[2].stats['重点姿态'] === '系鞋带' && got[3].stats['重点姿态'] === '蹲姿拍照' && [0, 2, 3].every((i) => got[i].title === '未见明显水平姿态'), '样本 1 坐下、样本 3 系鞋带、样本 4 蹲姿拍照，均未见明显水平姿态');
    must(got[1].stats['重点姿态'] === '动作待核' && got[1].title === '动作待人工核对', '样本 2（正面下蹲）：动作待核，未判为倒地');
    await s2b;
    await st.unring();

    // ── 评分点三 ──
    await st.chapter('5 · 完整演示 · 提示带截图、时间、点位');
    st.score('提示带截图、时间、摄像头位置');
    await pick(sel, '3');
    await ready('3');
    r = await read();
    must(r.title === '疑似持续倒地' && r.seq[3].sel, '回到滨江分镜：选中第 4 张 15:00:12，疑似持续倒地');
    const s3a = st.say(N.r3a);
    await sleep(2400);
    await st.click(app.getByRole('button', { name: '提交人工复核' }));
    const dlg = app.locator('dialog[open]');
    await dlg.locator('form').waitFor({ timeout: 20000 });
    await sleep(500);
    const dText = (await dlg.innerText()).replace(/\s+/g, ' ');
    const placeIn = dlg.locator('input[name="place"]');
    must(/人工复核 15:00:12/.test(dText) && await placeIn.inputValue() === '滨江步道（合成点位）' && /主图 1 张，附图 3 张/.test(dText), '复核单：带框截图、时刻 15:00:12、点位 滨江步道（合成点位）、附图 3 张');
    await s3a;
    const s3b = st.say(N.r3b);
    await st.ring(dlg.locator('.picture').first());
    await sleep(2200);
    await st.ring(dlg.locator('.line').first());
    await sleep(1800);
    await st.ring(placeIn);
    await sleep(1800);
    await st.ring(dlg.locator('p', { hasText: '附图' }));
    await s3b;
    await st.unring();
    await pick(dlg.locator('select[name="slot"]'), 5);
    await st.click(dlg.locator('label.agree input[type="checkbox"]'));
    await st.click(app.getByRole('button', { name: '提交并查看记录' }));
    const toast = app.locator('.toast', { hasText: '已转入提示列表' });
    await toast.waitFor({ timeout: 20000 });
    const toastText = await toast.innerText();
    const ev = await srv.events(1);
    const row = ev.rows.find((x) => x.id === 'D0001');
    must(/D0001/.test(toastText) && row && row.m === 3 && row.s === 0, '提交成功：页面提示 D0001，库里有 D0001（#03，待复核）（/api/events）');
    must(row.place === '滨江步道（合成点位）' && row.capture === '15:00:12' && row.evidence.length === 3, 'D0001：点位 滨江步道（合成点位）、设定时刻 15:00:12、附图 3 张（/api/events）');
    check(row.slot === 5 && row.evidence.map((e) => e.time).join(',') === '15:00:00,15:00:04,15:00:08', 'D0001：地图点位 05，附图时刻 15:00:00 / 04 / 08（/api/events）');
    const insp = app.locator('.pane.inspector');
    await insp.waitFor({ timeout: 20000 });
    await sleep(600);
    check((await insp.locator('.ref').innerText()).trim() === 'D0001', '复核看板选中 D0001');
    const ib = await st.sceneBox(insp);
    await st.zoom({ x: ib.x - 10, y: ib.y - 10, w: ib.w + 20, h: ib.h + 20 }, { ms: 900 });
    await st.ring(insp.locator('.ref'));
    const s3d = st.say(N.r3d);
    await sleep(2600);
    await st.ring(insp.locator('.acts'));
    await s3d;
    await st.unring();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await record('03', spec);
