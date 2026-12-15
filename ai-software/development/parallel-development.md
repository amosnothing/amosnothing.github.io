---
title: 多个 AI 同时修改代码，如何避免相互干扰
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 8
sidebar_title: 并行开发与隔离
---

# 多个 AI 同时修改代码，如何避免相互干扰

> **核心摘要**：两份补丁修改不同文件，Git 顺利合并，用户姓名却变成了“访客”。要避免这类错误，除了给每个智能体独立的工作目录，还要约定共享接口，并在合并后运行跨模块检查。

## 1. 没有文本冲突，为什么仍然出错

下面是一个可以用 Python 复现的教学示例。原来写入方返回 name 字段，读取方通过这个字段显示姓名。甲负责改字段名，乙负责在缺少姓名时显示“访客”。两人从同一提交出发，分别改了两个文件。

```python
# writer.py  甲的改动
def send():
    return {"displayName": "Lin"}

# reader.py  乙的改动
def read(row):
    return row.get("name", "访客")
```

甲检查新字段等于 Lin，乙检查空字典返回“访客”，两项都会通过。将两段代码放在一起运行下面的验收用例，第一条就会失败。

```python
assert read(send()) == "Lin"
assert read({"name": "Lin"}) == "Lin"
assert read({}) == "访客"
```

应先约定兼容期。若新旧数据会并存，可以让读取方先支持两种字段，优先读 displayName，缺少该字段才回退到 name。验证旧消费者均已升级，再允许写入方停止输出旧字段。还要单独约定空字符串和空值的含义。

假设本例只在字段缺失时回退，读取方可以改成下面这样。重新运行前三条断言，再检查两种字段同时出现的情况。

```python
def read(row):
    return row.get("displayName", row.get("name", "访客"))

assert read({"displayName": "Lin", "name": "旧名"}) == "Lin"
```

## 2. 用独立工作树避免覆盖

