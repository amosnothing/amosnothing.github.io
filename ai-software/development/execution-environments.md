---
title: 智能体从沙箱快照恢复后，为什么会覆盖队友的修改？
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 11
sidebar_title: 执行环境与恢复
---

# 智能体从沙箱快照恢复后，为什么会覆盖队友的修改？

> **核心摘要**：恢复一台执行任务的机器，通常只能找回快照包含的状态。机器暂停期间，队友可能已经改了共享清单，外部服务也可能已经完成请求。恢复后的第一步是核对变化，再决定能否继续写入。

## 1. 昨天打过的勾，今天怎么消失了

教学示例。两个编程智能体一起迁移相册。甲检查第 101 张图的尺寸，乙核对来源。两人各有一个工作目录，共用一份验收清单。

| 时刻 | 甲的本地状态 | 共享清单 |
| --- | --- | --- |
| 09:00 | 读入第 7 版，两项都未完成 | 第 7 版，两项都未完成 |
| 09:05 | 尺寸验证通过，准备保存时暂停 | 第 7 版，两项都未完成 |
| 09:10 | 仍暂停 | 乙保存第 8 版，来源已核对 |
| 10:00 | 从快照恢复，内存里还是第 7 版 | 第 8 版，来源已核对 |

如果甲把本地清单整份写回，系统可能显示“保存成功”，乙打过的勾却消失了。数据库没有宕机，Git 也没有冲突。这类故障叫作**丢失更新**。问题在于写入时没有检查甲作决定时看到的那份数据是否仍然有效。

## 2. 工作目录、沙箱和快照分别隔离了什么

先画清执行环境的边界。假设云端运行器给每个任务启动一个容器，里面有仓库副本，另有一个挂载进来的共享目录。清单由外部服务保存。此时至少有四处状态值得检查。

| 位置 | 能从哪里查证 | 恢复时要确认什么 |
| --- | --- | --- |
| 代码工作区 | 提交号、工作区差异、未跟踪文件 | 上次的补丁和未提交测试是否还在 |
| 执行进程 | 作业编号、启动时间、进程状态 | 进程从暂停点继续，还是由新进程重跑 |
| 挂载目录 | 挂载来源、目标路径、读写模式 | 恢复后连到原来的共享数据，还是另一份副本 |
| 外部服务 | 任务编号、服务端记录和资源版本 | 哪些操作已完成，期间谁更新过同一资源 |

