// 江岸智巡 · 十道题演示视频的公共部分：服务端（子进程、临时内存库）、第 1–4 段和第 6–7 段、核对、出片。
// 每道题的脚本 qNN.mjs 只写第 5 段（完整产品演示）和亮点，调用 record(no, spec)。
//   node scripts/video/qNN.mjs              豆包语音合成 3.0 配音，输出 提交视频/江岸智巡-NN-演示视频.mp4
//   node scripts/video/qNN.mjs --preview    系统语音预览，输出 提交视频/预览/
// 真实服务端（npm start 同一个 server.mjs）+ 真实本机模型 + 真实 Chrome 点击；讲到的数字、状态、提交号都在录制时核对，不一致就中止，不出片。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { openStudio, probe, thumbs, sleep, ROOT } from './studio.mjs';
import { createTTS, readEnv } from './tts.mjs';
import { titleSlide } from './slides.mjs';
import { folderPage, codePage, gitPage, gitInfo, listSlide } from './pages.mjs';
import { checklist } from '../../web/checklist.mjs';

export { sleep, ROOT };
export const PREVIEW = process.argv.includes('--preview');
export const REPO = 'https://github.com/zhengsuanfa/jiang-an';

// 题目：标题与页面上的一致；要求逐字取自 web/checklist.mjs（题单原文）。没有原始题面的等级、满分、评分标准与红线，不编。
export const QUESTIONS = {
  '01': { title: '大客流风险识别与预警', path: '/#01', bg: '景区和街区人多时，按划定区域统计人数、看密度热力、分四级预警，并给出未来十分钟趋势。' },
  '02': { title: '车流与穿行识别', path: '/#02', bg: '步行街区里分清机动车、非机动车和行人，统计车流，车辆驶入禁行区或高速穿过人群时提示。' },
  '03': { title: '疑似倒地识别', path: '/#03', bg: '有人倒地并持续超过设定时间才提示，同时分清坐下、蹲下、系鞋带、拍照下蹲这些正常动作。' },
  '04': { title: '疑似肢体冲突复核', path: '/#04', bg: '两人或多人发生激烈肢体冲突时提示，和打闹、拥抱、跳舞、表演分开，并附前后各五张抓拍。' },
  '05': { title: '异常聚集识别', path: '/#05', bg: '某个区域人数短时间快速上升，或人群长时间滞留围聚时提示；排队区、表演区和活动时段可以设白名单。' },
  '06': { title: '刀具类物品复核', path: '/#06', bg: '识别画面里手持或露出的长刀类物品，控制雨伞、自拍杆、长面包、扇子等长条物的误报，交人工复核。' },
  '07': { title: '跨点位图片轨迹溯源', path: '/#07', bg: '给一张截图里的人或物，按衣着、背包等外观而不是人脸，在多个点位的抓拍图里找出来，按时间串成轨迹。' },
  '08': { title: '特殊装束与遮面提示', path: '/#08', bg: '识别全脸遮挡并持续停留、携带超大件不明包裹；提示默认关闭，由值班人员在特定时段手动开启。' },
  '09': { title: '一句话查图', path: '/#09', bg: '输入一句中文描述，返回符合的抓拍图片和时间点，可按时间段、摄像头筛选，结果一键导出。' },
  '10': { title: '统一预警与人工复核看板', path: '/#0', bg: '把 #01–#09 的提示汇到一个看板：地图点位、提示列表、截图，每条可确认、误报、已处置，并自动出值班日报。' }
};
const reqsOf = (no) => checklist[Number(no)].map((s) => s.replace(/^\d+\./, ''));

// 讲稿里出现的短提交号、模型名等读法
const say7 = (h) => h.split('').join(' ');

