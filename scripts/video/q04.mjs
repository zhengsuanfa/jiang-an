// 第 04 题演示视频：疑似肢体冲突复核。公共段落见 jiangan.mjs，这里只写第 5 段（完整演示）和亮点。
//   node scripts/video/q04.mjs
// 内置分镜与对照图是 AI 合成的；同一张图的本机模型结果是确定的，讲到的数字录制时对照页面和 /api/events 核对。
import fs from 'node:fs';
import path from 'node:path';
import { record, sleep, ROOT } from './jiangan.mjs';

const lines = {
  m1: '下面实际操作。工作台内置 12 张 AI 合成的连续分镜，每秒一张，打开页面就逐张交给本机模型分析。',
  w1: '每张图由 {RT-DETR|R T DETR} 找人、苹果 Vision 取人体关键点、{CLIP|clip} 对照打架、拥抱、跳舞、表演等动作描述。',
  w2: '进度走到 12 / 12 就出结果，图片不出这台电脑。',
  r1a: '评分点一，识别激烈肢体冲突：接触和动作语义两个条件要同时成立，激烈动作的语义要强过拥抱、跳舞、表演、玩闹。',
  r1c: '第 6 到第 9 张同时成立，缩略图标了橙点，提示{「疑似激烈接触 · 待甄别」|疑似激烈接触，待甄别}；第 5 张两人贴近，但语义最接近拥抱，不报。',
  r2a: '评分点二，分清打闹、拥抱、跳舞、表演。点「正常对照」，换成四张 AI 合成的对照图，同样在本机推理。',
  r2w: '对照图和分镜走同一条推理路径、同一套规则。',
  r2b: '语义最接近的分别是玩闹、拥抱、跳舞、舞台表演，四张都没有报冲突。',
  r2c: '不过这只是四张合成图，逐项报告写明还缺专门的样本集，误报率没有验证。',
  r3a: '评分点三，提示带前后各 5 张抓拍图。回到分镜，系统自动选第 6 张作中心图：前 5 张、后 5 张，证据窗口完整。',
  r3c: '点「提交人工复核」：主图 1 张，附图 10 张。',
  r3d: '已写进本机数据库，记录号 {D0001|D 零零零一}，状态待复核；时序证据按前后顺序排好，每张带设定时间。',
  r3f: '本题在逐项报告里仍是「证据不足」，准确率没有验证；系统只做提示，由人来判断。',
  h1: '亮点：接触加动作语义双重条件才提示；正常对照一键切换；前后各 5 张自动成组，不够不补；附图随记录存进本机数据库。'
};

const highlight = [
  ['双重条件才提示', '手腕贴近躯干或两人挨近，且「激烈肢体动作」语义强过拥抱、跳舞、表演、玩闹', '规则'],
  ['正常对照一键切换', '打闹、拥抱、跳舞、舞台表演四张 AI 合成图，与分镜同一推理路径、同一规则', '对照'],
  ['前后各 5 张证据窗口', '自动选中心图，窗口外变暗；不足时只保留现有图片，不复制、不补造', '证据'],
  ['附图随记录入库', '主图 + 10 张附图写进本机 SQLite，看板按前后顺序查看，交人工复核', 'SQLite']
];

