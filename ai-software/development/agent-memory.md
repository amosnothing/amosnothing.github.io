---
title: 智能体的长期任务管理：记忆、检查点与恢复
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 7
sidebar_title: 记忆与长期任务
---

# 智能体的长期任务管理：记忆、检查点与恢复

> **核心摘要**：智能体说“上次已经做完”，你可以追问它依据的是哪次提交、哪份产物、哪条检查。长任务能否继续，取决于新会话能否重建当前状态，并识别已经过期的结论。

## 1. 缩略图迁移中断后的重复处理

教学示例：团队把旧相册的缩略图迁移到新目录。第一天处理完编号 1 至 100 的图片，又写出了 101 号文件，进程在登记结果前中断。第二天，聊天摘要写着“已完成第一批，可以继续”。

从 101 开始可能覆盖已生成的文件，从 102 开始可能漏掉一个损坏的文件。即便逐字保留前一天的对话，进程退出前最后一次写入是否完整，也要检查实际产物才能知道。

## 2. 任务记忆与执行状态的区别

把“它忘了”拆开，会得到几种完全不同的故障。上次已经登记了 100，却没有把记录交给新会话，应该查读取路径。只写了 101 文件、尚未登记，应该核对执行现场。记录已经过期，却仍被当成当前结论使用，应该查版本和失效条件。延长一次对话能保留的文字，只能解决其中一部分问题。

