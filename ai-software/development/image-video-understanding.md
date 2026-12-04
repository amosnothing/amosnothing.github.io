---
title: AI 是如何识别图片与视频的：从像素到软件工程中的视觉理解
category: AI 软件工程
updated_at: 2026-12-04
level: 通识进阶
nav_order: 4
sidebar_title: 图片与视频理解
---

# AI 是如何识别图片与视频的：从像素到软件工程中的视觉理解

**核心摘要**：视觉模型把画面转换为数值特征，再完成文字识别、定位或问答。视频还涉及时间采样；界面现象需结合日志和程序状态验证。

## 1. 工程痛点：截图能说明现象，不能单独给出根因

以下是教学示例：订单为空，点击导出后错误提示一闪而过。团队有截图和操作录像，想整理复现步骤并定位异常。

先明确任务输出。读错误码需要字符准确，找按钮需要坐标，整理录像需要事件顺序与时间位置。一个自然语言描述不能同时证明这三类结果。多模态基本概念见[通识文章](/ai-knowledge-base/frontiers/multimodality/)。

## 2. 从画面到结果的技术路线

图片解码后可表示为高度、宽度和通道组成的数值数组。卷积网络学习局部特征并逐层组合；ViT 则将图像分块、映射为数值并加入位置信息。两种是公开路线，不说明某产品内部必然采用哪一种。[[1]](https://cs231n.github.io/convolutional-networks/) [[2]](https://arxiv.org/abs/2010.11929)

例如 224 × 224 图像按 16 × 16 分块，会得到 196 块。这是原始 ViT 思路的教学算例；额外标记、裁剪和特征合并都会影响实际长度，图像块也不等于完整物体。

图文匹配与生成回答也不同：CLIP 的配对训练支持相似度比较，视觉指令训练则探索将视觉特征连接到语言生成。匹配分数本身不是一段答案。[[3]](https://proceedings.mlr.press/v139/radford21a.html) [[4]](https://arxiv.org/abs/2304.08485)

| 输入路线 | 适合什么 | 验收边界与成本 |
| --- | --- | --- |
| 清晰截图与局部裁剪 | 文字、区域与布局 | 检查缩放、坐标及小字；先脱敏 |
| 关键短视频 | 操作顺序和短暂异常 | 核对采样、原始时间轴及音轨 |
| 原始日志或结构化数据 | 错误码、请求与执行状态 | 信息更易精确核查，但不能代替布局证据 |

## 3. 视频为什么会漏掉瞬间

视频比图片多了时间关系。TimeSformer 研究了空间与时间注意力，Video-LLaVA 探索图像视频表示与语言连接；这些都是限定的研究实现。[[5]](https://proceedings.mlr.press/v139/bertasius21a.html) [[6]](https://aclanthology.org/2024.emnlp-main.342/) Qwen2.5-VL 报告讨论动态分辨率、采样与时间编码，也不能代替目标产品的实际配置。[[7]](https://arxiv.org/abs/2502.13923)

假设只在第 0、1、2 秒抽帧，提示却出现在 0.3～0.5 秒，输入就可能没有异常画面。这是教学采样示例，不是某产品的默认行为。生成再完整的解释，也不能补回未进入处理的证据。

只传画面帧不会自动获得旁白。片段相对时间与原始视频时间也需对应；事件先后不能单独证明因果关系。

## 4. 可落地的排障步骤与模板

先保留原图与视频，标注环境和实际时间；围绕异常提供短片段，再逐项核对文字、区域和顺序。最后将视觉观察与接口响应、日志、复现结果对齐。

```text
材料：{{脱敏截图或录像位置}}，原视频时间范围 {{起止}}。
任务：整理直接可见的界面事实及复现步骤。
输出：可辨认文字、所在区域、事件时间、无法判断项。
限制：不补写看不清的错误码，不仅凭画面认定后端根因。
核查：为每项观察给出原图位置或录像时间。
```

需要驱动点击时，另行说明坐标属于原图还是缩放窗口，并检查滚动与布局变化。不能让一个未经核验的坐标直接触发敏感操作。

## 5. 人工验收与失败场景

视觉描述可能生成画面中不存在的对象，相关研究称为对象幻觉。[[8]](https://aclanthology.org/D18-1437/) 对排障回答应区分可观察事实、待验证推断和无法判断项，而非只看语句是否自然。

建立人工核验样本，覆盖空页面、小字、遮挡、相似按钮、快速提示和无异常画面。读错误码检查字符，定位控件检查坐标，找异常记录漏报误报，找事件记录时间偏差；同时统计无法判断和耗时。

截图适合补充界面证据，录像适合补充过程。是否修复成功仍要回到需求、程序状态和真实测试，不能以视觉摘要替代这些结果。

## 参考来源

- [1] [Convolutional Neural Networks](https://cs231n.github.io/convolutional-networks/) — 斯坦福 CS231n 课程讲义；图像数值表示、卷积特征与训练机制。
- [2] [An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale](https://arxiv.org/abs/2010.11929) — Alexey Dosovitskiy 等，ICLR 2021，预印本首发于 2020；参见第 3 节及图 1，图像分块、位置编码与 ViT。
- [3] [Learning Transferable Visual Models From Natural Language Supervision](https://proceedings.mlr.press/v139/radford21a.html) — Alec Radford 等，ICML 2021，PMLR 139:8748–8763；CLIP 的图文对比学习与零样本迁移。
- [4] [Visual Instruction Tuning](https://arxiv.org/abs/2304.08485) — Haotian Liu 等，NeurIPS 2023；LLaVA 的视觉与语言连接、视觉指令训练。
- [5] [Is Space-Time Attention All You Need for Video Understanding?](https://proceedings.mlr.press/v139/bertasius21a.html) — Gedas Bertasius、Heng Wang、Lorenzo Torresani，ICML 2021，PMLR 139:813–824；TimeSformer 的时空注意力。
- [6] [Video-LLaVA: Learning United Visual Representation by Alignment Before Projection](https://aclanthology.org/2024.emnlp-main.342/) — Bin Lin 等，EMNLP 2024，5971–5984；图像与视频表示对齐。
- [7] [Qwen2.5-VL Technical Report](https://arxiv.org/abs/2502.13923) — Qwen 团队，2025 年技术报告，arXiv:2502.13923；参见第 2.1 节，动态分辨率、帧率及时间编码。
- [8] [Object Hallucination in Image Captioning](https://aclanthology.org/D18-1437/) — Anna Rohrbach 等，EMNLP 2018，4035–4045；对象幻觉、语言先验与评价局限。