export async function record(no, spec) {
  const Q = { no, product: '江岸智巡', tagline: '本地图片研判工作台 · 推理只在本机', ...QUESTIONS[no], reqs: reqsOf(no) };
  const WORK = path.join(os.tmpdir(), `jiangan-video-${no}${PREVIEW ? '-preview' : ''}`);
  const OUT_DIR = path.join(ROOT, '提交视频', PREVIEW ? '预览' : '');
  const OUT = path.join(OUT_DIR, PREVIEW ? `江岸智巡-${no}-演示视频-预览（系统语音）.mp4` : `江岸智巡-${no}-演示视频.mp4`);
  fs.mkdirSync(WORK, { recursive: true });

  const checks = [];
  const must = (cond, what) => { checks.push([!!cond, what]); console.log((cond ? '✓ ' : '✗ ') + what); if (!cond) throw new Error('核对失败：' + what); };
  // 非关键核对：没过只记警告、继续出片（口播里对应说法要删掉或改虚），结尾列出降级项
  const downgraded = [];
  const check = (cond, what) => { if (cond) return must(true, what); downgraded.push(what); console.warn('⚠ 核对降级为警告：' + what); };

  // ── 录制前核对：本地最新提交 = GitHub 公开仓库 main（直接问远端）──
  const headFull = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const remoteFull = (execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { cwd: ROOT, encoding: 'utf8', timeout: 30000 }).split(/\s+/)[0] || '').trim();
  const SHORT = headFull.slice(0, 7);
  must(remoteFull && remoteFull === headFull, `本地最新提交 ${SHORT} = GitHub 公开仓库 main 的最新提交（git ls-remote）`);
  execFileSync('git', ['fetch', '-q', 'origin', 'main'], { cwd: ROOT, timeout: 60000 });

  // 规则测试条数（AI 声明里要讲）：真跑一遍
  const testOut = execFileSync(process.execPath, ['--test', 'tests/logic.test.mjs'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const nPass = Number((testOut.match(/^# pass (\d+)/m) || [])[1]), nFail = Number((testOut.match(/^# fail (\d+)/m) || [])[1]);
  must(nPass > 0 && nFail === 0, `规则测试 ${nPass} 项全部通过（npm test）`);

  // 真实数据库结构（正式库 .runtime/local.sqlite，只读）：讲「两张表」前核对
  const DBFILE = path.join(ROOT, '.runtime', 'local.sqlite');
  must(fs.existsSync(DBFILE), '本机正式库 .runtime/local.sqlite 存在（只读展示表结构）');
  const { DatabaseSync } = await import('node:sqlite');
  const tbl = (() => { const d = new DatabaseSync(DBFILE, { readOnly: true }); try { return d.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all().map((r) => r.name); } finally { d.close(); } })();
  must(tbl.join(',') === 'events,evidence', `数据库两张表：${tbl.join('、')}`);

  // ── 讲稿：{显示|读法} ──
  const N = {
    _p1: `江岸智巡，第 ${no} 题：${Q.title}。`,
    _p2: Q.bg,
    _f1: '本地项目目录：前端是 web 下的 {React|瑞埃克特} 页面；后端是 {server.mjs|server 点 m j s}，加上 native 里的本机推理进程。',
    _f2: '{logic.mjs|logic} 是判定规则；数据库是 {.runtime|点 runtime} 下的 {SQLite|S Q Lite}，两张表；一条 {npm start|npm start} 启动。',
    _c1: '前端 {infer|infer} 把图片编码成 {JPEG|J peg}，POST 到后端 {/api/analyze|api analyze}；',
    _c2: '后端只认本机请求、交给推理进程；提交复核才经 {/api/add|api add} 写进数据库。前端从不直连数据库。',
    _g1: `本地 git log 最新提交是 {${SHORT}|${say7(SHORT)}}，`,
    _g2: `{和远端 GitHub main 的最新提交一致。|和远端 GitHub main 的最新提交是同一个编号。}`,
    _ai1: '模型用 {RT-DETR|R T DETR}、{CLIP|clip} 和苹果 Vision，全部在本机运行，图片不出这台电脑；配音用豆包语音合成。',
    _ai2: `示例图由 AI 合成，录制脚本由 {Claude Code|Claude Code} 辅助编写，规则 ${nPass} 项测试通过。谢谢评委。`,
    ...spec.lines
  };
  for (const k of ['m1', 'h1']) if (!N[k]) throw new Error(`讲稿缺少 ${k}`);
  process.env.VIDEO_PRIORITY ||= '3'; // 录制优先级（全机共用排队）：江岸智巡第 3

  const env = readEnv();
  const tts = createTTS({ preview: PREVIEW, cacheDir: path.join(WORK, 'tts'), env });
  console.log(`配音：${tts.provider}${tts.api ? ' ' + tts.api : ''}`); // 不打印音色 ID
  await tts.prepare(Object.values(N));

  // ── 服务端：和 npm start 同一个 server.mjs，子进程、单独端口、临时内存库（TEST_DB=1），不碰正式库 ──
  // 排队等录制位时不占机器：拿到录制位之后才启动服务端（舞台和幻灯片走录屏器的虚拟地址，不需要服务端）
  const PORT = Number(process.env.VIDEO_PORT) || 4730 + Number(no);
  const base = `http://127.0.0.1:${PORT}`;

  // ── 代码页：行号按锚点现找 ──
  const lineOf = (file, needle, from = 1) => {
    const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
    for (let i = from - 1; i < lines.length; i++) if (lines[i].includes(needle)) return i + 1;
    throw new Error(`${file} 里找不到「${needle}」`);
  };
  const FE = 'web/media.mjs', BE = 'server.mjs';
  const feInfer = lineOf(FE, 'export async function infer('), feCall = lineOf(FE, "api('analyze?mode='", feInfer), feEnd = lineOf(FE, 'return { ...result, total', feCall);
  const fePost = lineOf(FE, "method: 'POST'"), feHdr = lineOf(FE, "'X-Jiang-An': '1'", fePost);
  const beGuard = lineOf(BE, "req.method !== 'POST' ||"), beHdr = lineOf(BE, "req.headers['x-jiang-an'] !== '1'", beGuard);
  const beRoute = lineOf(BE, "if (path === '/api/analyze')", beHdr), beJpeg = lineOf(BE, '仅支持 JPEG 输入', beRoute), beCall = lineOf(BE, 'await analyze(raw, mode', beJpeg);
  const beAdd = lineOf(BE, "if (path === '/api/add')", beCall), beInsert = lineOf(BE, 'insert.run(id', beAdd), bePub = lineOf(BE, 'publish(true)', beInsert);

  const slides = {
    title: titleSlide(Q),
    folder: folderPage({ root: ROOT, dbPath: DBFILE }),
    code: codePage({
      root: ROOT, title: '一次「实测本图」怎么走：前端 → 后端 → 本机模型 → 数据库',
      chain: [
        { t: '工作台页面', sub: '点「实测本图」或导入图片' },
        { t: 'media.mjs · infer()', sub: 'POST /api/analyze', pane: 0, lines: [feCall] },
        { t: 'server.mjs 路由', sub: '只认本机 · 只收 JPEG', pane: 1, lines: [beHdr, beJpeg] },
        { t: '本机推理进程', sub: 'Vision + RT-DETR / CLIP', pane: 1, lines: [beCall] },
        { t: 'SQLite', sub: '提交复核 /api/add 才写入' },
        { t: 'SSE 推回', sub: '看板实时更新' }
      ],
      panes: [
        { file: FE, from: feInfer, to: feEnd + 1, label: '前端关键函数 infer()', sub: '图片 → JPEG → POST 给后端；密集图再分块补检', marks: [feCall] },
        { file: BE, from: beGuard, to: beCall + 1, label: '后端路由 POST /api/analyze', sub: '校验来源与请求头 → 只收 JPEG → 交给本机推理进程', marks: [beHdr, beJpeg, beCall] }
      ],
      note: '前端不直连数据库：页面只发 HTTP 请求；提示要人工点「提交复核」才经 /api/add 写进 SQLite'
    }),
    git: gitPage({ root: ROOT, repoUrl: REPO }),
    highlight: listSlide({ kicker: '6 · 突出亮点', title: spec.highlightTitle || `第 ${no} 题的亮点`, items: spec.highlight, foot: '推理全部在本机 · 图片不上传 · 每条提示都要人工复核，不自动处置' }),
    ai: listSlide({
      kicker: '7 · AI 使用与引用', title: 'AI 使用声明与技术来源',
      items: [
        ['目标检测 · RT-DETR R18', '行人、车辆、刀具等目标；ONNX Runtime 1.22 在本机运行（Hugging Face onnx-community）', '模型'],
        ['图文匹配 · CLIP ViT-B/32', '中文描述查图、外观检索、动作语义对照；量化 ONNX，本机运行', '模型'],
        ['人体姿态 · 苹果 Vision', '人体关键点、倒地与肢体判断；可选 YOLOv3 补检（苹果模型库）', '系统'],
        ['配音 · 豆包语音合成 3.0', '本视频旁白：火山引擎豆包语音「团子 3.0」音色', '语音'],
        ['技术来源', 'React 19、Three.js、esbuild、Node 内置 http 与 node:sqlite；Playwright 录屏、AVFoundation 合成', '开源'],
        ['AI 辅助声明', `示例图由 AI 合成（ImageGen）；视频录制脚本在 Claude Code 辅助下完成；规则 ${nPass} 项自动化测试`, '声明']
      ],
      foot: '只用获授权的非监控静态图 · 不做人脸识别 · 仓库 ' + REPO.replace('https://', '')
    })
  };

  // 录屏时把作品页面装进舞台的 iframe：只对作品自己的文档请求去掉禁止嵌入的响应头（frame-ancestors），页面内容原样不动
  // Git 段只用本地项目目录和本地 git（远端提交号用 git ls-remote 核对），不打开 GitHub 网页
  const appDoc = (u) => u.origin === base && !u.pathname.startsWith('/__video/');
  const st = await openStudio({ base, workDir: WORK, tts, slides, unframe: [appDoc], label: `江岸智巡 · 第 ${no} 题` });
  // 模板里的头像位放江岸智巡的波浪标
  const logo = fs.readFileSync(path.join(ROOT, 'public', 'wave.svg'));
  await st.page.context().route(base + '/assets/img/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: logo }));

  let srv = null, ok = false;
  try {
    srv = await startServer(PORT);
    const ev = await srv.events();
    must(ev.native && ev.detector, '服务端已接本机推理引擎（Vision + RT-DETR / CLIP）');
    must(ev.rows.length === 0, '临时库开场为空（TEST_DB=1，不碰正式库）');
  } catch (e) { await st.close(); if (srv) srv.close(); throw e; }
  const ctx = { st, srv, base, must, check, N, Q, sleep, ROOT, SHORT, checks, PREVIEW };
  try {
    await st.start();
    // ── 1 产品介绍 ──
    await st.chapter('1 · 产品介绍');
    await st.scene('a', '/__video/title.html');
    st.load('b', spec.appPath || Q.path); // 工作台在后台先打开
    await st.sayAll([N._p1, N._p2]);

    // ── 2 本地文件夹 ──
    await st.chapter('2 · 本地文件夹：前端、后端、共享规则、数据库');
    const fold = await st.scene('a', '/__video/folder.html');
    await sleep(500);
    const focus = (g) => fold.evaluate((x) => window.focusGroup(x), g);
    await focus('fe'); const sf1 = st.say(N._f1); await sleep(3600); await focus('be'); await sf1;
    await focus('core'); const sf2 = st.say(N._f2); await sleep(2200); await focus('db'); await sleep(2600); await focus('start'); await sf2;
    await focus(null);

    // ── 3 前后端代码 ──
    await st.chapter('3 · 前后端代码：一次请求怎么走');
    const code = await st.scene('a', '/__video/code.html');
    await sleep(400);
    const step = (i) => code.evaluate((x) => window.step(x), i);
    await step(0); await sleep(300); await step(1); await st.say(N._c1);
    await step(2); const sc2 = st.say(N._c2); await sleep(1500); await step(3); await sleep(1500); await step(4); await sleep(1500); await step(5); await st.ring(code.locator('#note')); await sc2;
    await st.unring();

    // ── 4 Git 与 GitHub ──
    await st.chapter('4 · Git 与 GitHub：本地提交 = 远端仓库');
    const gitp = await st.scene('a', '/__video/git.html');
    await sleep(400);
    await st.ring(gitp.locator('#headHash'));
    await st.say(N._g1);
    const remoteShown = (await gitp.locator('#ghRemote').innerText()).trim();
    must(remoteShown.includes(SHORT) && /一致|同步/.test(await gitp.locator('#ghSync').innerText()), `Git 页显示远端 origin/main ${SHORT}，与本地一致`);
    await st.ring(gitp.locator('#ghRemote'));
    await st.say(N._g2);
    await st.unring();

    // ── 5 完整产品演示（每题自己的脚本）──
    await st.chapter('5 · 完整演示');
    const app = await st.frameOf('b');
    await app.waitForLoadState('domcontentloaded');
    await st.fit('b', true);
    await st.show('b');
    await spec.demo({ ...ctx, app });
    await st.hideCursor();
    await st.unzoom(700).catch(() => {});

    // ── 6 突出亮点 ──
    await st.chapter('6 · 突出亮点');
    await st.scene('a', '/__video/highlight.html');
    await st.say(N.h1);

    // ── 7 AI 使用与引用 ──
    await st.chapter('7 · AI 使用与引用');
    await st.scene('a', '/__video/ai.html');
    await st.sayAll([N._ai1, N._ai2]);
    await sleep(1000);
    await st.stop();
    if (st.errors.length) { downgraded.push('页面报错 ' + st.errors.length + ' 条：' + st.errors.slice(0, 3).join(' | ')); console.warn('⚠ ' + downgraded[downgraded.length - 1]); }
    else must(true, '录制全程页面无脚本报错');
    ok = true;
  } finally {
    if (!ok) { await st.page.screenshot({ path: path.join(WORK, 'fail.png') }).catch(() => {}); console.error('录制中止，现场截图：' + path.join(WORK, 'fail.png')); }
    await st.stop().catch(() => {});
    await st.close();
    srv.close();
  }

  const res = st.compose(OUT);
  console.log(probe(WORK, OUT));
  const dur = res.cues.length ? res.cues[res.cues.length - 1].t + res.cues[res.cues.length - 1].dur : 0;
  if (dur > 300) console.warn(`⚠ 时长 ${dur.toFixed(0)} 秒，超过 5 分钟`);
  const ts = (s, srt) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return srt ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x.toFixed(3).padStart(6, '0').replace('.', ',')}` : `${String(m).padStart(2, '0')}:${String(Math.floor(x)).padStart(2, '0')}`; };
  fs.writeFileSync(OUT.replace(/\.mp4$/, '.srt'), res.cues.map((c, i) => `${i + 1}\n${ts(c.t, 1)} --> ${ts(c.t + c.dur, 1)}\n${c.text}\n`).join('\n'));
  if (!PREVIEW) {
    const dir = path.join(ROOT, 'docs', '视频讲稿');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `第${no}题-视频讲稿.md`), `# 江岸智巡 · 第 ${no} 题演示视频讲稿\n\n> 由 \`node scripts/video/q${no}.mjs\` 录制时自动生成；配音：豆包语音合成大模型 3.0。视频是真实服务端 + 本机模型 + 真实 Chrome 的录屏，讲到的数字和提交号都在录制时核对过（${checks.filter((c) => c[0]).length} 项通过${downgraded.length ? `，${downgraded.length} 项降级：${downgraded.join('；')}` : ''}）。\n\n| 时间 | 讲解 |\n|---|---|\n` + res.cues.map((c) => `| ${ts(c.t)} | ${c.text} |`).join('\n') + '\n');
  }
  const marks = []; for (let s = 3; s < dur; s += 12) marks.push(s); marks.push(Math.max(1, dur - 3));
  console.log('抽帧：', thumbs(WORK, OUT, path.join(WORK, 'thumbs'), marks).length, '张 →', path.join(WORK, 'thumbs'));
  const passed = checks.filter((c) => c[0]).length;
  const fps = st.frames.length / Math.max(1, dur);
  console.log(`录到 ${st.frames.length} 帧，平均 ${fps.toFixed(1)} 帧/秒${fps < 15 ? '（不到应有的一半，画面可能卡顿）' : ''}`);
  console.log(`完成：${OUT}（时长 ${dur.toFixed(0)} 秒，核对 ${passed} 项通过${downgraded.length ? `，${downgraded.length} 项降级为警告：${downgraded.join('；')}` : '，无降级'}）`);
  return { out: OUT, dur, checks: passed, downgraded };
}

// 启动 server.mjs 子进程：TEST_DB=1（内存库）、单独端口；等到「Vision 预热完成」
// 机器负载高时预热可能失败：失败先杀掉子进程（不留孤儿占端口），整体最多重试 1 次
export async function startServer(port) {
  try { return await startServerOnce(port); }
  catch (e) { console.warn('服务端预热失败，重试 1 次：' + String(e.message).split('\n')[0]); await sleep(3000); return startServerOnce(port); }
}

async function startServerOnce(port) {
  const proc = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR || os.tmpdir(), PORT: String(port), TEST_DB: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  const ready = new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('服务端 150 秒内没有预热完成：\n' + log)), 150000);
    const on = (b) => { log += b; if (/Vision 预热完成/.test(log)) { clearTimeout(t); res(); } if (/预热失败|EADDRINUSE/.test(log)) { clearTimeout(t); rej(new Error(log)); } };
    proc.stdout.on('data', on); proc.stderr.on('data', on);
    proc.on('exit', (c) => { clearTimeout(t); rej(new Error('服务端退出 ' + c + '\n' + log)); });
  });
  try { await ready; } catch (e) { try { proc.kill('SIGKILL'); } catch {} throw e; }
  const base = `http://127.0.0.1:${port}`;
  const get = async (p) => { const r = await fetch(base + p); if (!r.ok) throw new Error(p + ' → ' + r.status); return r.json(); };
  return {
    base, proc,
    events: (demo = 0) => get('/api/events?demo=' + demo),
    // SSE /api/live 的第一条：本次服务的推理统计（done / failed / recent[].ms …）
    async live() {
      const ac = new AbortController();
      const r = await fetch(base + '/api/live', { signal: ac.signal });
      const reader = r.body.getReader();
      let s = '';
      for (;;) { const { value, done } = await reader.read(); if (done) break; s += Buffer.from(value).toString(); const m = s.match(/data: (.+)\n\n/); if (m) { ac.abort(); return JSON.parse(m[1]); } }
      throw new Error('没有读到 /api/live');
    },
    close() { try { proc.kill('SIGTERM'); } catch {} }
  };
}
