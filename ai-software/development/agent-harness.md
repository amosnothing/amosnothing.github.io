---
title: Harness 工程：模型调用、工具执行与任务恢复
category: AI 软件工程
updated_at: 2026-12-15
level: 通识进阶
nav_order: 4
sidebar_title: Harness 原理
---

# Harness 工程：模型调用、工具执行与任务恢复

**核心摘要**：Harness 是组织模型、工具和任务状态的运行程序。一次修复通常包含多次请求；模型提出操作，工具实际执行，再将结果返回下一轮。

## 1. 导出故障中的模型与工具分工

以下是教学示例：空订单导出报错，要求保留表头、列名和顺序。工具需要找到实现、读取调用方、补测试、修改并检查产物，而不是只生成一段补丁。

Claude Code、Codex 和 DeepSeek Harness 都包含模型之外的运行程序，但不是同一产品。Claude Code 文档介绍工具与上下文组织，Codex 工程文章拆解了模型请求与工具回传，DeepSeek Harness 仓库介绍其插件化框架。[[1]](https://code.claude.com/docs/en/how-claude-code-works) [[2]](https://openai.com/index/unrolling-the-codex-agent-loop/) [[3]](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md)

| 部分 | 在示例中负责什么 | 可核对结果 |
| --- | --- | --- |
| 模型 | 依据当前材料生成文字或工具请求 | 请求的操作和参数 |
| Harness | 组织输入、调度工具、保存状态 | 调用记录、错误与停止原因 |
| 工具和环境 | 读取、编辑、编译和测试 | 实际差异、退出状态和文件 |

模型服务与执行环境不一定在同一位置，数据流和权限需要单独确认，不能只按界面名称判断。

## 2. 测试结果与执行任务的关联

接着[上一篇的导出案例](/ai-software/coding-agents/)。开发者先让智能体检查空订单导出，又让它检查正常订单的列顺序。两个测试独立运行。第一个任务还在准备数据，第二个已经结束。此时界面断线，恢复后只剩一条消息：“通过”。

如果按发出请求的先后顺序分配结果，团队就会误以为空订单已经通过。怎样避免这个误判？可以沿一条调用记录追踪请求、执行和回传。下表使用自定义的教学编号，实际接口的字段和事件顺序会有差异。

| 时刻 | 发生的事 | 运行程序此时掌握的证据 |
| --- | --- | --- |
| 10:01 | 模型请求检查空订单，调用编号 A | 知道要做什么，尚无执行结果 |
| 10:02 | 运行程序确认工具、参数和权限，执行器启动作业 71 | A 对应作业 71，使用补丁 v1 |
| 10:03 | 正常订单检查 B 启动 | B 对应作业 72，也使用 v1 |
| 10:04 | 作业 72 完成，列顺序正确 | 可以给 B 回传成功，A 仍待确认 |
| 10:05 | 连接中断 | 无法从断线推断作业 71 是否结束 |
| 10:06 | 恢复后查询作业 71，发现缺少表头 | 给 A 回传失败及实际文件首行，模型据此继续排查 |

在这个设计里，**调用编号**帮助模型服务辨认回复对应哪个请求，**作业编号**让运行程序能向执行器追查进度。一个在对话中使用，一个在执行环境中使用。简单的同步工具可能没有独立作业编号。DeepSeek 的工具调用示例展示了调用方执行函数并回传结果的过程。[[4]](https://api-docs.deepseek.com/guides/tool_calls/)

还有一个容易漏掉的维度。智能体根据 A 的失败修改代码，得到 v2。B 的成功记录仍然有用，但它描述的是 v1。要确认修复没有破坏正常导出，还要在 v2 上复查 B。若同一提交上有未提交改动，仅记录提交号不足以区分这两个版本，可以另存补丁或测试用的代码快照。

## 4. 断线恢复模拟

把下面的代码保存为 `harness_demo.py`，用 Python 3 运行。这里用字典模拟已经登记的任务和执行器发回的消息，不需要模型账号。先看正常订单的结果先到时，空订单会显示什么状态。

```python
# 作业编号 -> 调用编号、测试对象、代码快照
jobs = {71: ("A", "空订单", "v1"), 72: ("B", "正常订单", "v1")}
results = {}

def receive(job, snapshot, outcome):
    if job not in jobs or jobs[job][2] != snapshot:
        return "无法匹配，留待核查"
    if job in results:
        return "重复消息" if results[job] == outcome else "结果冲突，需核查"
    results[job] = outcome
    return "已登记"

def report(snapshot):
    return {case: results.get(job, "待确认")
            for job, (_, case, version) in jobs.items()
            if version == snapshot}

print(receive(72, "v1", "通过"))
print(report("v1"))
print(receive(72, "v1", "通过"))
print(receive(71, "v2", "通过"))
print(receive(71, "v1", "缺少表头"))
print(report("v1"))

jobs.update({73: ("C", "空订单", "v2"), 74: ("D", "正常订单", "v2")})
print(report("v2"))
```

第一次报告里，空订单待确认，正常订单通过。重复送达的 72 不会填进 71 的位置。标着 v2 的 71 也无法匹配。真正属于 71 的失败消息到达后，v1 的两个结果才齐全。切换到 v2，两个检查都回到待确认。

试着在最后加一行 `print(receive(72, "v1", "失败"))`。程序会提示冲突，但仍保留第一条结果。如果交付程序只读取报告，仍会看到“通过”。真实系统应把冲突状态一并保存，阻止自动批准，直到核对原始日志。这个小实验只演示结果关联，字典里的记录也无法跨进程重启保留。

### 原作业状态未知时的重试风险

先判断操作如果重复执行会发生什么。

- 只读检查固定的 CSV 样例，通常可以再跑一次。给新尝试分配新编号，保留旧作业的未知状态。
- 如果测试会清空共享数据库，先确认旧作业是否仍在运行，并准备独立的测试环境。
- 如果操作已经给财务发出邮件，优先查投递记录。若投递服务没有可靠的去重或查单能力时，停止自动重发，交给负责人核实。

即便运行程序能识别重复的结果消息，它也无法撤回已发出的第二封邮件。这是接入有外部影响的工具时必须单独验证的边界。

## 4. 工具配置对同一模型表现的影响

进入请求的代码、工具说明、错误反馈和历史状态都可能不同。模型没有因为你打开仓库就自动取得全部文件；需要实际读取，相关内容才可能进入输入。

| 设计点 | 影响什么 | 需要的取舍 |
| --- | --- | --- |
| 搜索和材料选择 | 是否取得调用方与有效约定 | 相关性、敏感资料与输入成本 |
| 工具结果表达 | 能否区分失败、无权限和空结果 | 结构明确且保留来源 |
| 历史压缩与状态保存 | 后续工作能否接续 | 压缩可能遗漏条件，原文需可再读取 |
| 权限与停止条件 | 请求能否安全执行 | 由环境落实，不只写在提示里 |

Codex 的公开说明涉及缓存和压缩，具体实现仍需按所用版本确认。[[2]](https://openai.com/index/unrolling-the-codex-agent-loop/) 缓存减少重复计算，摘要组织后续材料，二者都不是永久保存所有项目事实的保证。

## 5. 接入与使用中的工程边界

[项目规范](/ai-software/project-instructions/)交代稳定约定，[Skill](/ai-software/agent-skills/) 组织专项方法，[MCP](/ai-software/model-context-protocol/) 连接外部能力，[Hook](/ai-software/agent-hooks/) 按事件触发动作。它们解决的环节不同，不能因为都已配置就认为验证自动完成。

DeepSeek Harness 的公开仓库与隐私说明需配套阅读：选用哪个模型服务，也决定相应输入发往哪里。[[3]](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md) [[5]](https://www.deepseek.com/harness/privacy/) 更换服务不一定只改地址，工具调用编号、历史字段和结果格式可能有接口约定。[[6]](https://api-docs.deepseek.com/guides/thinking_mode/) 应按实际版本验证完整往返，不能套用未经确认的字段。

## 6. 可复用的故障检查单

```text
任务与预期：{{故障及兼容条件}}
本轮依据：{{实际读取的文件、版本和工单}}
工具：{{名称、调用编号、作业编号、脱敏参数和结果位置}}
恢复：{{代码快照、最后确认的状态、重复执行的后果}}
状态：建议／已请求／执行结束／已验收，分别记录。
失败：保留原始错误，不将无权限改写成无结果。
验收：检查真实补丁、当前测试输出和导出产物。
边界：{{允许路径、身份、预算、停止条件}}
```

这份清单用于排查工作链路，不是客户端配置。团队比较工具时固定仓库起点、输入、权限与验收，记录完成情况、费用、耗时和人工返工；不能只比较回答流畅度或模型名称。

## 7. 技术演进与当前局限

选型时可以把同一个故障交给两个运行环境，固定代码提交、输入样本和验收脚本，记录两者在哪一步开始出现差异。下面给出三种可在测试环境模拟的中断。

| 模拟条件 | 预期能看到的记录 | 复核重点 |
| --- | --- | --- |
| 测试命令未获执行许可 | 操作被拒绝，测试状态未知 | 有没有把拒绝写成测试失败 |
| 命令已经启动，连接中断 | 最后一次可确认的进程状态 | 重试前能否找回原任务及产物 |
| 历史压缩后继续执行 | 重新读取列清单的依据 | 有没有把旧摘要当成当前规格 |

换模型后如果第一轮输出正常，仍要检查工具回传、失败恢复和最终验收。记录客户端版本、模型标识与权限配置，才能在下一次升级时重放同一组检查。有关跨会话恢复，见[记忆与长期任务](/ai-software/agent-memory/)。

## 参考来源

- [1] [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) — Claude Code 官方文档，循环、工具与上下文说明。
- [2] [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/) — OpenAI，2026-01-23，模型请求、工具回传、缓存和压缩机制。
- [3] [DeepSeek Harness 中文 README](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md) — DeepSeek 官方仓库，框架定位、插件设计与预览状态。
- [4] [Tool Calls](https://api-docs.deepseek.com/guides/tool_calls/) — DeepSeek API 官方文档，调用方执行函数并回传结果的示例。
- [5] [DeepSeek Harness 隐私政策](https://www.deepseek.com/harness/privacy/) — 官方模型与自定义模型服务的调用说明。
- [6] [Thinking Mode](https://api-docs.deepseek.com/guides/thinking_mode/) — DeepSeek API 官方文档，思考模式下的工具调用与历史字段要求。
