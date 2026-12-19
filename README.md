<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/banner-dark.jpg">
  <img src="docs/readme/banner-light.jpg" width="880" alt="江岸智巡 · 街区、景区巡查图片的本机研判与复核（底图与示例图为 AI 生成）">
</picture>

# 江岸智巡 · 街区、景区巡查图片的本机研判与复核

On-device analysis of patrol photos for city blocks and scenic areas. Every alert goes to a human reviewer.<br>
图片只在本机推理，SAIG 大模型只处理文字，每条提示都交人工复核 · SAIG 黑客松赛题 #01–#10

[![SAIG](https://img.shields.io/badge/SAIG-%E7%9C%9F%E5%AE%9E%E6%8E%A5%E5%85%A5-2ea44f?style=flat-square)](#真实接入-api-声明) ![SAIG 文本模型](https://img.shields.io/badge/SAIG%20%E6%96%87%E6%9C%AC%E6%A8%A1%E5%9E%8B-qwen4--max-1d4ed8?style=flat-square)
![本机模型](https://img.shields.io/badge/%E6%9C%AC%E6%9C%BA%E6%A8%A1%E5%9E%8B-RT--DETR%20%C2%B7%20CLIP%20%C2%B7%20Apple%20Vision-0e7490?style=flat-square) [![测试](https://img.shields.io/badge/npm%20test-27%20%E9%A1%B9%E9%80%9A%E8%BF%87-brightgreen?style=flat-square)](#测试)
[![线上演示](https://img.shields.io/badge/%E7%BA%BF%E4%B8%8A%E6%BC%94%E7%A4%BA-%E5%8F%AA%E8%AF%BB%E5%9B%9E%E6%94%BE-0f766e?style=flat-square)](https://jiangan-zhixun.netlify.app) ![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2022.13-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-Apple%20%E8%8A%AF%E7%89%87-555555?style=flat-square&logo=apple&logoColor=white) ![仓库](https://img.shields.io/badge/%E4%BB%93%E5%BA%93-%E4%B8%8D%E5%90%AB%E5%AF%86%E9%92%A5-lightgrey?style=flat-square)

[在线演示](https://jiangan-zhixun.netlify.app) · [演示视频](#赛题对应) · [界面预览](#界面预览) · [快速开始](#快速开始) · [真实接入声明](#真实接入-api-声明) · [评委页面](docs/验收/一页说明.md)

</div>

> [!IMPORTANT]
> **评委 3 分钟路线**
> 1. 打开[在线演示](https://jiangan-zhixun.netlify.app)，在首页点「实测报告」看已发布的自测数字，再点「动态回放」看 66 张 AI 合成样本的预计算推理结果。
> 2. 往下看[界面预览](#界面预览)：每题一张卡，左边写这题做什么、AI 用在哪，右边是应用截图。想看操作过程，点[赛题对应](#赛题对应)里每题的演示视频。
> 3. 在 Apple 芯片 Mac 上按[快速开始](#快速开始)运行 `npm start`，打开 http://127.0.0.1:4610/#09 ，输入「下午3点后穿红外套、背黑色双肩包的人」。页面标「SAIG 解析 · qwen4-max」，返回 5 张候选；再打开 `/#report`，日报叙述标「SAIG 撰写」或「模板」。

> [!NOTE]
> - 线上站是只读版：没有模型，也不调用 SAIG，只能看界面、实测报告和预计算回放；识别、检索、提交复核要在 Mac 本机运行。线上前端还是接入 SAIG 之前的构建（2026-12-19 核对）。
> - 本机运行时，SAIG 只收 #09 的查询句和 #10 的统计数字，图片不出电脑。2026-12-19 联调时网关间歇返回 429 / 503，那几次自动退回「规则解析」，页面写明来源。
> - 内置分镜、示例图和题图底图都是 AI 生成，时间、面积、点位是设定值。本页截图拍于 2026-12-18，早于接入 SAIG。

## 一眼看懂

- **解决什么**：值班人员要从大量巡查图片里找出大客流、车辆穿行、倒地、冲突、聚集、刀具、遮面等风险，留证并交人复核。
- **给谁用**：街区、景区的值班人员。
- **AI 做了什么**：本机 RT-DETR、CLIP、Apple Vision 在 Mac 上做检测、姿态和图文对照，图片不出电脑；SAIG qwen4-max 实时把 #09 的中文查询句解析成检索条件，并为 #10 撰写值班日报叙述，只发文字。
- **最值得看的一处**：本机运行后打开 `/#09`，输入「下午3点后穿红外套、背黑色双肩包的人」。页面标「SAIG 解析 · qwen4-max」，列出解析出的条件，返回 5 张候选，可按点位、时段筛选，再导出 ZIP。
- **怎么保证可靠**：SAIG 返回的 JSON 逐项校验，日报里的数字逐个核对，不通过就退回「规则解析」或「模板」并在页面写明；所有提示都要人工确认，不做人脸识别。

| 评审入口 | 地址 |
|---|---|
| 在线演示 | https://jiangan-zhixun.netlify.app （只读：没有推理，只回放预计算结果，见「线上演示版」） |
| 本机完整版 | 按「快速开始」运行 `npm start`，打开 http://127.0.0.1:4610/#0 |
| 代码仓库 | https://github.com/zhengsuanfa/jiang-an |
| 演示视频 | 见「赛题对应」，每题一支 |
| 评委页面 | [一页说明](docs/验收/一页说明.md) · [逐题自测报告](docs/验收/逐项报告.md) |

## 界面预览

每题一张卡：左边写这道题做什么、AI 用在哪，右边是应用截图（#01、#10 另配手机窄屏）。截图都在 2026-12-18 拍摄，早于接入 SAIG 和改用 CLIP 外观嵌入：#09、#10 界面上还没有「SAIG 解析」「SAIG 撰写」标签，#07 界面仍是旧的「衣着色块」和 65% 阈值，卡片上用橙字标出。示例图均为 AI 合成。

<p align="center"><img src="docs/readme/preview-01.jpg" width="880" alt="#01 大客流：画区计数，四级密度预警"></p>
<p align="center"><img src="docs/readme/preview-02.jpg" width="880" alt="#02 车流穿行：三类目标分开计，禁行区即时提示"></p>
<p align="center"><img src="docs/readme/preview-03.jpg" width="880" alt="#03 倒地识别：超过设定时长才提示疑似倒地"></p>
<p align="center"><img src="docs/readme/preview-04.jpg" width="880" alt="#04 冲突复核：接触和动作语义同时成立才提示"></p>
<p align="center"><img src="docs/readme/preview-05.jpg" width="880" alt="#05 异常聚集：人数突增、持续围聚两条规则"></p>
<p align="center"><img src="docs/readme/preview-06.jpg" width="880" alt="#06 刀具复核：刀类框加图文对照，抑制长条物"></p>
<p align="center"><img src="docs/readme/preview-07.jpg" width="880" alt="#07 轨迹溯源：外观相似的图跨点位找出，连成路线"></p>
<p align="center"><img src="docs/readme/preview-08.jpg" width="880" alt="#08 遮面提示：默认关闭，只在允许时段手动开启"></p>
<p align="center"><img src="docs/readme/preview-09.jpg" width="880" alt="#09 一句话查图：中文一句话，SAIG 拆成检索条件"></p>
<p align="center"><img src="docs/readme/preview-10.jpg" width="880" alt="#10 统一看板：九题提示统一入库，交人工复核"></p>

配图由 [docs/readme/make_art.py](docs/readme/make_art.py) 生成：底图是 [public/art/plan.png](public/art/plan.png)（ImageGen 生成），截图取自 `docs/倒序讲解/` 和 `docs/验收/运行截图/`，字体是马善政楷书和思源黑体（不随仓库分发，运行时用 `--fonts` 指定）。

<details>
<summary>原始截图：#01 热力、#06 长条物抑制、#09 查图、#10 日报</summary>
<table>
<tr><td width="50%"><img src="docs/%E5%80%92%E5%BA%8F%E8%AE%B2%E8%A7%A3/01.jpg" width="420" alt="#01 大客流热力和密度预警"><br><sub>#01 统计区、出入口线、热力图和 10 分钟外推</sub></td><td width="50%"><img src="docs/%E5%80%92%E5%BA%8F%E8%AE%B2%E8%A7%A3/%E5%AF%B9%E7%85%A7-06.jpg" width="420" alt="#06 长条物抑制"><br><sub>#06 自拍杆没有刀类框，判「多模型分歧 · 已抑制」</sub></td></tr>
<tr><td width="50%"><img src="docs/%E5%80%92%E5%BA%8F%E8%AE%B2%E8%A7%A3/09.jpg" width="420" alt="#09 一句话查图"><br><sub>#09 一句话查图，5 张候选按点位和时间排列</sub></td><td width="50%"><img src="docs/%E5%80%92%E5%BA%8F%E8%AE%B2%E8%A7%A3/10-%E6%97%A5%E6%8A%A5.jpg" width="420" alt="#10 值班日报"><br><sub>#10 值班日报：状态统计和逐条处置记录</sub></td></tr>
</table>
</details>

## 真实接入 API 声明

> 本项目接入了真实的 SAIG 大模型 API（OpenAI 兼容接口，`/chat/completions`）。界面上标「SAIG 解析」「SAIG 撰写」的内容，都是本机服务端拿 `.env` 里的密钥实时调用模型得到的，不是 mock，也不是预录。模型不可用时界面标「规则解析」或「模板」，不会冒充 AI。仓库里不含任何密钥，只提供 [.env.example](.env.example) 里的变量名。

| AI 能力 | 模型 | 调用入口 | 代码位置 | 模型不可用时 |
|---|---|---|---|---|
| #09 中文一句话解析：把查询句拆成时间、点位、类别、颜色绑定和英文 CLIP 提示词（JSON），服务端逐项校验。只发文字，不发图片 | SAIG qwen4-max | `POST /api/query` | [`native/saig.mjs`](native/saig.mjs)（`parseQuery`、`validatePlan`）；[`server.mjs`](server.mjs) 的 `/api/query`（`understand` → `ask`） | 退回本地词表规则，页面标「规则解析」 |
| #10 日报叙述：按本机算好的统计数字写一段中文，服务端逐个核对数字。只发文字，不发图片 | SAIG qwen4-max | `POST /api/report` | [`native/saig.mjs`](native/saig.mjs)（`narrate`、`checkNarrative`）；[`server.mjs`](server.mjs) 的 `/api/report`（`narrative`） | 丢弃叙述，改用模板，页面标「模板」 |
| 人、车、刀、行李等检测框（#01–#09） | 本机模型 RT-DETR R18（ONNX） | `POST /api/analyze` | [`native/Plus.mm`](native/Plus.mm)，经 [`server.mjs`](server.mjs) 的 `analyze` 调用 | 本机引擎未就绪时直接报错，不给替代结果 |
| 图文对照（动作语义、长条物抑制、包裹语义）；#07 人和物裁剪的 512 维外观嵌入；#09 编码 SAIG 写的提示词 | 本机模型 CLIP ViT-B/32（ONNX，含外观嵌入） | `POST /api/analyze`、`POST /api/query` | [`native/Plus.mm`](native/Plus.mm)（T 文本编码、E 裁剪嵌入）；[`server.mjs`](server.mjs) 的 `embed`、`encodeTexts`；余弦比对在 [`web/search.mjs`](web/search.mjs) | 同上 |
| 人体框和姿态关节（#01–#06、#08） | 本机模型 Apple Vision | `POST /api/analyze` | [`native/Vision.swift`](native/Vision.swift)（`VNDetectHumanRectanglesRequest`、`VNDetectHumanBodyPoseRequest`） | 同上 |
| 补检（可选，默认不装） | 本机模型 YOLOv3 FP16（Core ML） | `POST /api/analyze` | [`native/Vision.swift`](native/Vision.swift)（`VNCoreMLRequest`）；[`build.mjs`](build.mjs) 编译 | 不装时 #01 改走 RT-DETR 密集切片 |

以下由代码确定性完成，不调用模型：区域人数和四级密度判定、出入口过线计数、10 分钟趋势外推（近期斜率中位数）、倒地和遮挡的停留计时、人数突增和持续围聚、白名单、禁行区驶入和画幅位移、各题阈值判定（[`web/logic.mjs`](web/logic.mjs)、[`web/fall.mjs`](web/fall.mjs)，常数集中在 [`web/tuning.mjs`](web/tuning.mjs)）；跨尺度去重（[`native/fuse.mjs`](native/fuse.mjs)）；日报统计和模板叙述（[`web/records.mjs`](web/records.mjs)）；SAIG 输出的校验和数字核对；CSV、ZIP 导出。

真实调用证据：仓库里没有单独的 SAIG 调用日志，2026-12-19 的真实联调记录见「测试」一节。`npm test` 里的 `tests/saig.test.mjs` 用模拟接口，不联网，不算真实调用。本机运行时，`GET /api/events` 返回当前模型名和本次启动的 SAIG 调用次数（`saig.model`、`saig.calls`）。

线上站当前状态：线上没有推理，只回放预计算结果，也不调用 SAIG；识别、检索、提交复核等接口一律返回提示「需在 Mac 本机运行」。当前代码会在页面打开时主动禁用这些按钮并标「需在 Mac 本机运行」，但线上前端还是接入 SAIG 之前的构建，重新部署后才会显示（2026-12-19 核对，见「线上演示版」）。完整的真实 AI 需要在本机运行。

## 赛题对应

「演示入口」是页面路径。本机完整版接在 `http://127.0.0.1:4610` 后面；线上版接在在线演示网址后面，但线上只能看界面和回放。

| 赛题 | 做了什么 | 演示入口 | 演示视频 |
|---|---|---|---|
| #01 大客流风险识别与预警 | 画区计数、出入口进出、足点热力、四级密度预警、10 分钟趋势外推 | `/#01` | [观看](https://bcn0wztihsfk.feishu.cn/file/PSHebDCe3oKa7qxga3cc15ndnHh) |
| #02 车流与穿行识别 | 机动车、非机动车、行人分开计数，禁行区驶入和快速穿行提示 | `/#02` | [观看](https://bcn0wztihsfk.feishu.cn/file/Tt83bOqhAoU72NxAxqbcBvH1npb) |
| #03 疑似倒地识别 | 姿态加图文对照，同位置持续超过设定时长才提示，区分坐、蹲、系鞋带、拍照 | `/#03` | [观看](https://bcn0wztihsfk.feishu.cn/file/CuPQbcrSdoZ09axs2YqchX3MnXe) |
| #04 疑似肢体冲突复核 | 接触和动作语义同时成立才提示，附前后各 5 张证据 | `/#04` | [观看](https://bcn0wztihsfk.feishu.cn/file/KWS6biM8kok2m6xWKBGcMbQZnDx) |
| #05 异常聚集识别 | 人数突增、持续围聚两条规则，排队区、表演区、活动时段白名单 | `/#05` | [观看](https://bcn0wztihsfk.feishu.cn/file/C0cibgQbco1N1Jxc8OpciIQUn8c) |
| #06 刀具类物品复核 | 刀类检测框加 CLIP 对照，抑制雨伞等长条物，附局部放大图 | `/#06` | [观看](https://bcn0wztihsfk.feishu.cn/file/TM4KbRbEro6hQsxt3sjc2fo4nx5) |
| #07 跨点位图片轨迹溯源 | 人和物品裁剪后取本机 CLIP 外观嵌入，跨点位找图，按时间连成路线，不用人脸 | `/#07` | [观看](https://bcn0wztihsfk.feishu.cn/file/U9oQbh1qAo44sixDXazcWfhZnF2) |
| #08 特殊装束与遮面提示 | 默认关闭，时段内手动开启；全脸遮挡停留、超大包裹提示 | `/#08` | [观看](https://bcn0wztihsfk.feishu.cn/file/CFPQbGys6oUzGJx7N81c1wghnRg) |
| #09 一句话查图 | SAIG 文本模型把中文一句话拆成时间、点位、颜色绑定和英文 CLIP 提示词，本机 CLIP 比对；可筛选、导出 ZIP | `/#09` | [观看](https://bcn0wztihsfk.feishu.cn/file/WH7sbIJQmokPo5xV4HZcUmUOnTf) |
| #10 统一预警与人工复核看板 | 地图、列表、截图联动，确认 / 误报 / 已处置，值班日报（SAIG 撰写叙述，数字经核对） | `/#0`；日报 `/#report`；后台 `/admin.html` | [观看](https://bcn0wztihsfk.feishu.cn/file/JUfkbqNjSoZn1mxKCQKczsy0nYf) |

## 功能亮点

### 👥 #01 大客流风险识别与预警

- 区域和出入口线在画面上现画现算：示例全图检出 20 人，自绘四边形统计区内 18 人；出入口线按相邻两张就近配对估算进出，到 15:03 进入 1 人、离开 0 人。
- 热力图按每个人的站立点叠加，可和检测框切换对照。
- 四级预警 = 区域人数 ÷ 标定面积，蓝、黄、橙、红阈值在界面上直接改，保存即重算：示例 6 ㎡ 下 5→14→19 人依次为蓝、黄、橙，把红色下限从 3.5 改成 3 后，15:03 立即升为红色。
- 未来 10 分钟趋势按近期斜率中位数外推（示例 10 分钟后约 68 人），图上标明是外推、不是实测。
- RT-DETR 在本机推理，图片不出电脑、不识别人脸；提示连截图和人数序列存进本机 SQLite，交人工复核。自测计数尚未达标（23 张多人图平均误差约 22%），只作提示。

### 🚗 #02 车流与穿行识别

- 三类目标分开计：轿车、摩托归机动车，自行车归非机动车；单图示例检出机动车 2 辆、行人 7 人；车流按车辆跨过禁行区边界计次。
- 步行区、禁行区直接在画面上点四角绘制，保存后规则立即重算；车辆驶入禁行区即提示「疑似驶入禁行区」。
- 高速穿行看相邻两张的位移：示例每秒 21.4% 画幅，超过 15% 阈值，且路径附近有 2 名行人，判为疑似快速穿行；这是画面比例、不是真实车速，标为待核。
- 提示连主图和 3 张附图存进本机数据库，在统一看板上待人工复核。
- 照实标注：增补集三类框 F1 为 75.28%；驶入和高速穿行还缺真值、没有验证，逐项报告记为部分满足。

### 🧍 #03 疑似倒地识别

- 严格超过设定时长才提示（默认 10 秒，界面可改）：示例四张每 4 秒一张，持续 4 秒、8 秒只标「水平姿态待核时」，到 12 秒才升为「疑似持续倒地」。
- 相邻间隔超过 5 秒、人站起或失去证据就重新计时，不把断续画面拼成长时间倒地。
- 目标检测、人体姿态、图文对照三路证据交叉：对照组里坐下、系鞋带、蹲姿拍照都判为正常；正面下蹲证据不足，标「动作待核」交人工，四张都没有倒地提示。
- 复核单自动带框选截图、时刻、点位和前 3 张附图，存进本机数据库，由值班人员确认或标误报，系统不自动处置。
- 推理全在本机，不识别人脸；逐项报告中本题仍为「证据不足」，不报准确率。

### ⚠️ #04 疑似肢体冲突复核

- 「接触」和「动作语义」两个条件同时成立才提示，且激烈动作的语义要强过拥抱、跳舞、表演、玩闹：12 张示例分镜中第 6–9 张触发「疑似激烈接触 · 待甄别」；第 5 张两人贴近但最接近拥抱，不报。
- 一键切到「正常对照」：四张合成对照图语义分别最接近玩闹、拥抱、跳舞、舞台表演，均未报冲突；对照图和分镜走同一推理路径、同一套规则。
- 自动以触发帧为中心取前后各 5 张作证据窗口，不够不补；提交后主图 1 张、附图 10 张入库。
- 时序证据按前后顺序排好，每张带时间，复核时可逐张回看。
- 本机 RT-DETR + CLIP 推理；逐项报告中本题为「证据不足」，误报率还缺专门样本集，未验证。

### 🫂 #05 异常聚集识别

- 人数突增看两分钟净增：示例观察区 15:00 到 15:02 从 5 人到 19 人，净增 14 人，超过设定的 8 人，提示「人数突增」。
- 持续围聚看连续时长：15:03 区内 18 人，不少于 10 人已持续 120 秒，超过设定的 1 分钟（默认 10 分钟，可改），提示「持续围聚」。
- 三种白名单直接作用在计数和时段上：排队区默认免提示（关掉后排队的 2 人计入、净增 9 人即提示）；现场画出的表演区排除围观人员；活动时段（如 15:00–16:00）内一律不提示。
- 每条提示留截图、人数序列和 3 张附图，存进本机数据库交人工复核。
- 规则在 4 张 AI 合成分镜上演示，真实场景事件尚未实测验证。

### 🔪 #06 刀具类物品复核

- 检测框、图文对照、长条形状候选分开显示：示例菜刀由本机 RT-DETR 给出刀类框，结论「疑似刀具类物品」。
- 长条物有专门抑制规则：雨伞虽有刀类框，但 CLIP 图文对照不支持，判为「多模型分歧 · 已抑制」；长面包、折扇没有刀类框，语义分别最接近长面包和折扇。
- 命中才给模型置信度（示例 >99.9%，标明不是危险概率），并自动截出候选局部放大图。
- 提交人工复核时主图加局部放大附图写入本机 SQLite，状态待复核，由值班人员确认或判误报。
- 照实标注：增补集 18 个刀类真值只定位到 5 个，召回未达标，手持小刀可能漏检；总体误报率未验证。

### 🧭 #07 跨点位图片轨迹溯源

- 在查询图上框选人或物（如行李箱），交本机模型重新检测，再把人体框、物品框裁剪后用本机 CLIP 算外观嵌入比对；不用人脸，嵌入只存本机、不外传，页面写明「相似度不等于身份」。
- 示例 9 张 AI 合成分镜、4 个点位：统一外观阈值 78%，找出红外套黑双肩包的人 4 张，分在 4 个点位，相似度 80%–84%。
- 候选按时间自动连线，画在街区平面图上（15:12 街口 → 15:21 江边），可逐站播放路线。
- 物品同样支持：查询黄色行李箱，在另外 3 个点位各找到 1 张（15:03–15:09），路线随之重画。
- 选中候选可提交人工复核写入本机数据库，仅为外观候选、不确认身份；四点位同一目标的找回率还缺专门素材，记为未证实。
- 补充：外观嵌入是 512 维 CLIP 图像向量，按余弦相似度比对（人比人、物比物），随图库存在浏览器 IndexedDB，不发给 SAIG 或任何外部服务；旧版图库缺嵌入时，打开页面会在本机自动补建。阈值 78% 写在 [web/tuning.mjs](web/tuning.mjs)，按 9 张分镜加 27 张本机干扰图标定；行李箱示例相似度 88%–95%。

### 🎭 #08 特殊装束与遮面提示

- 提示默认关闭，开启状态不保存；值班人员只能在允许时段内手动开启（如「手动开启 15 分钟」），时段外保存会被拒绝（默认时段 18:00–20:00）。
- 全脸遮挡要单人、位置不变才累计停留：示例三张间隔 15 秒，持续 30 秒达到停留阈值，判为「持续遮挡待复核」。
- 超大件包裹要形状和语义同时满足：示例抱大纸箱走过，判为「大件包裹待复核」。
- 不做人脸识别，不按服装风格、民族或宗教标记风险；提示提交后进统一看板，等人工确认。
- 示例为 AI 合成，推理全在本机；逐项报告写明还缺真实正例，准确率尚未验证。
- 补充：「形状」指人体框比例，「语义」指 CLIP 包裹语义，全图和人体区域都比对，不用颜色掩码。

### 🔎 #09 一句话查图

- SAIG 文本模型把中文一句话拆成时间、点位、颜色绑定和英文 CLIP 提示词（只发文字），本机校验后用 CLIP 比对检测框和外观嵌入：示例「下午3点后穿红外套、背黑色双肩包的人」返回 5 张（15:12–15:24），4 张行李箱图没有混入；页面标明「SAIG 解析」，SAIG 不可用时退回「规则解析」。
- 支持按摄像头筛选（选 01 号街口剩 2 张）和按时段筛选（15:14–15:20 剩 2 张），每张标点位和时间点。
- 一键导出 ZIP：5 张 JPEG，文件名含序号、摄像头和时间。
- 索引只建一次：9 张图各调用本机模型 1 次；每个查询句调用 SAIG 1 次，筛选、导出在浏览器里即时完成，图片不出这台电脑。
- 类别、颜色、点位限于词表，词表外的描述靠 CLIP 提示词，准确度未系统评测；结果是候选，须人工核对。
- 补充：SAIG 返回的 JSON 由服务端逐项校验，类别、颜色、点位只能取词表里的值，提示词必须能被 CLIP 分词；SAIG 未配置、超时或校验不通过时退回规则解析。SAIG 只决定检索条件，相似度和命中由本机模型算。
- 补充：加入 27 张干扰图后，上面示例结果不变；「江边下午三点以后背着黑书包、穿红上衣的行人」只剩江边 1 张；「躺在地上的人」「戴口罩的人」从干扰图里各找到 1 张（2026-12-19 实测，qwen4-max）。同一句在服务运行期间缓存，不重复调用。

### 📋 #10 统一预警与人工复核看板

- #01–#09 的提示统一入库到一个看板：左侧提示列表、中间 Three.js 示意街区点位（不是真实地理坐标）、右侧截图和摘要，三者联动。
- 每条提示有「确认 / 误报 / 已处置」三个按钮，先确认才能处置；每一步连同备注写进处置记录（如「标记误报 · 外观相似，非同一人」）。
- 值班日报按当天新增和每一步操作自动汇总（示例已处置 1 条、误报 1 条），可一键导出 CSV 或打印；叙述段由 SAIG 按统计数字撰写，数字逐个核对，不一致改用模板。
- 本地记录和「AI 合成实测」空间分开统计；合成空间里看板会在本机把 #01–#06 示例逐个跑一遍，满足规则的列为候选，不自动处置。
- 运行管理后台（admin.html）可按数据空间、复核状态查看记录索引；数据存本机 SQLite，图像推理全在本机。
- 补充：本机先算出确定的统计（总数、新增、跨日、各状态、各类别、操作次数），只把这些数字和类别名发给 SAIG。服务端核对叙述里每个数字都来自统计，紧挨状态或类别名的数字与统计一致，否则丢弃改用模板。页面标明「SAIG 撰写 · 模型名」或「模板」。

## 快速开始

### ⅰ. 环境要求

- Apple 芯片 Mac。已测环境：Apple Silicon、16 GB 内存、macOS 27.2、Node 22.23.2、Chrome。没有验证 Windows、Linux、Intel Mac。
- Node.js 22.13 及以上（用到 Node 内置 SQLite，启动时的实验性提示不影响运行）。
- Xcode Command Line Tools（`swiftc`、`clang++`），用来编译本机推理进程。
- Google Chrome，浏览器测试要用。
- 磁盘另留约 2 GB，历史图片另算。首次安装依赖和下载模型需要联网，之后推理在本机运行。

### ⅱ. 安装与启动

仓库不含模型权重、运行库、本地数据库、导入图片和打包好的提交文件。内置演示图片都是 AI 合成的。下载模型前先读 [一页说明](docs/验收/一页说明.md)，确认模型和素材的许可。在项目根目录依次运行：

```sh
npm ci
node native/fetch-models.mjs        # 下载 ONNX Runtime 1.22.0、RT-DETR、CLIP 和词表，约 264 MB，解包到项目内
shasum -a 256 -c models/v2.sha256
npm run build                       # 打包前端，编译 .runtime/plus 和 .runtime/vision
npm test
cp .env.example .env                # 可选：填入 SAIG 变量，启用 #09 解析和 #10 叙述
npm start
```

启动后打开 http://127.0.0.1:4610/#01 ，等页面显示「引擎就绪」再操作，预热不计入统计。在 #01 点「实测本图」和「检测框」：青框计入统计区，橙框只计入全图。

也可以双击根目录的启动文件，两者共用同一个服务：

- [启动江岸智巡.command](启动江岸智巡.command)：默认打开综合看板 `/#0`。服务已在运行就直接开浏览器；缺构建产物时先自动运行 `npm run build`。
- [启动老师演示.command](启动老师演示.command)：同一个服务，从 `/#01` 开始。
- 本机装有提交材料包时，两个启动文件会改用材料包自带的 4620 服务。私有材料不随公开源码发布。

<details>
<summary>可选补检和校验</summary>

- 从 [Apple 模型库](https://developer.apple.com/machine-learning/models/) 下载 `YOLOv3FP16.mlmodel`（124207764 字节）放进 `models/`，用 `shasum -a 256 -c models/SHA256SUMS` 核对，再重新 `npm run build`。不放也能运行（见「SAIG 大模型与外部服务」里的降级说明）。
- 可用 `codesign --verify --verbose .runtime/ort/lib/libonnxruntime.1.22.0.dylib` 检查运行库签名。`models/v2.sha256` 里 ORT 的摘要是本机下载时记下的基线，不是官方独立签发的摘要。
- 启动、构建、推理都不会自动联网下载。
- 只想构建 #01 的独立离线版，见 [submission01/README.md](submission01/README.md)。

</details>

### ⅲ. 配置模型密钥

不配密钥也能运行：#09 退回规则解析，#10 退回模板。要用 SAIG，把 [.env.example](.env.example) 复制成 `.env` 填好（`.env` 不进 Git，密钥只在本机服务端读取，前端拿不到）。`SAIG_API_KEY`、`SAIG_BASE_URL`（只接受 https）、`SAIG_MODEL` 三项都填了才会调用 SAIG。

<details>
<summary>全部 21 个运行环境变量</summary>

| 变量 | 用途 | 出处 |
|---|---|---|
| `SAIG_API_KEY`、`SAIG_BASE_URL`、`SAIG_MODEL` | SAIG 文本模型（OpenAI 兼容 `/chat/completions`，只接受 https） | `native/saig.mjs` |
| `SAIG_TIMEOUT_MS`、`SAIG_CALL_LIMIT`、`SAIG_RETRY_MS` | 单次超时（默认 60 秒，超时不重试）、每次启动的调用上限（默认 100）、重试间隔；429 / 5xx / 网络错误最多重试 1 次 | `native/saig.mjs` |
| `RTDETR_ONNX`、`CLIP_VISION_ONNX`、`CLIP_TEXT_ONNX`、`CLIP_TOKENS_JSON`、`CLIP_TOKENIZER_JSON` | 换模型文件路径，默认 `models/`、`.runtime/` 下的文件 | `native/Plus.mm`、`native/prompts.mjs`、`server.mjs` |
| `DETECTOR_MLMODELC`、`YOLO_MLMODEL` | Core ML 补检模型路径 | `native/Vision.swift`、`server.mjs` |
| `PORT` | 服务端口，默认 4610 | `server.mjs` |
| `TEST_DB=1` | 用内存数据库，不写正式记录 | `server.mjs` |
| `WARMUP=0` | 启动时跳过模型预热 | `server.mjs` |
| `BUILD_DIR` | 前端产物目录，默认 `dist` | `build.mjs`、`server.mjs` |
| `WEB_ONLY=1` | 只打包网页，不编译原生推理进程 | `build.mjs` |
| `CLASSROOM=1`、`KIT_REPORT`、`TOKENS_FILE` | 很少用：记录改存 `.runtime/classroom.sqlite`；构建时嵌入首页实测报告的文件；单独运行 `native/prompts.mjs` 时词表的输出路径（默认 `.runtime/tokens.json`） | `server.mjs`、`build.mjs`、`native/prompts.mjs` |

录制评审视频（`scripts/video/`）另用 `DOUBAO_TTS_API`、`DOUBAO_TTS_API_KEY`、`DOUBAO_TTS_VOICE`、`DOUBAO_TTS_SPEED`，用于豆包语音合成配音，说明见 [scripts/video/README.md](scripts/video/README.md)。

</details>

密钥只放本地 `.env`；`.env` 和 `.env.*` 已写进 `.gitignore`，不进 Git；前端代码里没有密钥。`.env.example` 只有变量名，没有值。区域、阈值和点位存在浏览器 localStorage；#07、#09 的本机图库和外观嵌入存在浏览器 IndexedDB。#03、#04、#06、#07、#08、#09 的判定常数集中在 [web/tuning.mjs](web/tuning.mjs)，逐项注明出处。

### ⅳ. 停止与重置

- 在启动服务的终端按 Ctrl+C。服务只绑定 127.0.0.1，没有自启动项。
- 改了代码：先停服务，再 `npm run build`、`npm start`。#03 这一版同时改了 Swift、Objective-C++、词表和前端，只重新打包网页不够。
- 临时隔离：`TEST_DB=1 PORT=4621 npm start`，用内存库，不动正式记录。浏览器本地存储按端口隔离。
- 正式记录在 `.runtime/local.sqlite`（未加密，不要随代码分发）。服务启动时没有这个文件会新建空库。系统不会自动擦除旧记录；要从空库开始，先停服务，自行备份后再移走这个文件。
- 浏览器图库可以在页面里自行清空。规则改乱了，分析页有「恢复预设」，不会清空记录。

## 测试

| 命令 | 检查什么 |
|---|---|
| `npm test` | 规则单元测试（`tests/logic.test.mjs`），SAIG 解析校验、日报数字核对、外观嵌入比对（`tests/saig.test.mjs`，用模拟接口，不联网、不计费） |
| `npm run test:unified` | 旧链接归一、#01 相同像素重新导入与重算、复核、日报、后台分区 |
| `npm run test:tour` | 遍历十题 |
| `npm run test:ui` | 公开样本的流程回归 |
| `npm run test:replay` | 动态回放 |
| `npm run test:fall` | #03 内置序列、阈值、切题、人工复核证据 |
| `npm run test:fall:events -- test`（或 `fresh`） | #03 跨场景事件，需 `FALL_SET` 指向本机测试包 |
| `npm run test:fall:clock -- test`（或 `fresh`） | #03 按真实时钟计时 |

浏览器测试用本机 Chrome 和临时数据库，不改正式记录。最近结果：

- `npm test`：2026-12-19 运行，27 项全部通过（`tests/logic.test.mjs` 19 项、`tests/saig.test.mjs` 8 项）。
- SAIG 真实联调（2026-12-19，`qwen4-max`）：7 个查询句和 1 次日报，结果见上文 #09、#10；网关间歇返回 429 / 503，期间自动退回规则解析。
- 识别效果自测（2026-12-18，[逐题自测报告](docs/验收/逐项报告.md)）：**没有全部达标**。这是本机工程测试，不是导师验收。冻结后新增的独立 104 张 COCO 公开图上：

| 指标 | 结果 |
|---|---:|
| #01 全图人数平均绝对百分比误差（23 张多人图） | 22.38% |
| #01 单图误差 ≤10% | 6/23 |
| #02 三类目标框微平均 F1 | 75.28% |
| #06 普通刀类框召回 / 精确率 | 5/18 / 71.43% |
| #09 自定十个类别查询 Top-5 命中 | 10/10 |

- #03 合成序列测试（[fall03.md](docs/fall03.md)，文档 2026-12-19 提交）：test 回归 20/20、fresh 新增 8/8 在 15 秒内提示，正常组误报 0。这些都是同一生成工具做的虚构图，不能证明真实部署达标。

<details>
<summary>复现评测</summary>

- 缺公开样本时，经许可依次运行 `node eval/get-coco.mjs`、`node eval/holdout.mjs`、`node eval/controls.mjs`。只下载公开 CC BY 图片和标注，缓存在 `.runtime/bench/`，不进网页或交付包。
- 隔离库启动 `TEST_DB=1 PORT=4626 npm start`，预热后运行 `PORT=4626 node eval/coco.mjs rerun holdout`（或 `rerun test`），报告写到 `docs/验收/rerun-*.json`。`PORT=4626 node eval/additional.mjs` 重算动作对照和同类检索，会覆盖「补充实测.json」。请保留原始报告，不同版本不要复用原文件名。
- `TEST_PORT=4623 node tests/evidence.mjs` 生成每题 5 张合成图流程截图，不计识别成绩。

</details>

## 架构与目录

浏览器里的 React 前端（esbuild 打包到 `dist/`）把图片编码成 JPEG，POST 到本机服务 `server.mjs` 的 `/api/analyze`。服务把请求交给两个常驻原生进程：`.runtime/plus`（ONNX Runtime 跑 RT-DETR 和 CLIP）和 `.runtime/vision`（Apple Vision 人体框和姿态，可选 Core ML 补检），再由 `native/fuse.mjs` 做跨尺度去重。判定规则在前端 `web/logic.mjs`，查图索引和排序在 `web/search.mjs`。只有人工「提交复核」时才经 `/api/add` 写入 SQLite（`events`、`evidence` 两张表），状态变更走 `/api/update`，`/api/live` 用 SSE 推送引擎状态。前端不直连数据库。`/api/query`（#09 查询句）和 `/api/report`（#10 统计数字）由服务端经 `native/saig.mjs` 调 SAIG，只发文字。

```text
jiang-an/
├── server.mjs              # 回环 HTTP 服务、SQLite、SSE、/api/*
├── build.mjs               # 打包前端，编译原生推理进程
├── web/                    # React 前端：工作台、看板、日报、后台；logic.mjs 规则，tuning.mjs 判定常数，search.mjs 检索，vocab.mjs 检索词表，city.js Three.js 示意街区
├── native/                 # Plus.mm（ONNX Runtime）、Vision.swift（Apple Vision），fuse.mjs 去重，saig.mjs SAIG 文本接口，prompts.mjs CLIP 分词，fetch-models.mjs 下载模型
├── public/                 # 静态页、AI 合成演示图 art/、预计算回放 replay-ai.json
├── models/                 # 模型摘要清单（权重不进仓库）
├── tests/                  # 单元测试和浏览器流程测试
├── eval/                   # COCO 公开样本评测、回放生成脚本
├── submission01/           # #01 独立离线版源码
├── scripts/video/          # 评审视频录制脚本
└── docs/                   # 自测报告、复测记录、#03 说明、视频讲稿；readme/ 是本页配图和生成脚本
```

运行后生成的 `.runtime/`（模型运行库、原生进程、SQLite、评测缓存）和 `dist/` 都在 `.gitignore` 里。

## SAIG 大模型与外部服务

图像识别全部用本机模型，不调用任何云端识别接口；图片、裁剪和外观嵌入都不出这台电脑。SAIG 大模型只处理文字，用在两处，代码位置见[真实接入 API 声明](#真实接入-api-声明)：

| 用途 | 发给 SAIG 的内容 | 返回后怎么用 | 失败时 |
|---|---|---|---|
| #09 一句话查图 | 用户输入的查询句（≤200 字） | 服务端校验 JSON（时间、点位、类别、颜色绑定、英文提示词），本机 CLIP 编码提示词后检索 | 退回本地词表规则，页面标「规则解析」 |
| #10 值班日报叙述 | 当天统计：日期、条数、各状态和各类别条数、操作次数 | 服务端核对叙述里的每个数字，一致才显示 | 丢弃，改用模板，页面标「模板」 |

调用走 OpenAI 兼容的 `POST {SAIG_BASE_URL}/chat/completions`，`temperature` 为 0，密钥只在本机服务端读取。每个请求最多重试 1 次（超时不重试），每次启动有总调用上限，成功结果在服务运行期间缓存。

本机模型各自的用途和代码位置见声明表。ONNX Runtime 1.22.0 负责运行 RT-DETR 和 CLIP，都在 `.runtime/plus` 里；Apple Vision 和可选的 YOLOv3 在 `.runtime/vision` 里。

出错和降级：

- 没装可选 YOLO：#01 自动走 RT-DETR 密集切片，大图可能超过 1 秒。
- 本机引擎没就绪或排队过多：`/api/analyze` 直接报「本机引擎未就绪或繁忙」，不给替代结果。
- 证据不够时显示「动作待核」等待核状态，交人工，不自动处置。
- 线上版没有引擎，相关接口返回「需在 Mac 本机运行」（见下一节）。
- SAIG 未配置、超时、限流或返回不合格：#09 用规则解析，#10 用模板，页面写明来源，鼠标悬停可看原因。

默认关闭的能力：#08 提示默认关闭，开启状态不保存，只能在允许时段内手动开启（默认 18:00–20:00）；Apple YOLOv3 补检默认不装。

除上面两处 SAIG 文本调用，联网只发生在手动运行的脚本里：`node native/fetch-models.mjs` 从 Hugging Face 和 GitHub 下载模型和运行库；`eval/get-coco.mjs` 等评测脚本下载 COCO 公开图和标注。录评审视频时的配音调用豆包语音合成，只在 `scripts/video/` 里用，不属于产品功能。

## 线上演示版

https://jiangan-zhixun.netlify.app 是只读版：

- 形态：用 `WEB_ONLY=1 node build.mjs` 打出的网页（不编译原生推理进程），加一个只读的 `/api/*` 云函数。没有模型，没有数据库，不含密钥，不调用 SAIG。
- 能看：全部页面和界面；首页「实测报告」（读仓库里已发布的测试报告）；「动态回放」里 66 张 AI 合成样本的预计算推理结果（`public/replay-ai.json`），公开 COCO 部分为空。
- 不能做：实测本图、内置分镜分析、导入图片分析、图库建索引、#09 查询解析、#10 日报叙述、提交人工复核、确认 / 误报 / 处置。这些接口在线上返回 503 和提示：「线上演示版只含界面、实测报告和预计算回放；识别推理、提交复核和处置记录需在 Mac 本机运行」。
- 看板和日报没有记录，引擎状态显示 Apple Vision 未启用。
- 当前代码会在页面打开时先探测一次（`/api/analyze` 返回 503 即为线上版），然后禁用实测、导入、检索等按钮，状态栏和按钮上直接写「需在 Mac 本机运行」，日报叙述用模板。2026-12-19 核对时，线上前端还是接入 SAIG 和 CLIP 外观嵌入之前的构建：按钮没有预先禁用，点击后才弹出上面的提示，#07 页面也还是旧的「衣着色块」说明。重新部署后与当前代码一致。
- 要看完整流程（本机模型 + SAIG），请按「快速开始」在本机运行，或看各题演示视频。

## 安全、隐私与红线

- 密钥：SAIG 密钥（可选）和录视频用的豆包配音密钥只放本地 `.env`，已被 `.gitignore` 忽略，只由本机服务端读取；仓库、前端和线上版里都没有密钥值。
- 网络：服务只监听 127.0.0.1，并校验 Host 和 Origin，非本机请求返回 403；页面 CSP 只允许同源。无自启动、无 CDN。手机适配指浏览器窄屏，不向手机开放本机服务。
- 图片：只用合规授权的非监控静态图，不接视频。推理只发往本机，网页不托管图片。图片、裁剪和外观嵌入绝不发给 SAIG 或其他外部服务；SAIG 只收到 #09 查询句和 #10 统计数字。
- 不做人脸识别或身份比对。#07 只比 CLIP 外观嵌入，嵌入只存本机、不外传，页面写明「相似度不等于身份」。不按服装风格、民族或宗教标记风险。
- 不自动处置：所有提示都要值班人员确认、标误报或处置。
- 本地数据：提交复核后，截图和日志存入未加密的本地 SQLite；图库在浏览器 IndexedDB，可自行清空；localStorage 保存区域、阈值和点位。这是单机可信环境，不是多人权限系统，也不是防篡改审计。
- 演示数据：内置分镜和示例图都是 AI 合成，时间、面积、点位和区域是设定值。评测用的 COCO 公开图不随仓库分发。不用单图冒充持续时间，不把不同地点的照片拼成事件，不用同类物品冒充同一实例。
- 第三方权重、使用中产生的数据库和选手填报材料不进代码仓库。
- 本项目不涉及积分、支付或用户账号。

## 依赖与许可

- npm 运行依赖：react、react-dom 19.2.7（MIT），three 0.180.0（MIT），lucide-react 0.577.0（ISC），fflate 0.7.4（MIT），间接依赖 scheduler 0.27.0（MIT）。许可全文见 [第三方声明](docs/THIRD-PARTY-NOTICES.txt)。
- 开发依赖：esbuild、playwright-core（浏览器测试和录屏）、prettier。
- 模型：
  - [RT-DETR R18 ONNX](https://huggingface.co/onnx-community/rtdetr_r18vd)，[原模型卡](https://huggingface.co/PekingU/rtdetr_r18vd) 标示 Apache-2.0。
  - [CLIP ViT-B/32 量化](https://huggingface.co/Xenova/clip-vit-base-patch32)，标示 MIT。
  - [ONNX Runtime 1.22.0](https://github.com/microsoft/onnxruntime/releases/tag/v1.22.0)，MIT，附第三方声明。
  - Apple Vision 是 macOS 系统框架。[Apple 发布的 YOLOv3 FP16](https://developer.apple.com/machine-learning/models/) 的使用条款单独适用，没有确认权重再分发许可，所以仓库不带。
  - 没有训练新权重。
- 评测数据：[COCO 2017 验证集](https://cocodataset.org/dataset/termsofuse.htm) 的标注为 CC BY 4.0；照片只取官方元数据 license=4（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)），排除 iscrowd。标注经 [merve/coco 镜像](https://huggingface.co/datasets/merve/coco/tree/main/annotations) 取得。三份样本清单去重后 268 张，不上传第三方，不随仓库重发原图。
- 演示图片：`public/art/` 下的图由 ImageGen 生成，不含真实监控素材。
- README 配图（`docs/readme/`）用马善政楷书和思源黑体排字，两者都是 SIL OFL 1.1，字体文件不进仓库。
- 界面参考了用户指定项目的指挥中心布局，没有复制其业务源码。
- 本仓库没有单独的 LICENSE 文件。

## 已知限制

- **没有全部达标**（2026-12-18 [逐题自测报告](docs/验收/逐项报告.md)）：
  - #01 计数未达标，23 张多人图误差超过 10% 的有 17 张；不能外推到数百人的密集场景。
  - #02 部分满足；驶入召回、每小时误报、高速穿行都缺真值。
  - #03、#04 证据不足；#05 规则可运行，事件未验证。
  - #06 刀类召回未达标（5/18），手持小刀可能漏检，总体误报率未验证。
  - #07 四点位找回率未证实；#08 开关已实测，识别证据不足。
  - #09 自拟题通过，不替代导师盲测；#10 本机流程通过。
- 只在 Apple 芯片 macOS 上测过。
- 只处理静态图片，不接视频。#03–#05 需要同机位、等间隔、同一天、按文件名自然排序的照片；每批不超过 90 张，JPEG / PNG / WebP，每张不超过 25 MB，长边缩到 1600。遇到完全重复的像素或画幅差异过大会停止，保留导入前的结果。只检查一致性，不验证时间真伪。
- #01 过线统计至少要两张同机位图片；10 分钟趋势至少要三张、跨度不少于 30 秒，属于外推，不是实测。
- #02 的「高速」是画幅比例位移，不是真实车速。
- #09 每批不超过 32 张，只处理单日索引。SAIG 解析的类别、颜色、点位限于词表，词表外的描述靠 CLIP 提示词，准确度未系统评测；没配 SAIG 时只支持有限的颜色、衣物、物品、时间组合。
- #07 外观阈值只用 9 张合成分镜加 27 张干扰图标定；衣着相近的路人（如同样红衣黑包）会超过阈值，结果只是候选。
- 当前页面会话只临时保留最近一批导入（#08 除外），刷新后清除。
- 历史 v1 截图、旧 ZIP 和《模型与自测》含模拟结果，不作本版成绩。旧版演示记录已隔离，没有删除，也不进新版列表和日报。
- 线上版不能实测，前端也还不是最新构建，见「线上演示版」。

### 有意不做

以下几项是刻意不做，不是遗漏：

- **人脸识别和身份比对**：#07 只比 CLIP 外观嵌入，页面写明「相似度不等于身份」。
- **把图片发给云端**：识别全部用本机模型；SAIG 只收 #09 查询句和 #10 统计数字。
- **自动处置**：每条提示都要值班人员确认、标误报或处置。
- **按服装风格、民族或宗教标记风险**：#08 默认关闭，只能在允许时段内手动开启，开启状态不保存。
- **接视频流、监控画面**：只处理合规授权的静态图片。

## 鸣谢

- [马善政毛笔楷书 Ma Shan Zheng](https://github.com/googlefonts/mashanzheng)：本页题图和预览卡的标题用字，SIL Open Font License 1.1。
- [思源黑体 Noto Sans SC](https://github.com/notofonts/noto-cjk)：本页题图和预览卡的正文用字，SIL Open Font License 1.1。
- [RT-DETR](https://huggingface.co/PekingU/rtdetr_r18vd)、[CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32)、[ONNX Runtime](https://github.com/microsoft/onnxruntime) 和 macOS 的 Apple Vision：本机检测、图文对照和姿态。
- [COCO 2017](https://cocodataset.org/) 公开图片和标注：识别效果自测。
- SAIG 黑客松提供的大模型接口（qwen4-max）。
- React、three.js、lucide-react、fflate、esbuild、Playwright 等开源项目，见「依赖与许可」。

## 附录

<details>
<summary>前台和后台</summary>

- 统一工作台：从首页或任意题点顶部题号，或按 ← → 顺序切题；讲解单列出 31 项操作。旧的 teach / order 链接会自动归一，没有教学专属功能，也没有独立课堂服务。#01–#09 是 `/#01` 到 `/#09`，#10 综合看板是 `/#0`（`/#10` 也指向看板），日报是 `/#report`。
- 内置合成分镜、单图和本机导入共用一套推理和规则。分镜在首次打开时分析，#08 必须手动开启。#07、#09 可切换内置分镜和浏览器本机图库，没有本机图库时先看内置分镜。导入合成图片请勾选来源。
- 运行管理后台 `/admin.html#01`：按题号和来源核对证据、复核日志和实时引擎计数，默认显示本地记录。看板、日报和后台把本地数据和合成数据分开显示。看板选「AI 合成实测」后，会在本机分析 #01–#06 示例并加入满足规则的提示，不会自动处置；#07–#09 可手动送核。进程计数不是事件数。

</details>

<details>
<summary>五分钟演示</summary>

1. 打开首页看「实测报告」，可切换原版、复测、独立增补集。地图可拖动旋转、滚轮缩放、复位，或切换鸟瞰 / 平面。统计区记录本次服务的所有真实推理（含合成图实测，不含预热），不是事件数。
2. #01：导入获授权的图片，填写真实点位和时间（单图可不填时间）；全图核人数或绘制统计区，标定面积后看密度和四级阈值。未标定的面积和默认多边形只是可编辑的起始设置。导入时可选全图、当前规则、已保存规则或内置预设；重算本批只重新推理这一批文件。
3. #02 画步行区和禁行区。#03–#05 用同机位、等间隔的照片，逐张分析，可以取消。#04 图片够多时保留前后各五张。#06 看模型置信度和局部图，长条形状不等于命中。#08 默认关闭，值班人员要在指定时段手动保存开启，采集时段也要匹配。
4. #09 按点位分批加入图片，输入真实采集时间和间隔；可筛选时间和点位，选图导出 ZIP。#07 另导入参考图，尽量框选目标，按物品或人员外观检索，查看候选的时间顺序；四个点位手工设置。旧版本机图库缺外观嵌入时会在本机自动补建，系统不自动擦除。
5. 点「提交人工复核」后，在地图或列表核对截图：确认 → 已处置，或标误报、重开、补备注，另一个标签页会跟着更新。日报按当天新增和操作记录生成，可导出 CSV、打印。同一点位的图钉会合并，列表保留每条记录。

</details>

<details>
<summary>动态回放</summary>

启动后打开 `/#replay`，或从综合看板点「动态回放」。支持暂停、拖动、按来源或检出类别筛选、0.5–4 倍速和循环；系统开启「减少动态效果」时默认暂停。点地图、列表或曲线可暂停定位，点「本机复测本图」会重新调用检测引擎。

- 内置 66 张 AI 合成样本的推理记录，本机另可使用已准备好的 268 张 COCO 2017 公开图片。图片互相独立，三个累计指标是从当前筛选序列首张到游标的检出框之和，不是现场人数。地图轮换分配示意位置，不表示实际拍摄地。回放和复测不写入事件库或日报。
- 生成回放：先构建主项目，装好本机 Chrome，运行 `npm run replay:build` 更新合成图结果。已按「测试」一节准备好公开样本时，运行 `npm run replay:build -- --coco` 同时生成公开样本结果。两者都用临时内存数据库，不下载图片。生成后重新构建再启动，用 `npm run test:replay` 验证。
- 合成图推理摘要在 `public/replay-ai.json`。公开图只从 `.runtime/bench/images/` 读取，按摘要和 `.runtime/replay/coco.json` 校验，两者都不随源码分发。回放记录不作为验收成绩。

</details>

<details>
<summary>#03 持续倒地提示</summary>

在 `/#03` 的「分析素材」里可以切换滨江、广场、石巷、公园和四类正常场景，也可以直接导入等间隔静态图片。默认严格超过 10 秒、连续位置匹配才提示；相邻间隔大于 5 秒、人站起或失去证据就重新计时。单图只显示姿态。内置四张合成分镜每张间隔 4 秒，最后一张跨度 12 秒；选「短时对照」可检查刚好 10 秒不触发。请不要修改真实采集时标来触发提示。区域、阈值、时间只由操作员确认，模型只作提示。

算法、复现方式、误差和自测结果见 [docs/fall03.md](docs/fall03.md)。测试用的两个 4×4 合成图板是 [fall-a.png](public/art/fall-a.png) 和 [fall-b.png](public/art/fall-b.png)，由 ImageGen 生成。完整留出包和个人提交资料不在源码仓库。

</details>

### 文档索引

- [一页说明](docs/验收/一页说明.md)：运行环境、模型和素材许可、总体结论。
- [逐题自测报告](docs/验收/逐项报告.md)：数据、方法、逐题证据、继续验收还需要什么。
- [#03 说明](docs/fall03.md)：识别链路、结果口径、复现命令。
- [密集客流复测记录](docs/客流修正/客流复测.json)：该图没有人工真值，不能据此推断准确率。
- [运行截图说明](docs/验收/运行截图/说明.txt)：每题 5 张合成图流程截图，只作界面演示。
- 视频讲稿（录制时自动生成）：[#01](docs/视频讲稿/第01题-视频讲稿.md) · [#02](docs/视频讲稿/第02题-视频讲稿.md) · [#03](docs/视频讲稿/第03题-视频讲稿.md) · [#04](docs/视频讲稿/第04题-视频讲稿.md) · [#05](docs/视频讲稿/第05题-视频讲稿.md) · [#06](docs/视频讲稿/第06题-视频讲稿.md) · [#07](docs/视频讲稿/第07题-视频讲稿.md) · [#08](docs/视频讲稿/第08题-视频讲稿.md) · [#09](docs/视频讲稿/第09题-视频讲稿.md) · [#10](docs/视频讲稿/第10题-视频讲稿.md)。录制方法见 [scripts/video/README.md](scripts/video/README.md)。
- 早期课堂讲解材料：[说明](docs/倒序讲解/说明.md)、[讲解顺序](docs/倒序讲解/讲解顺序.md)、[五分钟串讲](docs/倒序讲解/五分钟串讲.md)。其中提到的 4618 端口现在不再使用，请用 4610；带 `?teach=1` 的旧链接会自动归一。

### 截图

![密集客流检测框和统计区域，AI 合成输入](docs/客流修正/近似框-标框.jpg)
