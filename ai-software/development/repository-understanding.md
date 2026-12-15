---
title: 大型代码仓库中的代码检索与调用链分析
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 5
sidebar_title: 大型仓库定位
---

# 大型代码仓库中的代码检索与调用链分析

> **核心摘要**：让智能体接手一个大型仓库，第一步可以很小：从一个能复现的输入出发，沿调用关系追到结果发生变化的位置。索引帮助缩小范围，运行证据决定哪条路径值得修改。

## 1. 同名函数的调用路径辨识

教学构造：客服发现，老客户在网页上看到的会员价是 80 元，收到的续费提醒邮件却写着 100 元。仓库里有网页、后台服务、定时任务和一套待下线的邮件模块。智能体搜到三个名叫 calculatePrice 的函数，其中一个甚至已经有会员价测试。

先固定同一个客户、同一个套餐和同一计价时刻。向产品确认邮件应展示当前会员价，再保存脱敏后的邮件模板标识和任务编号。如果邮件按合同签订时的价格展示，两个数字不同就未必是缺陷。

## 2. 选择检索方法

| 已知线索 | 怎么找 | 容易漏掉什么 |
| --- | --- | --- |
| 模板标识、错误码或字段名 | 用文本检索找精确出现位置 [[1]](https://git-scm.com/docs/git-grep) | 动态拼接、翻译资源、仓库外的配置 |
| 知道调用形式，变量名不统一 | 用语法树匹配函数调用和参数结构 [[2]](https://tree-sitter.github.io/tree-sitter/) | 同名方法可能属于不同类型 |
| 已找到具体符号 | 用语言服务跳转到定义、列出引用 [[3]](https://code.visualstudio.com/api/language-extensions/programmatic-language-features) | 反射、跨语言消息、未加载的工程 |
| 只有“老客户续费优惠”这句描述 | 将问题和代码片段表示为向量，按相似度取候选 [[4]](https://arxiv.org/abs/2002.08909) | 相似的旧模块可能获得高分 |

抽象语法树（AST）把代码表示为声明、调用、参数等节点。Tree-sitter 生成的是保留更多语法细节的具体语法树。两者都可用于结构检索。语言服务器协议（LSP）约定编辑器怎样请求定义、引用等信息，具体能解析到哪里取决于语言服务器及项目配置。

使用现成索引前先检查它对应的提交、覆盖目录和更新时间。分支刚修改的代码可能还没进入索引，必要时直接读取工作区差异。

## 3. 从一封邮件反查价格来源

假设客服提供的邮件里有模板标识 `renew_notice_v2`。可以让智能体分三次查询，每次先报告发现，再决定下一步读哪些代码。这里先展示一条可能的路径，下一节提供能跑通这些查询的练习仓库。

```bash
git grep -n -F 'renew_notice_v2' -- jobs templates
git grep -n -F 'displayAmount' -- jobs templates
git grep -n -F 'quoteForMember' -- services web jobs
```

1. 模板标识把范围缩小到续费任务和渲染函数。旧邮件模块即使也有 `calculatePrice`，还没有证据表明它参与本次发送。
2. 沿着模板参数 `displayAmount` 往上找，发现任务把 `plan["listPrice"]` 传给了它。要是上游已经把这个字段改成折后价，这行代码仍可能给出正确结果。
3. 打开网页的价格展示入口，看到它调用 `quoteForMember`。第三条命令搜索这个名字，找到定义和网页中的使用位置。任务目录没有直接命中。它还可能通过别名或其他服务间接计算会员价。

现在有两个需要区分的猜测。一个是任务传错了金额，另一个是模板把正确的金额显示错了。**在任务把金额交给模板的那一刻观察一次，能同时检验两个猜测。**

## 4. 实验：在临时仓库中追踪价格来源

下面的实验只需要 Python 3 和 Git。保存为 `trace_price.py`，运行 `python3 trace_price.py`。它会创建临时仓库，把练习文件加入该仓库的暂存区，执行上面的查询，再用两个测试客户生成邮件文本。程序不发邮件，结束时自动清理临时目录。

```python
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import sys

files = {
    "services/price.py": """
def quoteForMember(plan, member):
    return plan["memberPrice"] if member else plan["listPrice"]
""",
    "web/page.py": """
from services.price import quoteForMember

def page(plan, member):
    return quoteForMember(plan, member)
""",
    "templates/mail.py": """
def renew_notice_v2(displayAmount):
    return f"续费 {displayAmount} 元"
""",
    "jobs/renew.py": """
from templates.mail import renew_notice_v2

def send(plan, member):
    displayAmount = plan["listPrice"]
    return displayAmount, renew_notice_v2(displayAmount)
""",
    "check.py": """
from web.page import page
from jobs.renew import send

plan = {"listPrice": 100, "memberPrice": 80}
for member in (True, False):
    amount, mail = send(plan, member)
    print("会员" if member else "普通客户", page(plan, member), amount, mail)
""",
}

with TemporaryDirectory() as root:
    def execute(*args):
        run(args, cwd=root, check=True)

    execute("git", "init", "-q")
    for name, source in files.items():
        path = Path(root, name)
        path.parent.mkdir(exist_ok=True)
        path.write_text(source, encoding="utf-8")
        (path.parent / "__init__.py").touch()
    execute("git", "add", ".")
    for term, dirs in [
        ("renew_notice_v2", ["jobs", "templates"]),
        ("displayAmount", ["jobs", "templates"]),
        ("quoteForMember", ["services", "web", "jobs"]),
    ]:
        execute("git", "--no-pager", "grep", "-n", "-F", term, "--", *dirs)
    execute(sys.executable, "check.py")
```

忽略前面的文件名与行号，最后两行对应这张表。

| 测试身份 | 网页展示 | 任务传入模板 | 邮件文本 |
| --- | --- | --- | --- |
| 会员 | 80 | 100 | 续费 100 元 |
| 普通客户 | 100 | 100 | 续费 100 元 |

会员这行显示，金额在进入模板之前就已经错了。普通客户这行说明，直接把任务改成总是读取会员价又会制造另一个问题。

**先预测，再改动。** 在脚本的 `jobs/renew.py` 字符串中，紧接着已有的导入语句添加 `from services.price import quoteForMember`，把赋值改成 `displayAmount = quoteForMember(plan, member)`。重新运行后，第三次搜索应多出任务中的引用，会员一行的两个数字都应为 80，普通客户仍为 100。真实项目还要核实定时任务能否取得对应计价时刻的会员身份。

再试一个反例。保留刚才的修复，把模板中的 `{displayAmount}` 换成固定的 `100`。用户报告的现象和最初完全相同，任务传给模板的值却变成了 80。这一次，继续查计价函数就走偏了。

### 大型仓库中的检索与验证

练习仓库刻意省去了同名函数和队列，以便只改变一个条件。回到真实工程，可以给智能体一个明确的调查终点：能指出同一请求在哪两个相邻环节之间首次出现差异，就先交付证据。如果暂时拿不到队列消费者的日志，保留消息编号和两侧的字段定义，说明断点在哪里。

检索工具本身也会改变观察范围。这个实验先执行了 `git add`，因为默认的 `git grep` 只搜索受版本管理的文件。在自己的项目里调查时，用 `git status --short` 核对新增文件，按需用 `git grep --untracked` 扩大查找范围。无需为了调查而暂存他人的改动。

## 5. 可复用的只读调查模板

```text
工作区：{{提交、未提交差异、索引版本}}
现象：{{同一输入下的期望与实际结果}}
入口线索：{{模板标识、接口或事件名}}
每一跳：{{文件、符号、输入输出及下游调用}}
排除项：{{候选路径及排除它的运行证据}}
缺口：{{未加载的服务、配置或生成代码}}
请先交付：{{最小复现和能推翻当前猜测的检查}}
```

## 6. 技术演进与当前局限

即使上下文足以装下整个模块，异步队列也可能把生产者和消费者分在两个仓库。追到消息边界时保留事件名、字段版本和关联编号，明确哪一段尚未验证。不要用相似的函数名补齐缺失的调用关系。

修复后至少比较会员和普通客户两组邮件，确认后者仍按原价展示。再让另一位开发者从记录的入口复现一次。如果他只能凭聊天记录猜测使用了哪个任务，调查结果还不足以交接。后续材料如何取舍，见[上下文工程](/ai-software/context-and-multi-agent/)。

## 参考来源

- [1] [git-grep](https://git-scm.com/docs/git-grep) — Git 官方手册，按模式查找受版本管理的内容。
- [2] [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) — 项目文档，增量解析与具体语法树。
- [3] [Programmatic Language Features](https://code.visualstudio.com/api/language-extensions/programmatic-language-features) — VS Code 文档，定义、引用与语言服务接口。
- [4] [REALM](https://arxiv.org/abs/2002.08909) — Guu 等，2020，向量检索的机制背景，未评估本文代码案例。
