---
title: 研发技术
category: AI 软件工程
updated_at: 2026-12-15
level: 通识进阶
slug: development
sidebar_title: 研发技术
nav_order: 1
---

# 研发技术

第一次使用编程智能体，可以从[一次商品搜索修复](/ai-software/from-request-to-code/)开始。已经在项目中使用 AI，可以按遇到的问题选择文章。

| 你遇到的问题 | 推荐阅读 |
| --- | --- |
| 原型能跑了，离交付还差什么？ | [AI 编程方式的演进](/ai-software/agentic-engineering/) · [编程智能体与交付](/ai-software/coding-agents/) |
| 界面说正在测试，怎样确认工具真的运行了？ | [Harness 的执行循环](/ai-software/agent-harness/) · [截图、录像与操作验证](/ai-software/image-video-understanding/) |
| 仓库太大，应该让 AI 先看什么？ | [大型仓库定位](/ai-software/repository-understanding/) · [上下文工程](/ai-software/context-and-multi-agent/) |
| 任务中断或交给多个执行者，怎样避免丢失进度和覆盖改动？ | [记忆与长期任务](/ai-software/agent-memory/) · [并行开发与隔离](/ai-software/parallel-development/) |
| 如何把一句需求变成可验证的交付？ | [规格驱动开发实战](/ai-software/sdd-practice/) · [智能体评估](/ai-software/agent-evals/) |
| 暂停后恢复，怎样避免覆盖共享数据？ | [执行环境、快照与条件写入](/ai-software/execution-environments/) |
| 并行执行后，时间花在了哪里？ | [追踪记录与关键路径](/ai-software/agent-tracing/) |
| 模型便宜了，交付成本为什么还会上升？ | [模型路由、缓存与复核成本](/ai-software/model-routing/) |
| 想亲手搭建一个能改代码、跑测试的循环？ | [用 Python 模拟模型与工具往返](/ai-software/local-agent/) |
| 改了一条业务规则，怎样避免漏掉调用方？ | [代码组织、依赖方向与跨入口检查](/ai-software/codebase-design/) |
| 测试结束后配置变了，还能沿用原来的批准吗？ | [从本地助手到流水线的交付检查](/ai-software/delivery-workflow/) |

升级模型或更换工具时，可以选一个团队已经解决的故障，固定代码版本和验收样例，比较升级前后的实际产物、失败恢复和人工返工。各篇末尾的“技术演进与当前局限”提供了可复查的问题。

## 沿着一个问题读下去

**工具为什么没有执行？** 先从[工具调用与 MCP](/ai-knowledge-base/frontiers/tool-calling-and-mcp/)区分模型提出的请求和程序执行的动作。再读[编程智能体](/ai-software/coding-agents/)与[Harness 工程](/ai-software/agent-harness/)，跟踪同一份订单报表从空文件到有效表头的修复过程，最后检查测试消息是否属于当前补丁。

**AI 为什么引用了过期的规则？** 先了解[上下文窗口](/ai-knowledge-base/fundamentals/context-window/)能容纳什么，再跟着[会员价调查](/ai-software/repository-understanding/)追踪金额。下一篇[上下文工程](/ai-software/context-and-multi-agent/)加入旧工单和新草稿，练习判断哪份资料有权决定邮件应该显示的价格。

**想用一个小项目练习完整流程？** 从[本地执行循环](/ai-software/local-agent/)修好“满 100 元包邮”的临界值，接着在[仓库结构设计](/ai-software/codebase-design/)里把门槛调到 120 元，看看哪一个入口漏改了。最后用[交付检查](/ai-software/delivery-workflow/)判断配置更新后，哪些测试和审查仍然有效。三篇示例可以分别运行，均不需要模型账号。

**工具升级后要复查什么？** [第 51 周周报](/ai-weekly/2026-12-14/)分别记录了工作树隔离、写入前版本核对和沙箱快照的变化。可以把三条消息带回同一项练习。让两个任务从相同版本出发，暂停其中一个，另一个先更新共享清单。恢复后，检查暂停的任务能否发现清单已经变化。独立的代码目录、可恢复的进程和仍然有效的共享数据，需要分别验证。

## 本组文章
