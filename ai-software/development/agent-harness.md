---
title: CC、Codex、DeepSeek Harness 是怎么和模型配合干活的
category: AI 软件工程
updated_at: 2026-12-04
level: 通识进阶
nav_order: 3
sidebar_title: Harness 原理
---

# CC、Codex、DeepSeek Harness 是怎么和模型配合干活的

**核心摘要**：Harness 是组织模型、工具和任务状态的运行程序。一次修复通常包含多次请求；模型提出操作，工具实际执行，再将结果返回下一轮。

## 1. 从一个导出故障看职责

以下是教学示例：空订单导出报错，要求保留表头、列名和顺序。工具需要找到实现、读取调用方、补测试、修改并检查产物，而不是只生成一段补丁。

Claude Code、Codex 和 DeepSeek Harness 都包含模型之外的运行程序，但不是同一产品。Claude Code 文档介绍工具与上下文组织，Codex 工程文章拆解了模型请求与工具回传，DeepSeek Harness 仓库介绍其插件化框架。[[1]](https://code.claude.com/docs/en/how-claude-code-works) [[2]](https://openai.com/index/unrolling-the-codex-agent-loop/) [[3]](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md)

| 部分 | 在示例中负责什么 | 可核对结果 |
| --- | --- | --- |
| 模型 | 依据当前材料生成文字或工具请求 | 请求的操作和参数 |
| Harness | 组织输入、调度工具、保存状态 | 调用记录、错误与停止原因 |
| 工具和环境 | 读取、编辑、编译和测试 | 实际差异、退出状态和文件 |

模型服务与执行环境不一定在同一位置，数据流和权限需要单独确认，不能只按界面名称判断。

## 2. 核心循环：请求、执行、回传

可以把循环分为六轮，顺序经过教学简化，不是某次产品的完整运行记录：

1. 用户给出故障、预期和边界，Harness 带上项目说明与工具定义请求模型。
2. 模型请求搜索导出入口，工具返回路径与匹配内容。
3. 模型请求读取实现、调用方与已有测试，相关内容进入后续输入。
4. 模型提出回归测试和补丁，编辑工具应用修改。
5. 工具运行空订单和正常订单测试，返回实际结果；失败则继续定位。
6. 系统审查差异并展示交付，或报告缺材料、失败及未完成项。

这段往返称为智能体循环。函数执行由调用方提供，而非仅凭模型输出文字完成。DeepSeek 的工具调用文档也明确区分调用请求与外部执行。[[4]](https://api-docs.deepseek.com/guides/tool_calls/)

因此，“准备运行测试”“发出调用”和“进程结束且通过”是不同状态。停止循环也不等于任务成功，可能是取消、失败或达到预算。

## 3. 同一个模型，为什么工具表现不同

进入请求的代码、工具说明、错误反馈和历史状态都可能不同。模型没有因为你打开仓库就自动取得全部文件；需要实际读取，相关内容才可能进入输入。

| 设计点 | 影响什么 | 需要的取舍 |
| --- | --- | --- |
| 搜索和材料选择 | 是否取得调用方与有效约定 | 相关性、敏感资料与输入成本 |
| 工具结果表达 | 能否区分失败、无权限和空结果 | 结构明确且保留来源 |
| 历史压缩与状态保存 | 后续工作能否接续 | 压缩可能遗漏条件，原文需可再读取 |
| 权限与停止条件 | 请求能否安全执行 | 由环境落实，不只写在提示里 |

Codex 的公开说明涉及缓存和压缩，具体实现仍需按所用版本确认。[[2]](https://openai.com/index/unrolling-the-codex-agent-loop/) 缓存减少重复计算，摘要组织后续材料，二者都不是永久保存所有项目事实的保证。

## 4. 接入与使用中的工程边界

项目规范交代稳定约定，Skill 组织专项方法，MCP 连接外部能力，Hook 按事件触发动作。它们解决的环节不同，不能因为都已配置就认为验证自动完成。

DeepSeek Harness 的公开仓库与隐私说明需配套阅读：选用哪个模型服务，也决定相应输入发往哪里。[[3]](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md) [[5]](https://www.deepseek.com/harness/privacy/) 更换服务不一定只改地址，工具调用编号、历史字段和结果格式可能有接口约定。[[6]](https://api-docs.deepseek.com/guides/thinking_mode/) 应按实际版本验证完整往返，不能套用未经确认的字段。

## 5. 可复用的故障检查单

```text
任务与预期：{{故障及兼容条件}}
本轮依据：{{实际读取的文件、版本和工单}}
工具：{{名称、调用参数和结果位置}}
状态：建议／已请求／执行结束／已验收，分别记录。
失败：保留原始错误，不将无权限改写成无结果。
验收：检查真实补丁、当前测试输出和导出产物。
边界：{{允许路径、身份、预算、停止条件}}
```

这份清单用于排查工作链路，不是客户端配置。团队比较工具时固定仓库起点、输入、权限与验收，记录完成情况、费用、耗时和人工返工；不能只比较回答流畅度或模型名称。

## 参考来源

- [1] [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) — Claude Code 官方文档，循环、工具与上下文说明。
- [2] [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/) — OpenAI，2026-01-23，模型请求、工具回传、缓存和压缩机制。
- [3] [DeepSeek Harness 中文 README](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md) — DeepSeek 官方仓库，框架定位、插件设计与预览状态。
- [4] [Tool Calls](https://api-docs.deepseek.com/guides/tool_calls/) — DeepSeek API 官方文档，调用方执行函数并回传结果的示例。
- [5] [DeepSeek Harness 隐私政策](https://www.deepseek.com/harness/privacy/) — 官方模型与自定义模型服务的调用说明。
- [6] [Thinking Mode](https://api-docs.deepseek.com/guides/thinking_mode/) — DeepSeek API 官方文档，思考模式下的工具调用与历史字段要求。