| 机制 | 在迁移任务中的用途 | 失效方式 |
| --- | --- | --- |
| 当前上下文 | 本轮能看到的规则、源码和检查结果 | 条件没有被选入本轮输入 |
| 压缩摘要 | 用较短的记录保留目标、决定和未完成项 [[1]](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) | 遗漏“写出后还要校验”这样的限定 |
| 提示缓存 | 在满足条件时复用相同输入前缀的计算 [[2]](https://openai.com/index/unrolling-the-codex-agent-loop/) | 即使命中，也不会主动读取磁盘上的新文件 |
| 持久化记录 | 由程序保存进度、产物和版本，下一次再读取 [[3]](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) | 记录落后于文件，或仍指向旧版规则 |

项目的长期约定可以放进[项目指令](/ai-software/project-instructions/)。本次迁移的游标和失败列表应随任务单独保存。把临时进度写成所有会话都遵守的规则，下一个相册就可能跳过前 100 张。

## 3. 设计一个可恢复的检查点

本例规定每张缩略图的长边为 320 像素。先冻结输入清单，记录源文件摘要、转换规则版本与目标路径。写入临时文件后解码验证尺寸，确认成功再发布到目标路径，最后登记完成。文件发布与登记之间仍可能中断，因此恢复时要核对两边。

| 恢复时看到的状态 | 下一步 |
| --- | --- |
| 有成功记录，目标文件缺失 | 标记待修复，检查文件是否被移动 |
| 有文件，没有记录 | 核对来源和转换版本，重新解码。依据充分才补登记 |
| 文件能打开，来源无法确认 | 保留原件，在独立路径重新生成并比较 |
| 规则从 320 改成 640 | 将旧结果标为旧版本，按新规格确定重跑范围 |

对于 101 号文件，如果只能确认尺寸，仍无法证明它来自正确的原图。可以用同版本工具和相同配置生成对照，只有在输出确定时才适合直接比较文件摘要。对会产生随机元数据的编码器，应另行核对像素和来源。

## 4. 对照实验：恢复条件与待处理文件清单

先猜一下，如果任务在写出 101 后中断，重启时应该重写几个文件？把下面的代码保存为 `resume.py`，用 Python 3 运行。它在临时目录中用短文本代替可重复生成的缩略图，只验证文件和登记记录的关系。实验不会读取你的相册。

```python
from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3

def recover(root, size):
    with sqlite3.connect(root / "state.db") as db:
        db.execute("CREATE TABLE IF NOT EXISTS done "
                   "(item INTEGER, size INTEGER, PRIMARY KEY(item, size))")
        for item in [100, 101, 102]:
            target = root / f"{item}-{size}.txt"
            expected = f"source={item},size={size}".encode()
            key = (item, size)
            recorded = db.execute(
                "SELECT 1 FROM done WHERE item=? AND size=?", key
            ).fetchone()
            if target.exists():
                if target.read_bytes() != expected:
                    print(item, "内容不符，保留现场")
                    continue
                if recorded:
                    print(item, "已核对，跳过")
                    continue
                print(item, "只补登记")
            elif recorded:
                print(item, "有记录却缺文件，待核查")
                continue
            else:
                print(item, "新建并登记")
                target.write_bytes(expected)
            db.execute("INSERT INTO done VALUES (?, ?)", key)
    db.close()

with TemporaryDirectory() as directory:
    root = Path(directory)
    # 模拟中断现场，100 已完成，101 刚写出，102 尚未开始。
    with sqlite3.connect(root / "state.db") as db:
        db.execute("CREATE TABLE done (item INTEGER, size INTEGER, "
                   "PRIMARY KEY(item, size))")
        db.execute("INSERT INTO done VALUES (100, 320)")
    db.close()
    for item in [100, 101]:
        (root / f"{item}-320.txt").write_bytes(f"source={item},size=320".encode())

    recover(root, 320)
    recover(root, 320)
    (root / "101-320.txt").write_bytes(b"wrong source")
    recover(root, 320)
    recover(root, 640)
```

| 调用 | 100 | 101 | 102 |
| --- | --- | --- | --- |
| 第一次恢复 | 跳过 | 只补登记 | 新建并登记 |
| 原样恢复 | 跳过 | 跳过 | 跳过 |
| 人为损坏 101 后 | 跳过 | 保留现场 | 跳过 |
| 切换到 640 | 新建并登记 | 新建并登记 | 新建并登记 |

注意第三次调用。数据库里 101 仍有一条完成记录，程序先读了文件才决定能不能跳过。如果把判断顺序改成“查到记录就返回”，第二次调用看起来仍然正确，第三次却发现不了损坏。

再做一个小改动。在最后一次调用前加一行 `(root / "100-320.txt").rename(root / "moved.txt")`，然后再执行一次 `recover(root, 320)`。100 号会被列为待核查，程序不会擅自生成另一份文件。

这里把编号当成不会变化的输入标识，假设只有一个进程运行。真实系统中，用户可能用同一个编号替换了原图。应把源内容摘要和转换工具版本也纳入检查点，保留上一次核对发现的异常。数据库事务只能覆盖这里的登记操作，无法一并撤销磁盘写入。若有多个执行者，还需协调对同一目标的写入权。

### 向智能体传递恢复结果

第三次调用结束后，好的交接说明可以很短。

> 320 版的 100 和 102 已核对。101 的内容和预期不符，旧记录仍在，原文件已保留。下一步核对输入快照，确认来源后再决定如何修复。暂不把整批标为完成。

这段摘要给出了重新调查的入口。下一次会话仍要读取实际记录。若只留下“上次成功生成了三项”，后续工作就会丢失最新一次核查发现的问题。

## 5. 可复用的恢复记录

```text
任务和输入快照：{{任务编号、输入清单位置与摘要}}
执行条件：{{代码提交、工具版本、转换参数}}
完成依据：{{逐项记录位置和验收规则}}
异常项：{{已写未登记、失败、需人工确认的编号}}
恢复第一步：{{只读核查命令及预期结果}}
禁止重复的操作：{{外部通知、收费请求等}}
下一步：{{允许继续的范围与停止条件}}
```

交接时让新会话先只读核查 100、101 和 102 号，再说明准备处理哪些项。抽样可以帮助判断中断位置，最终验收仍要按输入清单逐项对账。将同一份记录再恢复一次，检查已完成项目是否被重复处理。

## 6. 技术演进与当前局限

更长的窗口能保留更多调查过程，持久化记忆也可能把已经撤销的决定带回新任务。给可复用的结论附上来源、适用范围和失效条件。出现新旧规则冲突时，回到已批准的规格，暂停受影响的写入。

若中断的是发送邮件，磁盘上没有文件可查。需要用请求标识查询发送服务的记录。服务既不支持查单也不支持重复请求去重时，应把结果记为未知，交给负责人核实。自动重试可能让收件人收到两封邮件。

## 参考来源

- [1] [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) — Anthropic 对压缩、笔记和按需检索的讨论。
- [2] [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/) — OpenAI 对请求构造与缓存的工程说明。
- [3] [Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) — Anthropic 长任务中的进度记录和分阶段验证。
