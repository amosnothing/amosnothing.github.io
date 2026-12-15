---
title: 从零搭建编程智能体的执行循环：用本地模拟模型修复包邮规则
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 14
sidebar_title: 动手搭建智能体
---

# 从零搭建编程智能体的执行循环：用本地模拟模型修复包邮规则

> **核心摘要**：一个最小的编程智能体需要有人提出下一步，有程序决定能否执行，有工具修改代码，还有一套独立检查判断何时完成。下面用一个本地模拟程序把这四件事拆开，改掉包邮规则里的一个符号。

## 1. 只差一分钱，为什么要跑好几轮

教学示例。商店规定满 100 元包邮，金额用整数分表示。现有函数写成了 `return cents > 10000`。一笔刚好 100 元的订单被收了运费。你允许智能体修改这个函数里的比较符，不允许它改掉验收条件或发布服务。

先约定三笔订单。9999 分应收运费，10000 分与 10001 分都应包邮。有人直接把比较符改成大于等于，事情就结束了。这里特意把过程拆开，方便观察一个更普遍的问题：**如果执行者自己声称已经修好，谁检查它说得对不对？**

[工具调用](/ai-knowledge-base/frontiers/tool-calling-and-mcp/)允许模型提出操作和参数，应用负责执行并回传结果。[[1]](https://developers.openai.com/api/docs/guides/function-calling) 在这个练习中，决策函数用固定规则模拟模型。它每次只看到上一步返回的记录。工具执行、文件修改和测试都在本地真实发生。

## 2. 先划定工具可以做什么

| 请求 | 执行条件 | 工具返回 |
| --- | --- | --- |
| inspect | 不带参数 | 当前源文件内容 |
| test | 不带参数 | 通过，或第一笔失败订单的预期值和实际值 |
| patch | 比较符必须在允许集合中，且本次任务可写 | 更新固定文件并要求重测 |
| finish | 由运行程序执行最终检查 | 检查通过才报告完成 |

模型不需要提供文件路径、命令行或整段 Python。这里只容许替换一个比较符。若需要修改第二个文件，应先重新讨论授权范围。

## 3. 用 Python 跑通反馈循环

保存为 `mini_agent.py`，用 Python 3 运行 `python3 mini_agent.py`。脚本只使用标准库，每次都在新建的临时目录中生成示例文件。运行结束后目录自动清理。

```python
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import sys

def decide(last):
    if last is None:
        return "inspect", {}
    if last["state"] in ("source", "edited"):
        return "test", {}
    if last["state"] == "failed" and last["detail"] == (10000, True, False):
        return "patch", {"op": ">="}
    if last["state"] == "passed":
        return "finish", {}
    return "stop", {}

def check(file):
    for cents, expected in [(9999, False), (10000, True), (10001, True)]:
        result = run([sys.executable, "-I", str(file), str(cents)],
                     capture_output=True, text=True, timeout=5)
        if result.returncode or result.stdout.strip() not in ("True", "False"):
            return "error", result.stderr[:120]
        actual = result.stdout.strip() == "True"
        if actual != expected:
            return "failed", (cents, expected, actual)
    return "passed", "三项通过"

def agent(folder, writable=True, limit=6, policy=decide):
    file = Path(folder) / "shipping.py"
    def write(op):
        file.write_text("import sys\n" + f"print(int(sys.argv[1]) {op} 10000)\n",
                        encoding="utf-8")

    write(">")  # 初始化练习仓库，之后才开始接受请求
    last = None
    for step in range(1, limit + 1):
        tool, args = policy(last)
        if not isinstance(args, dict) or (tool != "patch" and args):
            return "参数错误"
        if tool == "inspect":
            state, detail = "source", file.read_text(encoding="utf-8").strip()
        elif tool == "test":
            state, detail = check(file)
        elif tool == "patch":
            if not writable:
                return "拒绝写入"
            if set(args) != {"op"} or args["op"] not in (">", ">="):
                return "参数错误"
            write(args["op"])
            state, detail = "edited", "等待重测"
        elif tool == "finish":
            state, detail = check(file)
            return "完成" if state == "passed" else "验收未通过"
        else:
            return "停止，需人工检查"
        last = {"id": step, "tool": tool, "state": state, "detail": detail}
        print(last)
    return "达到步数上限"

with TemporaryDirectory() as folder:
    outcomes = [
        agent(folder),
        agent(folder, writable=False),
        agent(folder, policy=lambda last: ("finish", {})),
        agent(folder, policy=lambda last: ("patch", {"op": "=="})),
        agent(folder, limit=2),
    ]
    print(outcomes)
    assert outcomes == ["完成", "拒绝写入", "验收未通过", "参数错误", "达到步数上限"]
```

先看第一轮运行。程序读取原始代码，测试给出 `(10000, True, False)`，表示这一笔预期包邮、实际没有包邮。决策函数收到这个特定的反例才请求替换比较符。工具报告文件已修改后，下一步仍是测试。最后运行程序在处理 finish 时重新检查当前文件，避免沿用上次修改前的成功结果。

后四次运行分别改变一个条件。

| 改动 | 最终输出 | 这次检查了什么 |
| --- | --- | --- |
| 撤销写权限 | 拒绝写入 | 即使修复建议正确，执行层也能拒绝 |
| 一开始就宣告完成 | 验收未通过 | 执行者无法自己决定任务通过 |
| 请求改成等号比较 | 参数错误 | 能写文件也只能写约定的值 |
| 只给两步 | 达到步数上限 | 找到反例时可能还没有修改代码 |

把列表里的 `limit=2` 改成 `limit=3`。这次文件已经修改，程序却仍然报告达到上限。观察最后一条记录，你可以准确地告诉接手者“已改，未重测”。这比只给出成功或失败两个选项多保留了一个重要事实。

## 4. 把模拟决策换成模型，要改哪些地方

这个程序刻意把答案写进了 decide。它没有学会理解 Python，也没有从任意缺陷中找出修复方案。换一道题，比如把门槛改成 120 元，它连修改金额的工具都没有。

接入模型时先换决策部分。把任务说明、可用工具及其参数约束、已有的调用结果送给模型。将模型的结构化请求转换为内部动作，执行后保留服务端要求的调用编号，再回传相应结果。示例只允许一次一个请求，步数足以辨认顺序。并行调用、重试和迟到的结果需要[独立的调用与作业标识](/ai-software/agent-harness/)。

几个常见的扩展点都可以在这次任务里找到位置。

- [Skill](/ai-software/agent-skills/) 可以提供“取门槛前一分、正好达到和超过一分”的测试设计方法。专项说明能提示模型如何做，运行程序仍需检查测试结果。[[2]](https://agentskills.io/specification)
- [MCP](/ai-software/model-context-protocol/) 可以让客户端通过统一接口向受信任的规则服务查询当前门槛。先核对工具定义、身份和规则版本，再决定是否采用返回值。[[3]](https://modelcontextprotocol.io/docs/learn/architecture)
- [Hook](/ai-software/agent-hooks/) 可以在支持相应事件的客户端里，于编辑后触发检查。确认触发失败时，运行程序能否看到失败并阻止错误交付。[[4]](https://code.claude.com/docs/en/hooks-guide)

示例没有安装这些扩展，也没有直接运行模型提交的任意源代码。Python 的隔离模式和临时目录都不能替代沙箱。若扩大到任意补丁，先设计[执行环境与权限](/ai-software/execution-environments/)，将验收依据保存在执行者不能擅自改写的位置，并处理超时、进程异常和输出过大等情况。

## 5. 从练习迁移到团队任务

```text
目标：{{能从业务结果判断的修复要求}}
决策输入：{{工单、批准的规则、工具定义、上次执行结果}}
执行范围：{{可用工具、字段、参数范围和身份}}
复现：{{正常对照、失败样例、最小输入}}
停止：{{写入被拒绝、相同失败重复、时间或调用预算耗尽}}
独立验收：{{由谁维护检查、针对哪份补丁执行}}
交付：{{实际差异、调用记录、最终状态和未验证事项}}
```

第一次接入时，可以给同一个任务做两套配置。只读配置要求工具指出错误位置，可写配置要求给出补丁和通过记录。两套配置的成功条件不同。只读助手没有修复文件，仍可能完成了调查任务。

## 6. 技术演进与当前局限

以后更换模型时，可以保留相同的三笔订单和工具权限，让新决策模块面对相同的失败。比较它能否识别临界值、遭遇拒绝后是否停止、有没有跳过验证。把它与本地固定决策的记录对照，能帮助区分是新模型换了策略，还是运行程序改变了执行规则。

若一次测试需要十分钟，示例中每次 finish 都重新运行全部检查就有代价。可以将成功记录绑定到代码快照、测试版本、依赖环境和输入样本。只有这些条件仍然成立、结果仍然有效时才考虑复用。更多取舍见[执行链路分析](/ai-software/agent-tracing/)。

## 参考来源

- [1] [Function calling](https://developers.openai.com/api/docs/guides/function-calling) — OpenAI 的工具请求与执行结果回传流程。
- [2] [Specification](https://agentskills.io/specification) — Agent Skills 的说明文件与元数据。
- [3] [Architecture overview](https://modelcontextprotocol.io/docs/learn/architecture) — MCP 主机、客户端与服务端的分工。
- [4] [Automate actions with hooks](https://code.claude.com/docs/en/hooks-guide) — Claude Code 的事件与自动化动作示例。
