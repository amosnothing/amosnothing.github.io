---
title: 编程智能体：从代码补全到持续交付协作
category: AI 软件工程
updated_at: 2026-12-15
level: 通识进阶
nav_order: 3
sidebar_title: 编程智能体
---

# 编程智能体：从代码补全到持续交付协作

财务要的是一张有两列、零行数据的报表。编程智能体交付了一个零字节的文件。

这份补丁很容易通过审查。在这个教学示例里，导出程序原先用第一笔订单的字段生成 CSV 表头，遇到空列表就会抛出越界异常。智能体在取第一项之前加了个判断，列表为空就返回空字符串。下载恢复了，财务的导入程序却找不到第一行的“订单号”和“金额”。

把光标停在越界的那一行，代码补全也可能给出同样的判断。要看出编程智能体能多做什么，可以把这份失败的导入结果交还给它，观察它下一步选择检查什么。

## 从一条错误消息到下一次工具调用

“缺少表头”把调查范围从下载接口缩小到了文件内容。假设智能体有权读仓库、改导出函数、运行本地测试。它可以先查导入程序，发现旧系统按位置读列，第一列认作订单号，第二列认作金额。再查财务确认过的样例，发现空报表也要保留这两列。

现在有两个看起来都合理的改法。改动最小的办法是为空列表单独补一行表头，保留有订单时的旧逻辑。另一种办法是让所有订单共用同一份列定义。后者改动了原本正常的路径，需要多给一个理由。

这个理由藏在旧代码的 `list(rows[0])` 里。它把上游构造字典时的字段顺序当成了财务要求的列顺序。只要样例恰好先写订单号，两种实现生成的文件就一模一样。

**把同一笔订单的两个字段交换位置，再导出一次。** 订单的内容没变，财务读到的两列也应该不变。这次检查能区分两个方案，再下载十次空报表都做不到。

上面的推演展示了编程智能体如何在授权范围内选择工具，读取执行结果，再决定下一步。这个反复往返的过程常称为**智能体循环**（Agent Loop）。负责把请求交给工具、把结果送回模型的运行程序叫作 [Harness](/ai-software/agent-harness/)。[[1]](https://openai.com/index/unrolling-the-codex-agent-loop/)

## 用同一笔订单检验两种补丁

把下面的代码保存为 `orders.py`，用 Python 3.7 或更高版本运行 `python3 orders.py`。第一种策略保留最初的空文件补丁，作为对照。`csv.DictWriter` 按 `fieldnames` 指定的顺序写列，读回文件后就能看到每个值落在哪个位置。[[2]](https://docs.python.org/3/library/csv.html#csv.DictWriter)

```python
import csv
from io import StringIO

def export(rows, strategy):
    if not rows and strategy == "空文件":
        return ""
    columns = ["订单号", "金额"]
    if rows and strategy != "统一列定义":
        columns = list(rows[0])
    output = StringIO(newline="")
    writer = csv.DictWriter(output, fieldnames=columns)
    writer.writeheader()
    writer.writerows(rows)
    return output.getvalue()

# 预期按财务提供的样例单独填写，不从导出函数读取列定义。
cases = [
    ("零笔", [], [["订单号", "金额"]]),
    ("订单号在前", [{"订单号": "A7", "金额": "12.00"}],
     [["订单号", "金额"], ["A7", "12.00"]]),
    ("金额在前", [{"金额": "12.00", "订单号": "A7"}],
     [["订单号", "金额"], ["A7", "12.00"]]),
]
for strategy in ("空文件", "只修空表", "统一列定义"):
    for label, rows, expected in cases:
        data = export(rows, strategy)
        actual = list(csv.reader(StringIO(data, newline="")))
        print(strategy, label, actual == expected, actual)
```

| 导出策略 | 零笔订单 | A7 订单号在前 | A7 金额在前 |
| --- | --- | --- | --- |
| 空文件 | 缺少表头 | 通过 | 列顺序颠倒 |
| 只修空表 | 通过 | 通过 | 列顺序颠倒 |
| 统一列定义 | 通过 | 通过 | 通过 |

看“只修空表”的最后一次输出，第一行是 `金额,订单号`，第二行是 `12.00,A7`。用表格软件打开，标题和值一一对应，肉眼很难发现问题。按位置读取的旧程序却会把 `12.00` 当作订单号。这个差异解释了为什么验收时要读一遍下游代码。

这里的预期值来自独立的财务样例。如果测试也用 `list(rows[0])` 生成预期表头，它就会跟着实现一起换列。即使把三种输入全部跑完，错误也会藏在一片通过记录里。

实验验证了内存中的 CSV 读写，不能证明文件经过下载接口后仍能导入财务软件。若报表允许用户选列，固定写死两列又会引入新问题。此时应该从导出请求或已保存的模板取得列顺序。

## 哪些决定可以交给智能体

在固定格式的前提下，智能体已有依据统一列定义。如果调查中发现还有一个在用的导入程序要求金额在前，继续尝试不同的列顺序也解决不了冲突。此时最有用的交付物是两个调用位置、各自接受的文件样例，以及需要负责人决定的问题：分开提供两套模板，还是协调升级导入程序？

把这条决策边界写进委托，智能体就有了停止条件。下面这份任务单还把修改权限和发布权限分开，适合交给后台执行的任务。

```text
下游使用者与目标：{{谁会用结果完成什么操作}}
兼容依据：{{获确认的样例、规范版本或调用方}}
可执行范围：{{只读调查、允许改动的模块、可用测试环境、是否允许发布}}
复现：{{失败输入、成功对照、可观察的差异}}
计划改变时记录：{{哪条新证据否定了原猜测，下一步检查什么}}
停止条件：{{规则冲突、权限缺失、重复失败且无新证据}}
交付：{{提交与差异、实际产物、运行结果、未验证范围}}
```

## 合并之前，先确认样例属于哪个版本

假设智能体从版本 A 开始，完成时主分支 B 已经增加“税率”列。旧版本的两列测试仍然能通过，补丁也可能顺利合并。此时要取出 B 对应的列定义，重新检查空订单和正常订单的实际文件。

跨会话的进度记录可以保留复现条件。[[3]](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) 例如，“版本 A，A7 的金额字段在前时，导出首列为金额”就比“已排查导出问题”更容易复核。

有些团队将规划、生成和评估拆给不同的执行者。Anthropic 的应用构建实验展示了这种组织方式。[[4]](https://www.anthropic.com/research/harness-design-long-running-apps) 在导出任务里，可以让评估者直接用对应版本的财务样例核对实际文件。若它只读实现者的总结，错误假设很容易被原样传过去。

比较两种工作方式时，保留相同的基线、样例和权限，分别记录发现了哪些缺陷、花了多少人工复核时间、哪些问题直到集成后才暴露。这个任务如果一次本地检查就能覆盖，额外的交接成本也值得计入。

下一篇[Harness 工程](/ai-software/agent-harness/)沿用订单导出故障，转到程序内部，看看一次测试请求如何被执行、关联和恢复。后台任务并行改动时，也可以查阅[并行开发与隔离](/ai-software/parallel-development/)。

## 参考来源

- [1] [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/) — OpenAI，模型与工具的执行循环。
- [2] [csv.DictWriter](https://docs.python.org/3/library/csv.html#csv.DictWriter) — Python 标准库，字段顺序与表头。
- [3] [Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) — Anthropic，2025-11-26。
- [4] [Harness design for long-running application development](https://www.anthropic.com/research/harness-design-long-running-apps) — Anthropic，2026-03-24。
