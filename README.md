# 江岸智巡 · 本地图片研判工作台

面向 #01–#10 的静态图片分析、区域计数、热力可视化和人工复核。此仓库提供**源码**，不是在线识别服务。只使用获授权的非监控图片，不做人脸识别和身份比对。

![密集客流检测框和统计区域，AI 合成输入](docs/客流修正/近似框-标框.jpg)

## 首次从 GitHub 构建

在 Apple 芯片 Mac 上准备 Node.js 22.13+、Xcode Command Line Tools、Chrome。仓库不含模型权重、运行库、本地数据库、导入图片或已打包的提交文件。内置演示图片为 AI 合成。

1. 克隆仓库并进入项目根目录。阅读[模型与素材说明](docs/验收/一页说明.md)，确认各项许可后，从 [Apple 模型库](https://developer.apple.com/machine-learning/models/) 取得 `YOLOv3FP16.mlmodel`，放到 `models/`。
2. 在项目根目录运行以下命令。首次安装依赖及获取其余模型需要联网，之后推理在本机运行。

```sh
shasum -a 256 -c models/SHA256SUMS
npm ci
node native/fetch-models.mjs
shasum -a 256 -c models/v2.sha256
npm run build
npm test
npm start
```

3. 访问 [本机工作台](http://127.0.0.1:4610/#1)，点击「实测本图」和「检测框」。青框计入统计区，橙框仅计入全图。参见[密集客流复测记录](docs/客流修正/客流复测.json)：该图没有人工真值，不能据此推断准确率。下方早期报告不代表本次修订版成绩。

如只想构建独立版，见 [#01 离线版源码与构建步骤](submission01/README.md)。

> **给老师演示 #10 → #01**：双击 [启动老师演示.command](启动老师演示.command)，打开 [课堂版](http://127.0.0.1:4618/?teach=1#10)。使用独立数据库，不影响 4610。见 [课堂说明和最新自测](docs/倒序讲解/说明.md) 及 [十页讲解提词卡](docs/倒序讲解/讲解提词卡.pdf)。下方 4610 说明和 v2.1 报告属于此前的常规版本。

当前为真实推理版，不是全部赛题验收通过版。先看 [逐题自测](docs/验收/逐项报告.md) 和 [一页说明](docs/验收/一页说明.md)。历史 v1 截图、旧 ZIP 和《模型与自测》含模拟结果，不作本版成绩。

## 启动与停止

- 完成以上构建后，双击 [启动江岸智巡.command](启动江岸智巡.command)，或在本目录执行 `npm start`，访问 http://127.0.0.1:4610/ 。等待“引擎就绪”，预热不计入工作台统计。停止前台服务按 Ctrl+C。只绑定回环；无自启动、无 CDN。手机适配指浏览器窄屏，不向手机开放本机服务。
- 已测环境：Apple Silicon、16 GB、macOS 27.2，Node 22.23.2，Chrome。建议另留 2 GB 空间，历史图片另计。未验证 Windows、Linux、Intel Mac。原生构建需要 Xcode Command Line Tools、swiftc、clang++；Node 22.13+ 支持内置 SQLite，实验性提示不影响运行。
- 修改代码：先停本项目服务，`npm run build` 再 `npm start`。临时隔离库使用 `TEST_DB=1 PORT=4621 npm start`。浏览器本地存储按端口隔离，SQLite 仅 TEST_DB=1 用内存库。正式库在 .runtime/local.sqlite，不要随代码分发。
- 异机重建：在新目录放源码及锁文件，按授权准备 `npm ci` 依赖；将 [Apple 模型库](https://developer.apple.com/machine-learning/models/) 的 YOLOv3FP16.mlmodel（124207764 字节）放入 models，核对 `shasum -a 256 -c models/SHA256SUMS`。经许可后执行 `node native/fetch-models.mjs` 获取 [ORT 1.22.0](https://github.com/microsoft/onnxruntime/releases/tag/v1.22.0)、RT-DETR、CLIP 与词表，约 264 MB，项目内解包；`shasum -a 256 -c models/v2.sha256`，`codesign --verify --verbose .runtime/ort/lib/libonnxruntime.1.22.0.dylib`，再构建。ORT 的 SHA 是本机下载基线，不是独立签发的官方摘要。启动、构建、推理不自动联网下载。
- 目录：native/Plus.mm 和 native/Vision.swift 是常驻推理进程，native/fuse.mjs 处理跨尺度去重；web/logic.mjs 是规则、web/search.mjs 是索引与排序；server.mjs 提供回环服务、SQLite 和 SSE，web/city.js 为交互式 Three.js 示意模型。

## 五分钟演示

1. 打开首页看“实测报告”，可切换原版、复测、独立增补集。无人工提交时不会自动生成事件。地图可拖动旋转、滚轮缩放、复位，或切换鸟瞰/平面。统计区记录本次服务所有真实推理（含合成图实测，不含预热），非事件数。
2. 图片分析选择 #01。导入公开图片，填写准确采集时间、点位；全图核人数或绘制统计区，标定面积再看密度和四级阈值。未标定的面积和默认多边形只是可编辑的起始设置。合成示例须点“实测本图”才运行，结果与手动导入分区。导入的外部合成图由使用者在复核说明注明来源。
3. #02 画步行区和禁行区；#03–#05 使用同机位、等间隔、同一天、按文件名自然顺序排列的非监控照片。每批 ≤90 张，JPEG/PNG/WebP，每张 ≤25 MB，长边降至 1600。逐张出结果，可取消或回看；完全重复的解码像素或画幅差异过大时停止，保留已算前缀。仅检测一致性，不验证时间真伪。#04 有足够图片时保留前后各五张。#06 观察模型置信度与局部图；长条形状不等于命中。#08 默认关闭，值班人员须在指定时段手动保存开启，采集时段也须匹配。
4. #09 按点位分批加入获授权图片、输入真实采集时间及间隔，每批 ≤32 张，只处理单日索引。中文描述支持有限词汇的颜色/衣物/物品/时间组合，并非通用问答。可筛选时间与点位、选图导出 ZIP。#07 另导入参考图，按物品或衣着色块检索，尽量框选目标，查看候选时间顺序；手工设置四个点位。本机旧索引建议确认可备份后自行重建，不自动擦除。
5. “提交人工复核”后，选地图或列表核对截图，确认 → 已处置，或误报、重开、补备注；另一标签页跟随更新。日报按当天新增和操作记录生成，可导出 CSV、打印，状态为当前值。相同点位并图钉，列表保留每条记录。

## 复测与约束

- 只用合规授权的非监控静态图，不接视频，不做人脸识别或身份比对，不按服装风格、民族或宗教标记风险，不自动处置。推理只发往本机。提交复核后会把截图和日志存入未加密的本地 SQLite；图库在当前浏览器 IndexedDB，可自行清空；localStorage 保存区域、阈值和点位。单机可信环境，不是多人权限系统或防篡改审计。
- `npm test` 验规则；`npm run test:ui` 用本机 Chrome 隔离测试。两个脚本都不需要改正式库。公开样本缓存位于 .runtime/bench/，不进网页或交付包。缺失时经许可依次运行 `node eval/get-coco.mjs`、`node eval/holdout.mjs`、`node eval/controls.mjs`；只下载公开 CC BY 图片和标注。
- 在另一端口启动隔离库例如 `TEST_DB=1 PORT=4626 npm start`，预热后执行 `PORT=4626 node eval/coco.mjs rerun holdout` 或 `PORT=4626 node eval/coco.mjs rerun test`，报告在 docs/验收/rerun-*.json。另用 `PORT=4626 node eval/additional.mjs` 重算动作对照及同类检索，覆盖“补充实测.json”。请保留原始报告，不要用不同版本复用原文件名。用 `TEST_PORT=4623 node tests/evidence.mjs` 生成每题 5 张合成图流程截图，不计识别成绩。
- 参考用户指定项目的指挥中心布局，未复制其业务源码。前端依赖许可见 [第三方声明](docs/THIRD-PARTY-NOTICES.txt)。模型与图片来源在 [一页说明](docs/验收/一页说明.md)；旧版演示记录已隔离未删除。
