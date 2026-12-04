---
title: 你说一句需求，AI 怎样改好代码：看懂 Codex 客户端与模型服务端的协作
category: AI 软件工程
created_at: 2026-11-27
updated_at: 2026-12-04
last_verified_at: 2026-11-27
tags:
  - Codex
  - 编程智能体
  - 客户端与服务端
level: 通识进阶
nav_order: 5
sidebar_title: 从需求到代码
---

# 你说一句需求，AI 怎样改好代码：看懂 Codex 客户端与模型服务端的协作

**核心摘要**：在常见的本地 Codex CLI 与远程模型场景中，客户端准备请求，模型生成候选操作，工具在环境中执行并返回结果。一次代码修改由多轮往返完成。

## 1. 从一句搜索需求拆出验收条件

以下是教学示例：用户要求“商品搜索忽略关键词首尾空格，保留原来的大小写匹配规则，并补测试”。需求包含目标变化、兼容要求与验证，不只是调用一个去空格函数。

如果纯空格输入应返回全部商品还是空结果尚无约定，需要查资料或确认，不能由模型擅自决定。流畅地复述需求，也不能证明已找到正确代码。

本文以 Codex CLI 公开机制解释职责；桌面、编辑器与云端任务的执行位置和设置可能不同。OpenAI 工程文章将模型与工具之间的调度称为智能体循环。[[1]](https://openai.com/index/unrolling-the-codex-agent-loop/)

## 2. 技术路线：三个职责怎样协作

| 职责 | 具体工作 | 在示例中要确认什么 |
| --- | --- | --- |
| 客户端及运行程序 | 组织说明、材料、工具定义与结果 | 请求中带入了哪个版本的代码 |
| 模型服务 | 根据输入生成文字或工具请求 | 操作是否对应目标与边界 |
| 工具执行环境 | 搜索、读取、编辑、运行检查 | 实际文件变化和测试结果 |

这些是职责，不一定对应三台机器。本地执行不意味着全部信息留在本地，远端模型仍需接收选入请求的材料；但也不能由此推断整仓库全部上传。

模型把输入转换为文本处理单位，再逐步生成后续内容。历史指令训练研究说明示范与反馈可改变输出倾向，不用于断言当前模型采用完整相同方案。[[2]](https://cdn.openai.com/papers/Training_language_models_to_follow_instructions_with_human_feedback.pdf) 执行时仍要依赖本项目的真实代码与约定。

## 3. 用搜索修复看一次完整流程

1. **读取约定**：客户端加载适用项目说明，继续搜索实现与调用方。AGENTS.md 的发现与组合有专门规则，普通文档不会仅因存在就自动获得同样作用。[[3]](https://learn.chatgpt.com/docs/agent-configuration/agents-md)
2. **准备请求**：携带目标、约束、已选代码、环境与工具定义。打开仓库不等于模型已经读取全部源码。
3. **提出调用**：模型返回搜索、读取或编辑的结构化请求，应用执行后回传对应编号与结果。调用与真实执行是不同环节。[[4]](https://developers.openai.com/api/docs/guides/function-calling)
4. **修改与反馈**：编辑工具应用最小补丁，测试进程检查首尾空格与大小写行为。失败输出进入下一轮，而非被完成说明覆盖。
5. **交付**：审查最终差异，说明真正运行的命令、产物和未验证项，必要时报告待决策问题。

工具名称、文件路径和顺序均为教学简化，不是某次网络请求的抓包记录。一次任务也可能包含多项调用，不能从界面文字推断所有内部计算。

## 4. 长任务的材料与权限

上下文压缩减少后续输入长度，可能遗漏细节，不能视为无损归档。[[5]](https://developers.openai.com/api/docs/guides/compaction) 搜索规则、纯空格行为和未通过的用例应保留可读取依据，不能只留“已处理搜索问题”。

提示缓存复用重复前缀的计算，改善的是处理效率，不是永久记住项目，也不是验证代码正确。[[6]](https://developers.openai.com/api/docs/guides/prompt-caching) 两者的具体启用条件需按实际客户端与服务确认。

沙箱限制文件和网络访问，审批决定某些操作何时需要批准；真实限制取决于配置和入口。[[7]](https://learn.chatgpt.com/docs/sandboxing) 项目说明中的“不要修改其他项目”不能替代执行层权限。

## 5. 可复用的修复任务模板

```text
目标：{{触发输入}} 应得到 {{预期结果}}。
保留：{{已有大小写规则、接口或其他兼容约定}}。
待确认：{{纯空格等缺少规则的输入}}。
资料：{{实现、调用方、测试和规范路径}}。
操作：先核对依据并复现，再做最小修改。
验证：{{真实测试命令}}，覆盖目标输入、正常路径和兼容要求。
交付：实际差异、命令结果、缺失材料与未验证范围。
```

## 6. 人工验收：回到可观察行为

检查有首尾空格与去掉空格后的结果一致，无首尾空格的输入保持原行为，大小写与纯空格遵循已确认约定。若补丁顺手将全部关键词转小写，就可能超出授权变化。

核对“建议修改、请求编辑、文件已改、测试通过”四种状态，不将一个状态当成另一个。失败、未安装依赖和未执行测试应如实报告。更多模型与运行程序分工见 [Harness 工作原理](/ai-software/agent-harness/)。

## 参考来源

- [1] [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/) — Michael Bolin，OpenAI 工程文章，2026-01-23；支持客户端、模型推理、请求构建与流式交互的公开机制，具体实现以该文时间范围为限。
- [2] [Training language models to follow instructions with human feedback](https://cdn.openai.com/papers/Training_language_models_to_follow_instructions_with_human_feedback.pdf) — Long Ouyang 等，2022 年研究论文；支持指令训练与人类反馈训练的历史方法，不用于断言当前模型的完整训练方式。
- [3] [Custom instructions with AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md) — OpenAI 官方文档；支持 Codex 发现和组合项目说明的机制。
- [4] [Function calling](https://developers.openai.com/api/docs/guides/function-calling) — OpenAI API 官方文档；支持工具定义、模型调用请求、应用执行和结果关联。
- [5] [Compaction](https://developers.openai.com/api/docs/guides/compaction) — OpenAI API 官方文档；支持长交互中的上下文压缩，不代表任意客户端采用相同配置。
- [6] [Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) — OpenAI API 官方文档；支持相同输入前缀的计算复用。
- [7] [Sandbox](https://learn.chatgpt.com/docs/sandboxing) — OpenAI 官方文档；支持沙箱与审批的职责区分，实际权限以运行环境为准。
