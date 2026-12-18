# #01 大客流风险识别与预警 · 独立版

Apple 芯片 Mac、macOS 14+、Xcode Command Line Tools、Node.js 22、Chrome。在**新克隆**的仓库根目录操作，避免覆盖已有提交材料。

先阅读[模型来源与许可](../docs/验收/一页说明.md)。按主项目说明执行 `npm ci` 和 `node native/fetch-models.mjs`（会同时获取主项目依赖）。独立版运行只用 RT-DETR 和 ONNX Runtime，不需要 Apple YOLO 模型。随后在仓库根目录运行：

```sh
set -e
out="提交-密集版/01-大客流风险识别与预警/01-离线程序"
mkdir -p "$out/app" "$out/bin" "$out/src"
cp submission01/frames/frame*.png public/art/crowd.png public/wave.svg "$out/app/"
cp models/rt.onnx .runtime/ort/lib/libonnxruntime.1.22.0.dylib "$out/bin/"
cp -R .runtime/ort/include "$out/src/"
cp submission01/launch.command "$out/启动客流分析.command"
chmod +x "$out/启动客流分析.command"
node submission01/build.mjs
sh "$out/src/build.sh"
"$out/启动客流分析.command"
```

打开 [本机独立版](http://127.0.0.1:4631/)，按 Ctrl+C 停止。可切换四张合成分镜和「密集单图」，或导入获授权的非监控图片。密集场景需要分块推理，耗时可能超过一秒。模型输出为提示，须人工复核。

以上生成本机运行目录，不含选手信息或提交包。随附脚本中的报告、测评和截图生成步骤依赖额外测试样本与输出目录，不是启动所需步骤。