await record('04', {
  lines, highlight,
  async demo({ st, app, srv, must, check, N }) {
    const seq = app.locator('.sequence button');
    const rules = app.locator('.pane.rules');
    const title = rules.locator('h2');
    const row = (k) => rules.locator('.field.output', { hasText: k });
    const val = async (k) => (await row(k).locator('strong').innerText()).trim();
    const loading = app.locator('.stage .loading');
    const label = app.locator('.frame-label');
    const NO = '未满足接触与动作双重条件', YES = '疑似激烈接触 · 待甄别';
    const state = () => app.evaluate(() => ({ n: document.querySelectorAll('.sequence button').length, loading: !!document.querySelector('.stage .loading'), toast: document.querySelector('.toast')?.textContent || '' }));
    const ready = async (n) => { const s = await state(); return s.n === n && !s.loading; };
    async function waitFrames(n, max = 420000) {
      const t0 = Date.now();
      for (;;) {
        const s = await state();
        if (s.n === n && !s.loading) return;
        if (!s.loading && Date.now() - t0 > 5000) throw new Error(`本机推理没有完成（${n} 张）：${s.toast || '无提示'}`);
        if (Date.now() - t0 > max) throw new Error('等待本机推理超时');
        await sleep(400);
      }
    }
    const pick = async (i) => { await st.click(seq.nth(i)); await app.waitForFunction((k) => document.querySelectorAll('.sequence button')[k]?.getAttribute('aria-current') === 'step', i); };
    async function ringAll(locs) {
      const bs = [];
      for (const l of locs) bs.push(st.toScreen(await st.sceneBox(l)));
      const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
      const r = [x, y, Math.max(...bs.map((b) => b.x + b.w)) - x, Math.max(...bs.map((b) => b.y + b.h)) - y].map(Math.round);
      await st.page.evaluate((a) => window.V.ring(...a), r);
    }
    const report = fs.readFileSync(path.join(ROOT, 'docs', '验收', '逐项报告.md'), 'utf8');
    const logic = fs.readFileSync(path.join(ROOT, 'web', 'logic.mjs'), 'utf8');
    check(logic.includes('f.reachPairs > 0 || closePair(f.boxes)') && logic.includes("margin(f, 'fight', ['hug', 'dance', 'perform', 'play', 'walk', 'sports'])"), '规则源码：接触（手腕贴近 / 两人挨近）且激烈动作语义强过拥抱、跳舞、表演、玩闹');

    // ── 开场：12 张合成分镜，本机逐张推理 ──
    await st.chapter('5 · 完整演示 · AI 合成分镜，本机逐张推理');
    const s0 = st.say(N.m1);
    if (await ready(12)) await st.ring(app.locator('.sequence')); else await st.ring(loading).catch(() => {});
    await s0;
    for (const k of ['w1', 'w2']) if (!(await ready(12))) await st.say(N[k]);
    await waitFrames(12);
    await st.unring();
    const info = await app.evaluate(() => [...document.querySelectorAll('.sequence button')].map((b) => ({ t: b.querySelector('time')?.textContent, flag: b.classList.contains('flagged'), cur: b.getAttribute('aria-current') === 'step', out: b.classList.contains('outside') })));
    must(info.length === 12, '合成分镜 12 张，全部完成本机推理');
    check(info.every((x, i) => x.t === `15:00:${String(i).padStart(2, '0')}`), '分镜设定时间每秒一张（15:00:00–15:00:11）');
    check(/AI 分镜/.test(await app.locator('.viewtools').innerText()), '页面标明「AI 分镜 · 设定时标」');

    // ── 评分点一 ──
    await st.chapter('5 · 完整演示 · 评分点一：识别激烈肢体冲突');
    st.score('识别两人或多人激烈肢体冲突');
    const s1 = st.say(N.r1a);
    await st.ring(rules.locator('p.hint'));
    await s1;
    const flagged = info.map((x, i) => (x.flag ? i + 1 : 0)).filter(Boolean);
    must(flagged.join(',') === '6,7,8,9', `同时满足双重条件的是第 6–9 张（页面橙点：${flagged.join('、')}）`);
    must(info[5].cur && (await title.innerText()).trim() === YES, '自动选中第 6 张，提示「疑似激烈接触 · 待甄别」');
    const s1c = st.say(N.r1c);
    await ringAll([seq.nth(5), seq.nth(8)]);
    await sleep(2200);
    await st.ring(title);
    await sleep(2200);
    await pick(4);
    const t5 = (await title.innerText()).trim(), n5 = await val('语义对照');
    must(t5 === NO && n5 === '拥抱', `第 5 张：${t5}，语义最接近「${n5}」`);
    await st.ring(row('语义对照'));
    await s1c;
    await st.unring();

    // ── 评分点二 ──
    await st.chapter('5 · 完整演示 · 评分点二：分清打闹、拥抱、跳舞、表演');
    st.score('能分清打闹、拥抱、跳舞、表演');
    const s2 = st.say(N.r2a);
    await sleep(2600);
    await st.click(app.getByRole('button', { name: '正常对照', exact: true }));
    await sleep(300);
    if (!(await ready(4))) await st.ring(loading).catch(() => {});
    await s2;
    if (!(await ready(4))) await st.say(N.r2w);
    await waitFrames(4);
    await st.unring();
    check(/AI 独立对照/.test(await app.locator('.viewtools').innerText()), '页面标明「AI 独立对照」');
    const expect = ['玩闹', '拥抱', '跳舞', '舞台表演'];
    const s2b = st.say(N.r2b);
    for (let i = 0; i < 4; i++) {
      if (i) await pick(i);
      const t = (await title.innerText()).trim(), near = await val('语义对照'), c = await val('冲突候选');
      must(t === NO && near === expect[i] && c === '0 帧', `对照样本 ${i + 1}：语义最接近「${near}」，冲突候选 ${c}，未报冲突`);
      await st.ring(row('语义对照'));
      await sleep(700);
    }
    await s2b;
    await st.unring();
    check(report.includes('**04 冲突｜证据不足。**') && report.includes('不是专门的拥抱、表演、打闹集'), '逐项报告第 04 题：证据不足，缺专门的拥抱、表演、打闹集');
    await st.say(N.r2c);

    // ── 评分点三 ──
    await st.chapter('5 · 完整演示 · 评分点三：前后各 5 张抓拍图');
    st.score('提示带前后各 5 张抓拍图');
    await st.click(app.getByRole('button', { name: '回到分镜', exact: true }));
    await waitFrames(12);
    await sleep(400);
    const lab = (await label.innerText()).replace(/\s+/g, ' ');
    must(/中心图 #6/.test(lab) && /前 5 \/ 后 5 张/.test(lab) && /证据窗口完整/.test(lab), `中心图 #6，前 5 / 后 5 张，证据窗口完整（${lab}）`);
    const s3 = st.say(N.r3a);
    await st.zoom({ x: 30, y: 860, w: 1360, h: 165 });
    await st.ring(label);
    await sleep(2500);
    await ringAll([seq.nth(0), seq.nth(10)]);
    await s3;
    await st.unring();
    await st.unzoom();

    const s3c = st.say(N.r3c);
    await st.click(app.getByRole('button', { name: '提交人工复核' }));
    const dlg = app.locator('dialog[open]');
    await dlg.waitFor({ timeout: 15000 });
    const dtext = await dlg.innerText();
    must(dtext.includes('主图 1 张，附图 10 张'), '提交框：主图 1 张，附图 10 张');
    await st.ring(dlg.locator('form > p').filter({ hasText: '附图' }));
    await sleep(900);
    await st.click(dlg.locator('label.agree'));
    await s3c;
    await st.unring();
    await st.click(dlg.getByRole('button', { name: '提交并查看记录' }));
    const insp = app.locator('.inspector');
    await insp.waitFor({ timeout: 30000 });
    await sleep(800);
    const rid = (await insp.locator('.caption .ref').first().innerText()).trim();
    const ev = await srv.events(1);
    const rec = ev.rows.find((r) => r.id === rid);
    must(rid === 'D0001' && rec && rec.m === 4 && rec.s === 0, `数据库记录 ${rid}：第 04 题、状态待复核（/api/events）`);
    const offs = (rec.evidence || []).map((e) => e.offset).join(',');
    must(rec.evidence.length === 10 && offs === '-5,-4,-3,-2,-1,1,2,3,4,5', `附图 10 张：前 5 张、后 5 张（offset ${offs}）`);
    check(rec.capture === '15:00:05' && rec.evidence.map((e) => e.time).join(',') === '15:00:00,15:00:01,15:00:02,15:00:03,15:00:04,15:00:06,15:00:07,15:00:08,15:00:09,15:00:10', '中心图设定时间 15:00:05，附图各带设定时间');
    const s3d = st.say(N.r3d);
    await st.ring(insp.locator('.caption .ref').first());
    await sleep(1800);
    await st.click(insp.getByRole('button', { name: /查看时序证据/ }));
    const proof = app.locator('dialog[open] .proof');
    await proof.waitFor({ timeout: 15000 });
    await sleep(800);
    const labels = (await proof.locator('small').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
    check(labels.length === 10 && labels[0].startsWith('前5 张') && labels[9].startsWith('后5 张'), `时序证据弹窗 10 张：${labels[0]} … ${labels[9]}`);
    await st.ring(proof);
    await s3d;
    await st.say(N.r3f);
    await st.unring();
    await st.click(app.locator('dialog[open]').getByRole('button', { name: '关闭' })).catch(() => {});
    const live = await srv.live();
    check(live.failed === 0, `本次服务推理 ${live.done} 次、失败 ${live.failed} 次（/api/live）`);
  }
});
