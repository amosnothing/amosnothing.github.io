---
title: 上下文工程与多智能体：材料组织与协作边界
category: AI 软件工程
updated_at: 2026-12-04
level: 通识进阶
nav_order: 2
sidebar_title: 上下文与协作
---

# 上下文工程与多智能体：材料组织与协作边界

> **核心摘要**：上下文工程准备当前任务的材料，多智能体协作拆分职责。只有任务可独立推进、交接证据清楚时，并行才可能值得采用。

## 1. 范式与适用条件

上下文工程关注任务要求、代码、规范和工具结果怎样进入当前输入。资料需要相关、有效且可追溯，不是整库复制。[[1]](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) 多智能体协作则用多个执行单元承担调查、实现或审查，最后仍需集成与验收。

可以把交接材料类比为项目会议的资料包。但这个类比只解释信息组织，不说明模型会像人一样阅读，也不保证材料中的条件完整保留。

以下是教学构造：团队修复空订单导出故障，并独立检查接口兼容性。实现单元读取代码并补测试，审查单元依据原始需求只读检查列名、顺序与异常路径。

## 2. 先确定能否拆分，再增加执行单元

| 任务形态 | 建议组织 | 主要成本 |
| --- | --- | --- |
| 单文件小修复 | 一个执行单元完成并验证 | 无需额外交接 |
| 不同模块的独立调查 | 可并行收集证据 | 需要统一问题与输出格式 |
| 实现与独立审查 | 实现者写入，审查者只读 | 需保留原始要求及真实差异 |
| 多方改同一文件 | 先串行或划分所有权 | 合并冲突和相互覆盖可能抵消收益 |

若查询缺陷或文档需要 MCP，连接协议只提供能力交换；实际取得的内容才成为材料，协议不会自动完成业务判断。[[2]](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture)

## 3. 公开实践能支持到哪里

Anthropic 的 Research 系统采用协调与并行调研，给出了信息研究任务的经验；不能把它的收益直接外推为编程任务收益。[[3]](https://www.anthropic.com/research/multi-agent-research-system) 共享代码库的编译器实验则讨论任务拆分、测试和并行上限，属于探索性工程证据。[[4]](https://www.anthropic.com/research/building-c-compiler)

对导出修复，真正的独立审查应拿原始列定义和实际文件核对，而不是只读实现者写的“已经兼容”。多个模型重复同一错误前提，不等于独立验证。

## 4. 可复用的交接单

```text
目标：{{原始要求与验收条件}}
当前依据：{{代码路径、版本、有效规范}}
已完成：{{实际差异与产物位置}}
已验证：{{命令、退出状态、输入和结果}}
待确认：{{未解决问题与缺失证据}}
职责：{{可写范围或只读审查范围}}
禁止：覆盖其他任务改动、将推测记成事实。
回传：发现、触发条件、证据和建议下一步。
```

对同一任务保存稳定的事实清单，每次交接更新实际状态；不要只传“已修好”。压缩说明后仍保留列定义、失败输入和未通过的测试。

## 5. 落地步骤与验收

先让单个执行单元完成小任务，形成耗时和质量基线。确有瓶颈后加入一个独立调查或审查职责，明确文件所有权、权限与停止条件。

集成时复核差异，重新运行相关测试并检查产物；不能拼接各自的成功说明就当作整体通过。模型服务、工具调用和日志存储的数据去向也应记录，不向每个单元分发全部敏感资料。

同时比较总时间、调用费用、冲突处理和人工复核。若交接丢失条件或审查没有新增有效发现，应简化结构，而不是继续增加执行单元数量。

## 参考来源

- [1] [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) — Anthropic，2025-09-29。
- [2] [Architecture overview](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture) — Model Context Protocol 官方文档，2026-07-28 版本。
- [3] [How we built our multi-agent research system](https://www.anthropic.com/research/multi-agent-research-system) — Anthropic，2025-06-13。
- [4] [Building a C compiler with a team of parallel Claudes](https://www.anthropic.com/research/building-c-compiler) — Anthropic，2026-02-05。