Git Worktree 允许同一仓库有多个工作目录。各自有独立的工作文件和暂存区，分支引用与对象库等仍然共享。[[1]](https://git-scm.com/docs/git-worktree) 下面的练习需要 Bash、Git 2.23 或更高版本和 Python 3。按顺序在同一个终端运行各段命令。先在临时目录里创建一个全新的练习仓库，身份配置只作用于该仓库。若创建或切换目录失败，先停止操作。

```bash
lab=$(mktemp -d) && git init -q "$lab/demo" && cd "$lab/demo"
git config --local user.name "Worktree Demo"
git config --local user.email "demo@example.invalid"
printf '%s\n' 'def send(): return {"name": "Lin"}' > writer.py
printf '%s\n' 'def read(row): return row["name"]' > reader.py
git add writer.py reader.py
git commit -qm "建立姓名接口基线"
python3 -B -c 'from writer import send; from reader import read; assert read(send()) == "Lin"'
```

确认基线下姓名能够正常显示，再分配工作目录。

```bash
git status --short
base=$(git rev-parse HEAD)
git worktree add -b task/writer ../wt-writer "$base"
git worktree add -b task/reader ../wt-reader "$base"
git worktree list
```

若第一步列出任务依赖的未提交修改，先停下来确认基线。新工作树从指定提交创建，不会自动带走这些修改。把各自的目录和可写范围明确交给执行者。

现在模拟两个智能体。下面两组命令可以分别在独立终端完成，这里在原目录用子 Shell 依次运行，复现两方都从相同起点出发、看不到对方未集成改动的情形。每一方只执行自己负责的检查。

```bash
(
  set -e
  cd ../wt-writer
  printf '%s\n' 'def send(): return {"displayName": "Lin"}' > writer.py
  python3 -B -c 'from writer import send; assert send()["displayName"] == "Lin"'
  git commit -qm "写入新字段" -- writer.py
)
(
  set -e
  cd ../wt-reader
  printf '%s\n' 'def read(row): return row.get("name", "访客")' > reader.py
  python3 -B -c 'from reader import read; assert read({}) == "访客"'
  git commit -qm "缺少姓名时显示访客" -- reader.py
)
```

此时回到原目录，运行第一段最后一条命令仍能通过。它读到的是基线文件。审查测试报告时，除了问“跑了什么”，还要问“从哪个目录、针对哪个提交运行”。

## 3. 工作树之外还有哪些共享资源

| 资源 | 干扰现象 | 处理办法 |
| --- | --- | --- |
| 本地端口 | 乙的测试连上甲的旧服务 | 分配不同端口，检查服务返回的版本 |
| 测试数据库 | 甲清空数据，乙读不到测试用户 | 使用独立数据库或独立命名空间 |
| 外部服务 | 两份任务向同一对象发通知 | 换成各自的模拟服务，关闭真实投递 |
| 接口定义 | 两人分别改了字段两端 | 由一人维护契约，双方共用兼容样例 |

工作树不能限制进程访问其他目录。需要权限隔离时，另行设置沙箱、挂载范围和测试凭据。若只有一套无法隔离的测试环境，可以并行编写补丁，串行运行集成测试。

## 4. 集成与交接

让两方先在各自分支提交修改。回到原目录，在同一终端查看相对基线的差异，再创建临时集成分支。[[2]](https://git-scm.com/docs/git-diff) [[3]](https://git-scm.com/docs/git-merge)

```bash
git diff "$base"...task/reader
git diff "$base"...task/writer
git switch -c review/signup "$base"
git merge --no-edit task/reader
git merge --no-edit task/writer
```

遇到冲突就先停下来，核对双方意图。在这个练习里，Git 可以直接合并。把下面的检查保存到练习仓库的上一级，再从集成目录运行。第一条姓名断言应该失败，输出中会出现“访客”。

```bash
cat > ../check.py <<'CHECK'
from writer import send
from reader import read

actual = read(send())
assert actual == "Lin", actual
assert read({"name": "Lin"}) == "Lin"
assert read({}) == "访客"
assert read({"displayName": "Lin", "name": "旧名"}) == "Lin"
print("四项兼容检查通过")
CHECK
python3 -B - < ../check.py
```

这里通过标准输入运行检查，Python 从当前目录加载读写模块。确认失败原因确实是姓名被替换后，在集成分支修改读取方，用同一份脚本复查。

```bash
printf '%s\n' 'def read(row): return row.get("displayName", row.get("name", "访客"))' > reader.py
python3 -B - < ../check.py && git commit -qm "兼容新旧姓名字段" -- reader.py
git status --short
```

为什么还要保留最后一条断言？如果两种字段都存在，旧字段可能保存着改名前的值。只测新旧数据分别出现的情况，无法发现读取优先级颠倒。

最后核对工作树是否干净、两个任务的提交是否都在集成分支的历史里。确认两个状态检查均无输出、两条祖先检查都打印确认信息，再执行移除命令。练习仓库、分支和检查文件会保留在临时目录中。

```bash
git -C ../wt-reader status --short
git -C ../wt-writer status --short
git merge-base --is-ancestor task/reader HEAD && echo "已包含读取方"
git merge-base --is-ancestor task/writer HEAD && echo "已包含写入方"
```

```bash
git worktree remove ../wt-reader
git worktree remove ../wt-writer
git worktree list
```

如果 Git 提示尚有本地改动，先检查文件归属和保存位置。真实项目还应检查被忽略的本地配置及产物。下面的交接单可以在开工前填好前四项，集成后补齐最后两项。

```text
共同基线：{{提交 SHA 与接口版本}}
分工：{{分支、工作树、允许修改的路径}}
共享约定：{{字段优先级、兼容期、维护人}}
环境：{{端口、数据库、模拟服务}}
交付：{{提交、单项测试和未覆盖场景}}
集成：{{负责人、合并顺序、跨模块验收结果}}
```

## 5. 技术演进与当前局限

即使工具自动创建和回收工作树，接口兼容期仍要由团队决定。可以让多个智能体并行调查不同调用方，在共享契约确定后再分头修改。若每次改动都要求双方同步调整，交给一个执行者统一改写、另一个只读复核，往往更容易判断责任。如何决定是否拆分，见[上下文工程](/ai-software/context-and-multi-agent/)。

## 参考来源

- [1] [git-worktree](https://git-scm.com/docs/git-worktree) — Git 官方手册，工作树的创建、共享状态与清理。
- [2] [git-diff](https://git-scm.com/docs/git-diff) — Git 官方手册，比较提交与共同祖先。
- [3] [git-merge](https://git-scm.com/docs/git-merge) — Git 官方手册，集成分支与冲突处理。
