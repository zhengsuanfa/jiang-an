// 江岸智巡 · 规则阈值集中配置
//
// 这里只放「规则层」的数值：模型（RT-DETR、CLIP、Apple Vision、YOLO）给出框、姿态和
// 图文相似度，规则层用下面的阈值把这些模型输出组合成提示。数值本身没有重新标定，
// 只是从原文件原样搬到这里，并注明来源，方便评审和后续统一标定。
//
// 来源说明（「手调」= 在合成教学分镜、对照组和公开样本上人工调整，结果见
// docs/验收/*.json 与 tests/fall-benchmark.mjs；CLIP 相似度均为未校准的余弦值，不是概率）：
//   #03 fall     原 web/fall.mjs:61-120（personEvidence 骨骼几何与语义差值），手调
//   #04 conflict 原 web/logic.mjs:196-202（conflict 语义差值），手调
//   #06 knife    原 web/logic.mjs:480-505（刀类框与易混物品对照），手调
//   #08 cover    原 web/logic.mjs:551-567（遮面、包裹判定），手调；包裹判定改为
//                人体检测框比例 + CLIP 区域/全图 parcel 语义后，新数值在本机合成分镜
//                public/art/plaza.png（#08 第 12-15 格）与 controls.png 对照格上核对
//   #07 appearance 外观嵌入余弦阈值，在合成图库（archive.png 九格）与本机图库
//                （street.png、props.png、plaza.png 分格作干扰项）上统一标定
//   #09 search   SAIG 解析后的 CLIP 图文门槛，标定方式同上

// #03 疑似倒地：Vision 人体骨骼几何（角度单位为度，距离按躯干长度归一）
export const fall = {
  seatOverlap: 0.3, // 座椅/手机框与人体局部的最小重叠
  objectScore: 0.4, // 参与判断的座椅、手机框最低置信度
  supineTilt: 32, // 躯干倾角低于此值视为平躺
  supineFootDrop: 0.9,
  verticalTilt: 57, // 躯干直立
  verticalFootDrop: 0.65,
  tuckedFootDrop: 0.85, // 正面蹲姿：髋部靠近膝盖与脚踝
  tuckedKneeDrop: 0.16,
  tuckedTilt: 40,
  foldedKnee: 85, // 膝关节屈曲
  foldedKneeDrop: 0.2,
  foldedFootDrop: 0.85,
  reachHandFoot: 0.7, // 手腕靠近脚踝（系鞋带）
  reachHandHigh: -0.6,
  bentTilt: 50, // 躯干前倾
  bentFootDrop: 0.8,
  bentHip: 110,
  cameraHandHigh: -0.32, // 手腕抬高（拍照）
  cameraKnee: 112,
  stretchedHip: 127, // 髋、膝伸展
  stretchedKnee: 113,
  wideRatio: 2.05, // 人体框宽高比（像素）视为横向
  restingMargin: 0.008, // 「卧在沙发/床上」语义需高出倒地语义
  edge: 0.012, // 人体框贴近图像边缘的判定
  downMin: 0.18, // 倒地语义最低相似度
  scoreClipped: 0.7, // 贴边人体框所需检测置信度
  scoreNormal: 0.5,
  clippedGap: -0.012,
  lyingRatio: 1.12, // 骨骼横向时的人体框宽高比下限
  lyingGap: -0.04, // 倒地语义与正常动作语义差值下限
  wideGap: -0.018,
  veryWideRatio: 2.8,
  veryWideGap: -0.038,
  diagonalRatio: 1.25,
  diagonalTilt: 45,
  diagonalGap: -0.013,
  // 正常动作的骨骼线索加分（叠加在 CLIP 相似度上）
  walkKnee: 137,
  walkHip: 128,
  walkCue: 0.043,
  sitCue: 0.034,
  sitTilt: 54,
  sitKneeDrop: 0.38,
  sitFootDrop: 0.85,
  sitWeakCue: 0.015,
  squatCue: 0.027,
  bendTilt: 58,
  bendCue: 0.046,
  photoGap: -0.025,
  photoCue: 0.029,
  labelMin: 0.18, // 正常动作标签最低分
  labelMargin: 0.005, // 第一名需领先第二名与倒地语义
}

// #04 疑似肢体冲突：fight 语义需高于拥抱、跳舞、表演等对照语义
export const conflict = {
  marginReach: 0.003, // Vision 骨骼显示手腕触及对方躯干时
  marginClose: 0.016, // 仅双人人体框相邻时
}

// #06 疑似刀具：刀类检测框与长面包、自拍杆、折扇、雨伞的 CLIP 对照
export const knife = {
  benignMargin: -0.045, // 全图语义明显偏向易混物品时，抑制刀类框
  visionLabel: 0.35, // Apple Vision 分类给出 knife 的最低值
  supportScore: 0.5, // 另一个高置信刀类框可作旁证
  supportContainment: 0.55,
  confusedScore: 0.85, // 低于此分且被雨伞/剪刀/球棒框包含时需语义支持
  confusedContainment: 0.75,
  confusedMargin: 0.025,
  strongScore: 0.6, // 高于此分不需语义支持
  weakMargin: -0.02,
}

// #08 遮面与包裹
export const cover = {
  maskMargin: 0.021, // fullMask 语义高于普通口罩、行走、跳舞
  maskConcept: 0.235,
  maskLabel: 0.35, // Apple Vision 分类 mask
  maskGap: 15, // 连续帧最大间隔（秒）
  parcelMargin: 0.018, // 全图 parcel 语义高于行走、行李箱、背包、遮面、口罩
  parcelRegionMargin: 0.012, // 人体裁剪区域上的 parcel 语义差值
  parcelRegionIoU: 0.72, // 区域语义与人体框的对应
  parcelHeight: 0.45, // 人体框高度占画面比例（近身、可辨认）
  parcelWidthRatio: 0.45, // 人体框像素宽高比下限：抱大件时人体框变宽
  rectArea: 0.32, // Apple Vision 矩形与人体框面积比（旁证，仅显示）
  rectDistance: 0.35,
}

// #07 跨点位外观比对：CLIP 裁剪嵌入余弦相似度（不是身份置信度）。合成图库以第 9 格（人员）、
// 第 1 格（物品）为查询，正例最低 0.797 / 0.883；27 张本机干扰图最高 0.769 / 0.734。
export const appearance = {
  threshold: 78, // 百分比；合成图库与本机图库统一使用同一个值
}

// #09 一句话查图（SAIG 解析后，本机 CLIP 图文核对）。在合成图库九格与 27 张本机干扰图上标定：
//   拉杆箱漏检时全图与「a rolling suitcase」相似度：正例 0.288-0.311，干扰最高 0.265
//   自由描述（躺地、戴面具）最佳匹配 0.276 / 0.314，次优干扰比最佳低 0.013 以上
export const search = {
  objectSim: 0.28, // 检测器漏检时，全图与物品短语的最低相似度
  promptSim: 0.27, // 只有自由描述条件（open）时的最低相似度
  promptBand: 0.012, // 自由描述时只保留与最佳匹配相差不超过此值的图片
  colorTop: 2, // 颜色对照：目标颜色排在前 2 即通过（CLIP 易混黑/灰、红/橙）
  colorScale: 100, // CLIP logit scale，用于颜色对照的 softmax
}
