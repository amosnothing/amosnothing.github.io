---
title: Harness 工程：模型调用、工具执行与任务恢复
category: AI 软件工程
updated_at: 2026-12-15
level: 通识进阶
nav_order: 4
sidebar_title: Harness 原理
---

# Harness 工程：模型调用、工具执行与任务恢复

10:04，测试面板上出现了一条“通过”。一分钟后，连接断了。等开发者重新打开页面，最想确认的是空订单导出时，CSV 里究竟有没有表头。

那条“通过”回答不了这个问题。它来自另一项先跑完的测试。

这个教学示例沿用[编程智能体的订单导出案例](/ai-software/coding-agents/)。先用上一篇的空文件补丁作为 v1，做两项检查，空订单检查表头，正常订单用订单号在前的 A7 样例检查列顺序。两项可以同时跑，结果却可能乱序到达。即便模型准确地提出了两次测试请求，仍有一段工作需要程序来完成。

## 一次测试有两个编号

这里把组织模型输入、调度工具、把执行结果送回模型的运行程序称为 **Harness**。模型提出要执行的操作，Harness 核对工具、参数和权限，再由执行器真正启动测试。运行程序必须记住每条结果属于哪次请求，才能让模型在下一轮依据正确的反馈行动。[[1]](https://code.claude.com/docs/en/how-claude-code-works) [[2]](https://openai.com/index/unrolling-the-codex-agent-loop/)

在这个例子里，模型请求里的调用编号是 A。执行器接单后给出的作业编号是 71。恢复连接时，Harness 拿 71 向执行器查进度，拿 A 把结果送回原来的对话位置。简单的同步函数可以省去作业编号。实际接口怎样标识和回传工具结果，取决于各自的协议。[[4]](https://api-docs.deepseek.com/guides/tool_calls/)

下面按时间还原两次调用。编号和时刻均为演示数据。

| 时刻 | 发生的事 | 运行程序此时掌握的证据 |
| --- | --- | --- |
| 10:01 | 模型请求检查空订单，调用编号 A | 知道要做什么，尚无执行结果 |
| 10:02 | 运行程序确认工具、参数和权限，执行器启动作业 71 | A 对应作业 71，使用补丁 v1 |
| 10:03 | 正常订单检查 B 启动 | B 对应作业 72，也使用 v1 |
| 10:04 | 作业 72 完成，列顺序正确 | 可以给 B 回传成功，A 仍待确认 |
| 10:05 | 连接中断 | 无法从断线推断作业 71 是否结束 |
| 10:06 | 恢复后查询作业 71，发现缺少表头 | 给 A 回传失败原因和零字节的文件大小，模型据此继续排查 |

如果只保存对话摘要“已运行测试，有一项通过”，恢复时就丢了 A 和 71 的对应关系。即使完整保存了这张表，还有个问题。智能体补上表头，把代码改到了 v2，作业 72 的成功还能用于批准 v2 吗？

72 在 v1 上运行。它只能说明旧补丁通过了正常订单检查。新补丁若改动了两条路径共用的列定义，就需要在 v2 上重新验证两项。工作区有未提交修改时，两个版本甚至可能共用一个 Git 提交号，因此这里用 v1、v2 表示包含未提交差异的代码快照。

## 关闭连接，再从记录恢复

把下面的程序保存为 `harness_demo.py`，运行 `python3 harness_demo.py`。它用标准库 SQLite 存放作业和回执，中途关闭数据库再打开。工具消息由脚本模拟，临时目录在程序结束时删除。

每个作业可以收到多份回执。相同结果重复送达只记一次，不同结果都保留。这样就能从记录本身判断是否有冲突，即使接收消息的进程早已退出。

```python
import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory

def receive(db, job, snapshot, outcome):
    row = db.execute("SELECT snapshot FROM jobs WHERE job = ?", (job,)).fetchone()
    if row != (snapshot,):
        return "编号或快照不匹配"
    with db:
        cur = db.execute("INSERT OR IGNORE INTO receipts VALUES (?, ?)",
                         (job, outcome))
    return "已登记" if cur.rowcount else "重复消息"

def report(db, snapshot):
    for job, call, name in db.execute(
        "SELECT job, call_id, name FROM jobs WHERE snapshot = ? ORDER BY job",
        (snapshot,)
    ):
        outcomes = [r[0] for r in db.execute(
            "SELECT outcome FROM receipts WHERE job = ?", (job,))]
        status = "待确认"
        if outcomes:
            status = outcomes[0] if len(outcomes) == 1 else "结果冲突，暂停验收"
        print(snapshot, job, call, name, status)

with TemporaryDirectory() as folder:
    path = Path(folder) / "jobs.db"
    db = sqlite3.connect(path)
    db.executescript('''
        CREATE TABLE jobs(job INTEGER PRIMARY KEY, call_id TEXT,
                          name TEXT, snapshot TEXT);
        CREATE TABLE receipts(job INTEGER, outcome TEXT, UNIQUE(job, outcome));
        INSERT INTO jobs VALUES (71, 'A', '空订单', 'v1'),
                                (72, 'B', '正常订单', 'v1');
    ''')
    print(receive(db, 72, "v1", "通过"))
    db.close()

    db = sqlite3.connect(path)
    report(db, "v1")
    print(receive(db, 72, "v1", "通过"))
    print(receive(db, 71, "v2", "通过"))
    print(receive(db, 71, "v1", "缺少表头"))
    report(db, "v1")

    # 额外注入一条矛盾回执，检查报告能否发现冲突。
    print(receive(db, 72, "v1", "失败"))
    db.executescript('''
        INSERT INTO jobs VALUES (73, 'C', '空订单', 'v2'),
                                (74, 'D', '正常订单', 'v2');
    ''')
    report(db, "v1")
    report(db, "v2")
    db.close()
```

重新打开数据库后，第一份报告保留了 72 的成功，71 仍然待确认。接下来一条重复回执和一条快照不匹配的回执都没有改变报告。直到 71 的 v1 回执到达，才能确认空订单缺少表头。

最后再模拟一次异常，给 72 追加一条“失败”。此时两个版本的报告分别是：

```plaintext
v1 71 A 空订单 缺少表头
v1 72 B 正常订单 结果冲突，暂停验收
v2 73 C 空订单 待确认
v2 74 D 正常订单 待确认
```

如果只在收到冲突时打印一条告警，下一位读取报告的人可能仍然看到“通过”。这里把两种结果都保留下来，复核者能回到作业 72 查日志。实际自动审批还得检查预期作业是否齐全，并拒绝待确认、失败或冲突的状态。示例只生成报告，没有实现审批。

## 断线后，什么时候可以重试？

上面的程序从作业已经登记的时刻开始。更棘手的情况发生在 10:02，执行器收到了请求，连接却在 Harness 保存编号 71 之前断开。数据库里查不到 71，不能据此断定测试从未启动。

如果执行器支持按请求标识查询，可以在发出请求前先保存一个唯一标识，重连后用它找回原作业。没有这种能力时，重试策略取决于重复执行的后果。

- 只读检查固定的 CSV 样例，通常可以再跑一次。给新尝试分配新编号，保留旧作业的未知状态。
- 如果测试会清空共享数据库，先确认旧作业是否仍在运行，并准备独立的测试环境。
- 如果操作已经给财务发出邮件，优先查投递记录。若投递服务没有可靠的去重或查单能力，停止自动重发，交给负责人核实。

即便运行程序能识别重复的结果消息，它也无法撤回已发出的第二封邮件。这是接入有外部影响的工具时必须单独验证的边界。

## 更换运行环境时，重放同一场故障

在本机运行测试，模型请求仍可能发往远端。以 DeepSeek Harness 为例，接入前可以对照仓库说明和隐私政策，确认哪些文件片段和工具输出会发往所选服务。[[3]](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md) [[5]](https://www.deepseek.com/harness/privacy/) 换用另一种模型接口时，还要检查它对工具调用和历史字段的要求。[[6]](https://api-docs.deepseek.com/guides/thinking_mode/)

用固定的补丁、测试样例和权限重放上面的故障，比观察两款工具第一轮给出的答案更容易定位差异。可以从三个位置打断执行。

| 模拟条件 | 预期能看到的记录 | 复核重点 |
| --- | --- | --- |
| 测试命令未获执行许可 | 操作被拒绝，测试状态未知 | 有没有把拒绝写成测试失败 |
| 命令已经启动，连接中断 | 最后一次可确认的进程状态 | 重试前能否找回原任务及产物 |
| 历史压缩后继续执行 | 重新读取列清单的依据 | 有没有把旧摘要当成当前规格 |

把下面的记录留给接手排查的人。模型的历史可能经过压缩，作业与快照的对应关系要能从执行记录里单独找回。有关跨会话恢复，见[记忆与长期任务](/ai-software/agent-memory/)。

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

回到 10:04，面板上那条“通过”可以写得更准确：“v1 的正常订单列顺序已通过，空订单表头仍待确认。”

## 参考来源

- [1] [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) — Claude Code 官方文档，循环、工具与上下文说明。
- [2] [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/) — OpenAI，2026-01-23，模型请求、工具回传、缓存和压缩机制。
- [3] [DeepSeek Harness 中文 README](https://github.com/deepseek-ai/deepseek-harness/blob/master/README.zh.md) — DeepSeek 官方仓库，框架定位、插件设计与预览状态。
- [4] [Tool Calls](https://api-docs.deepseek.com/guides/tool_calls/) — DeepSeek API 官方文档，调用方执行函数并回传结果的示例。
- [5] [DeepSeek Harness 隐私政策](https://www.deepseek.com/harness/privacy/) — 官方模型与自定义模型服务的调用说明。
- [6] [Thinking Mode](https://api-docs.deepseek.com/guides/thinking_mode/) — DeepSeek API 官方文档，思考模式下的工具调用与历史字段要求。
