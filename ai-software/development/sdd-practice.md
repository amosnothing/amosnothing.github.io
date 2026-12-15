---
title: 从需求到交付：规格驱动开发（SDD）实战
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 10
sidebar_title: SDD 实战
---

# 从需求到交付：规格驱动开发（SDD）实战

> **核心摘要**：“重复报名只算一次”听起来很清楚，直到两个人用同一个账号报名不同场次。本文把一句需求写成可执行的检查，再沿着检查确定数据约束、迁移顺序和发布条件。

## 1. 先让业务方裁定反例

教学构造：用户报名后遇到网络超时，再点一次产生两条记录。有人建议禁用按钮五秒。请先问，如果用户换一台设备重试，或者五秒后才收到超时提示，这条规则还成立吗？

[规格驱动开发](/ai-software/spec-driven-development/)（SDD）把行为约定贯穿计划、任务和验收。Spec Kit 给出了一套工具化流程。[[1]](https://github.com/github/spec-kit) 这里用一张表就能开始。假设负责人已确认以下规则，本期仅处理免费报名，暂不支持取消。

| 编号 | Given 前提 | When 操作 | Then 验收结果 |
| --- | --- | --- | --- |
| R1 | 用户 7 未报名场次 10 | 首次报名 | 返回新报名编号，新增一行 |
| R2 | 用户 7 已报名场次 10 | 同一用户重试 | 返回原编号，行数不变 |
| R3 | 用户 7 已报名场次 10 | 报名场次 11 | 成功，获得不同编号 |
| R4 | 场次 10 只有用户 7 | 用户 8 报名 | 成功，两人各有一条 |
| R5 | 同一用户尚未报名 | 两个请求同时到达同一场次 | 最终只有一行，两个成功响应指向同一编号 |

R5 还需要约定请求超时后的表现。本例允许明确返回可重试的临时错误，重试成功时要拿到已保存的编号。不能在写入失败时直接显示报名成功。

## 2. 让设计接受反例检验

只给用户编号加唯一约束会违反 R3，只给场次编号加唯一约束会违反 R4。先查询再插入也有空隙，两个请求都可能查到空结果。于是本例选择让数据库约束用户与场次的组合，两个字段都设为非空。[[2]](https://www.sqlite.org/lang_createtable.html)

下面是可在空白 SQLite 数据库运行的最小实验。第一条写入模拟服务端成功、客户端没收到响应。第二条写入指定冲突目标，遇到同一组合就跳过插入。[[3]](https://www.sqlite.org/lang_upsert.html)

```sql
CREATE TABLE signup (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  session_id INTEGER NOT NULL,
  UNIQUE (user_id, session_id)
);
INSERT INTO signup (user_id, session_id) VALUES (7, 10);
SELECT id FROM signup WHERE user_id = 7 AND session_id = 10;

INSERT INTO signup (user_id, session_id) VALUES (7, 10)
  ON CONFLICT (user_id, session_id) DO NOTHING;
SELECT id FROM signup WHERE user_id = 7 AND session_id = 10;

INSERT INTO signup (user_id, session_id) VALUES (7, 11), (8, 10);
SELECT user_id, session_id, count(*) FROM signup
  GROUP BY user_id, session_id ORDER BY user_id, session_id;
```

两次查询应得到相同编号，最后应有三组，每组一行。跳过插入本身不会把原编号交给调用者，服务还要查询并返回它。这个顺序实验只能检查 R1 至 R4 的数据结果，无法证明接口响应或并发行为。

## 3. 两次报名同时到达，怎样验收 R5

先把“只算一次”拆成两个可以独立失败的判断。数据库最终只有一行，第二次请求却返回了一个不存在的编号，用户仍然查不到报名。反过来，如果两次都返回最早的编号，数据库却插入了两行，后台统计依然会出错。

下面用 Python 3.11 或更高版本，在一个新的临时文件上运行实验。保存为 `signup.py`，执行 `python3 signup.py`。两个线程各自建立连接，在同一个起点等待对方就绪。测试结束后，用另一条连接读回已提交的数据。

```python
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

def register(path, user, gate=None, timeout=5):
    with closing(sqlite3.connect(path, timeout=timeout)) as db:
        if gate is not None:
            gate.wait(timeout=10)
        with db:
            db.execute("""
                INSERT INTO signup (user_id, session_id) VALUES (?, 10)
                ON CONFLICT (user_id, session_id) DO NOTHING
            """, (user,))
            row = db.execute("""
                SELECT id FROM signup WHERE user_id=? AND session_id=10
            """, (user,)).fetchone()
        return row[0]  # 事务提交成功后才返回

with TemporaryDirectory() as folder:
    path = Path(folder) / "signup.db"
    with closing(sqlite3.connect(path)) as check:
        check.execute("""
            CREATE TABLE signup (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL,
                session_id INTEGER NOT NULL,
                UNIQUE (user_id, session_id)
            )
        """)
        check.commit()
        gate = Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(register, path, 7, gate) for _ in range(2)]
            ids = [job.result() for job in jobs]
        rows = check.execute("SELECT id, user_id, session_id FROM signup").fetchall()
        print("两个返回值", ids, "实际记录", rows)
        assert ids[0] == ids[1] and rows == [(ids[0], 7, 10)]

        # 另一位用户报名时，故意占住写锁，不让请求等待。
        check.execute("BEGIN IMMEDIATE")
        try:
            register(path, 8, timeout=0)
        except sqlite3.OperationalError as error:
            if error.sqlite_errorcode != sqlite3.SQLITE_BUSY:
                raise
            print("写入繁忙，没有返回成功编号")
        else:
            raise AssertionError("预期写入被阻塞")
        finally:
            check.rollback()

        assert check.execute("SELECT count(*) FROM signup WHERE user_id=8").fetchone() == (0,)
        new_id = register(path, 8)
        assert new_id != ids[0] and register(path, 8) == new_id
        print("释放写锁后重试成功", new_id)
```

第一段检查两个返回值都指向唯一一行。第二段故意让用户 8 的首次写入失败，先验证没有残留记录，释放写锁后重试，再确认重复调用复用新编号。这里仅把明确识别出的数据库繁忙当作预期错误。吞掉所有异常会让表名写错之类的故障也通过测试。

**试着让测试失败。** 把函数中的 `return row[0]` 换成 `return user`。同一用户的两次返回值仍然相等，数据库也只有一行，但行里的报名编号对不上。这个反例解释了为什么断言要把返回值和真实记录连起来检查。

线程同步只让两个调用在相近时间发起，操作系统和 SQLite 仍会调度、串行化写入。这个实验验证本机 SQLite 下的函数行为，未覆盖真实网络超时、其他数据库的事务隔离或服务重启。接入真实接口时，还需验证前端没有把临时错误展示成成功。

## 4. 拆成可以分别审查的任务

1. **查旧数据**。按用户和场次分组，检查重复记录及空值。若两个编号各自关联了签到记录，先请业务方决定保留与关联规则，暂停添加约束。
2. **迁移演练**。在脱敏副本上执行清理方案，核对关联记录，再添加约束。提前验证旧版服务遇到唯一冲突时的表现，安排写入暂停或兼容发布，防止清理期间再次写入重复数据。
3. **实现接口**。用户身份取自已认证会话。处理指定的唯一冲突，读取已存在的编号。数据库不可用时走明确的失败路径。页面禁用按钮可以减少误点。
4. **独立验收**。测试人员按规格准备数据，既看响应也查持久化结果。[[4]](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) 对 R5 用两个独立连接访问同一个测试库，同步发起请求，记录错误、重试和最终行数。两个各自独立的内存库无法验证竞争。

## 5. 可复用的交付记录

```text
规格版本与批准人：{{版本、负责人、未决问题}}
规则编号：{{给定状态、操作、预期结果}}
实现位置：{{迁移脚本、接口、页面}}
验证证据：{{测试名、提交、响应与数据库查询结果}}
发布前提：{{旧数据检查、兼容性、停止写入方案}}
停止或回退：{{触发条件、兼容版本、数据恢复演练}}
```

若灰度期间重复请求开始大量报错，先暂停扩大发布，核对冲突处理和数据库锁等待。回退应用前确认旧版本能使用当前表结构。删除唯一约束可能重新引入重复报名，回退代码也不会自动恢复被合并的历史记录。

## 6. 技术演进与当前局限

如果下个版本允许取消后重新报名，旧的组合唯一约束会阻止直接插入第二条历史记录。先补一个反例：用户取消后再次报名，旧编号是否仍可签到？确认是否保留历史、是否签发新编号，再决定更新原记录，还是仅约束有效报名。

工具可以根据规格生成任务和测试。若它沿用旧版 R2，整套检查可能全部通过，却拒绝一次合法的重新报名。评审时让提出需求的人给出一个旧版会失败、新版应该通过的例子，并在变更记录中标明被替代的规则。

进一步验收时，可以参考[测试与代码审查](/ai-software/quality-engineering/)。若委托智能体修改数据层，建议先用[任务评估方法](/ai-software/agent-evals/)保存独立的失败样例，确保实现者无法通过改写预期来消除失败。

## 参考来源

- [1] [Spec Kit](https://github.com/github/spec-kit) — GitHub 的规格驱动开发工具与工作流程。
- [2] [CREATE TABLE](https://www.sqlite.org/lang_createtable.html) — SQLite 的非空约束与组合唯一约束。
- [3] [UPSERT](https://www.sqlite.org/lang_upsert.html) — SQLite 中冲突目标与 DO NOTHING 的语义。
- [4] [Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) — Anthropic 关于独立检查任务结果的建议。