[Git 工作树](/ai-software/parallel-development/)可以把工作文件和暂存区分开，但多个工作树仍共享仓库的部分状态。[[1]](https://git-scm.com/docs/git-worktree) 沙箱通过执行环境的配置限制程序能访问哪些路径、网络和工具。即使两个任务各有容器，若它们都能写入同一个宿主机目录，文件仍然可能相互覆盖。Docker 的绑定挂载就是一个具体例子。[[2]](https://docs.docker.com/engine/storage/bind-mounts/)

有些平台只保存磁盘内容，有些还能恢复进程内存。查询平台说明时，分别找出快照覆盖的磁盘、挂载和内存范围。即使内存完整恢复，甲也只是重新拿到了当时的第 7 版。除非外部服务参与了同一次协调恢复，否则不能假定它也倒回了 09:05。

## 3. 亲手复现一次保存成功却丢数据的故障

把下面的代码保存为 `resume_write.py`，用 Python 3 运行。两个连接共享一个临时 SQLite 文件。用暂停前读出的元组模拟甲保留的旧状态，再按上表顺序执行。这个实验不需要容器，也不创建真实云端快照。

```python
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

def read(db):
    return db.execute("SELECT rev, size_ok, source_ok FROM checks WHERE id=101").fetchone()

def trial(path, guarded):
    with closing(sqlite3.connect(path)) as a, closing(sqlite3.connect(path)) as b:
        with a:
            a.execute("CREATE TABLE checks(id INTEGER PRIMARY KEY, rev, size_ok, source_ok)")
            a.execute("INSERT INTO checks VALUES(101, 7, 0, 0)")
        rev, _, old_source = read(a)
        with b:
            b.execute("UPDATE checks SET source_ok=1, rev=rev+1 WHERE id=101")

        sql = "UPDATE checks SET size_ok=1, source_ok=?, rev=rev+1 WHERE id=101"
        args = (old_source,)
        if guarded:
            sql += " AND rev=?"
            args += (rev,)
        with a:
            changed = a.execute(sql, args).rowcount
        print("首次写入行数", changed, "共享状态", read(b))

        if changed == 0:
            latest = read(a)
            if latest is None:
                raise RuntimeError("记录已移除，停止写入")
            # 本例固定同一张原图，两项核验互不依赖，只改甲负责的字段。
            with a:
                count = a.execute(
                    "UPDATE checks SET size_ok=1, rev=rev+1 WHERE id=101 AND rev=?",
                    (latest[0],)
                ).rowcount
                if count != 1:
                    raise RuntimeError("数据再次变化，暂停并重新核对")
        return read(b)

with TemporaryDirectory() as folder:
    unsafe = trial(Path(folder) / "first.db", False)
    safe = trial(Path(folder) / "second.db", True)
    print("最终状态", unsafe, safe)
    assert unsafe == (9, 1, 0)
    assert safe == (9, 1, 1)
```

三个数字依次表示版本、尺寸是否通过、来源是否通过。第一次运行没有检查版本，更新一行，第 9 版变成 `(9, 1, 0)`。第二次把第 7 版这个前提放进更新条件，第一次写入影响零行，乙的 `(8, 0, 1)` 得以保留。甲重读后只更新自己的字段，两项都通过。

这里用到 SQLite 的条件更新。[[3]](https://www.sqlite.org/lang_update.html) 关键在于**检查版本和写入发生在同一条语句里**。先查询、在程序里比较、再无条件写回，仍然给了第三个任务插入更新的机会。这个方法还要求所有写入者在变更时更新版本，且旧版本号不会被重新分配给不同内容。

## 4. 识别冲突之后，什么情况下可以合并

把条件改一下。乙核对来源时发现原图有误，换成了另一张图片。此时甲的尺寸检查针对旧图。即使只更新自己那一列，也会错误地把新图标成合格。

可以把原图摘要加入任务记录。冲突后先比对原图摘要和转换规则，任一变化就重新验证。若两次改动都在修改同一条审批结论，则保留双方依据，由负责人裁定。版本检查只告诉调用方旧前提失效，具体处理仍取决于业务含义。

使用 HTTP 服务时，可以查看接口是否支持强实体标签和 `If-Match` 条件请求。客户端带上读取时获得的标签，服务端可在条件不满足时返回 412。[[4]](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1) 有的服务采用自定义版本字段和错误码，接入时应验证过期条件确实会阻止写入。

## 5. 一份可复用的恢复检查单

```text
当前任务：{{任务编号、基线提交、补丁位置}}
恢复方式：{{重启进程或恢复内存、磁盘与挂载范围}}
共享资源：{{资源标识、旧版本、当前版本、内容摘要}}
已发生的操作：{{作业编号、外部回执、结果不明的请求}}
本次允许写入：{{字段、身份、条件、失效时的处理办法}}
验收：{{从另一连接读取最终结果、确认其他任务的修改仍在}}
```

如果服务端已接收写入，但客户端没等到响应，先按操作编号查询。即使再次执行带条件的写入被拒绝，也不能直接断定第一次失败了。第一次成功本身就可能改变版本。

## 6. 技术演进与当前局限

[第 51 周周报](/ai-weekly/2026-12-14/)把独立工作树、条件写入和快照恢复放在了同一期。评价这些能力时，可以给一次恢复演练记下三个时间点：任务何时停止响应，快照何时可用，恢复后何时首次完成经过核对的写入。前两个时间缩短，最后一步仍可能受外部服务或冲突处理影响。

继续阅读[记忆与长期任务](/ai-software/agent-memory/)，可以核查本地文件与成功记录不一致的情况。若想分辨一次工具调用究竟有没有完成，参见[Harness 工程](/ai-software/agent-harness/)。

## 参考来源

- [1] [git-worktree](https://git-scm.com/docs/git-worktree) — Git 工作树的共享状态与独立状态。
- [2] [Bind mounts](https://docs.docker.com/engine/storage/bind-mounts/) — Docker 宿主机路径挂载与读写选项。
- [3] [UPDATE](https://www.sqlite.org/lang_update.html) — SQLite 更新条件和赋值规则。
- [4] [RFC 9110 §13.1.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1) — HTTP 条件请求中 If-Match 的语义。
