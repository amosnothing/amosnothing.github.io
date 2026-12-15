---
title: 怎样设计更容易让智能体维护的代码库？从一次包邮门槛调整说起
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 15
sidebar_title: 仓库结构设计
---

# 怎样设计更容易让智能体维护的代码库？从一次包邮门槛调整说起

> **核心摘要**：让智能体修改包邮门槛，最容易漏掉的往往是第三个调用方。把业务判断放在一个明确的位置，让各个入口只处理自己的输入，再用同一组业务样例检查它们，可以让开发者和智能体都更容易验证改动。

## 1. 为什么搜遍仓库里的 10000 也会漏改

接着[本地编程智能体](/ai-software/local-agent/)的教学示例。商店准备把包邮门槛从 100 元调到 120 元。网页、结算接口和批量订单都适用新规则。开发者让智能体查找 `10000`，修改两处，结算测试全部通过。第二天仓库人员发现，一笔 110 元的批量订单仍然免运费。

| 入口 | 原来的判断 | 输入约定 |
| --- | --- | --- |
| 网页预览 | `cents >= 10000` | 整数分 |
| 结算接口 | `total >= 10000` | 整数分 |
| 批量导入 | `Decimal(amount) >= 100` | 用字符串写出的元 |

第三个入口甚至没有出现过 `10000`。查找所有的 `100` 又会搜到分页条数、折扣和其他无关常量。即使检索工具能准确列出所有引用，三段各自独立的逻辑也没有共同的函数名可供追踪。

先查明一件业务事实：批量订单是否真的与零售订单同一天调整门槛？如果批量客户签了固定运费合同，这次漏改可能恰恰符合要求。只有确认三处遵守同一条规则，才有依据合并它们。

## 2. 先固定旧行为，再移动规则

在一个 Python 项目中，可以按下面的方式组织代码。这里把网页预览理解为给页面提供报价的服务端入口。

```plaintext
shipping/
  policy.py          包邮判断，约定输入为整数分
  checkout.py        页面预览和结算接口
  import_orders.py   读取批量文件，把元换算成分
tests/
  test_shipping.py   三个入口共用的业务样例
```

依赖方向从入口指向规则。规则不需要知道调用者是浏览器还是定时任务，也不需要读取 CSV 文件。这使得测试一笔临界金额无需启动网页或连接数据库。

建议把改动分成两次审查。第一次只移动判断逻辑，在 100 元门槛下核对三个入口的原有输出。第二次再把门槛调到 120 元，并补上 110 元这笔能区分新旧规则的订单。如果两个变化同时提交，出现差异时就需要额外查明它来自单位换算还是业务决定。

## 3. 用一次故意漏改验证测试

把下面的教学程序保存为 `test_shipping.py`，在文件所在目录运行 `python3 -m unittest -v test_shipping`。为了让读者只复制一个文件，示例把各模块放在一起。金额转换使用 Python 的 Decimal 从十进制字符串构造金额，避免先经过二进制浮点数。[[1]](https://docs.python.org/3/library/decimal.html)

```python
from decimal import Decimal
import unittest

def free_shipping(cents):
    return cents >= 12000

def preview(cents):
    return free_shipping(cents)

def checkout(cents):
    return free_shipping(cents)

def import_order(yuan):
    value = Decimal(yuan) * 100
    if value != value.to_integral_value():
        raise ValueError("金额必须精确到分")
    return free_shipping(int(value))

def old_import(yuan):
    return Decimal(yuan) >= 100

# 左边两列是同一笔金额的两种输入，预期由业务样例给出。
cases = [
    (9999, "99.99", False),
    (10000, "100.00", False),
    (11000, "110.00", False),
    (11999, "119.99", False),
    (12000, "120.00", True),
    (12001, "120.01", True),
]

class ShippingContract(unittest.TestCase):
    def test_all_entries(self):
        for cents, yuan, expected in cases:
            for entry, amount in [(preview, cents), (checkout, cents),
                                  (import_order, yuan)]:
                with self.subTest(entry=entry.__name__, amount=amount):
                    self.assertEqual(entry(amount), expected)

    def test_fractional_cent(self):
        with self.assertRaises(ValueError):
            import_order("120.001")
```

运行器会报告两个测试方法。第一个方法用子测试检查 6 笔金额和 3 个入口的 18 种组合，失败时会指出入口与输入。[[2]](https://docs.python.org/3/library/unittest.html) 第二个方法检验本例的输入约定，遇到不足一分的尾数应拒绝导入。示例假设金额已通过上游的格式、范围和有限值检查。

现在只把子测试列表中的 `(import_order, yuan)` 换成 `(old_import, yuan)`，再运行一次。应看到 100.00、110.00、119.99 三笔失败。低于旧门槛的样例和达到新门槛的样例仍然通过。**两端都正确，恰好夹在新旧门槛之间的一段却全部算错。**

如果把预期改成由 `free_shipping(cents)` 现场生成，再把函数门槛误改为 130 元，三个入口会一致地出错。保留独立填写的预期，才能发现规则本身也被改坏的情况。

## 4. 怎么让下一位执行者找到这里

[项目指令](/ai-software/project-instructions/)可以告诉开发者和编程工具从哪里读规则、怎样复现失败。AGENTS.md 是记录这类约定的一种格式，读取范围取决于使用的客户端。[[3]](https://agents.md/) 对维护来说，记录“运费规则在哪里确定”比在多个文件里反复抄写当前门槛更容易保持一致。

```text
业务规则的维护位置：{{模块和公开函数}}
调用方：{{页面、接口、任务及各自的金额单位}}
变更前先查：{{生效日期、合同例外、负责人}}
本地最小检查：{{从哪个目录运行哪条命令}}
兼容样例：{{新旧门槛之间、边界两侧和异常输入}}
跨服务验证：{{实际调用入口、旧客户端、批处理验收}}
```

交接时请另一位开发者只凭这份说明、新工单和仓库，列出受影响的入口并跑一次检查。若他必须问原作者“还有没有定时任务”，说明项目还缺一条可发现的依赖关系。可以把任务注册位置、消息类型或调度配置补进文档，并给实际入口增加集成检查。

## 5. 什么时候不宜共享一个函数

网页使用 TypeScript、后端使用 Python、批处理由外部系统运行时，很难直接复用同一个模块。把所有调用改成同步请求一个报价服务，又会引入延迟、故障处理和离线导入问题。此时可以先共享带版本的输入输出样例，让各入口独立执行，并约定生效时间和兼容期。

另一种情况是展示和结算遵守不同规则。例如页面提示“距离包邮还差多少”，而最终结算还要排除不参与活动的商品。两者可以共用金额单位和基础条件，却需要保留各自的业务判断。试图用一个带大量开关的函数覆盖所有例外，反而会让调用者更难预测行为。

## 6. 技术演进与当前局限

更强的仓库检索能帮助发现疑似重复代码。判断两个规则是否会一起变化，仍然需要合同、历史工单和调用方的证据。可以从最近几次跨模块修复中挑一项，让工具在只读模式下先列出修改范围和检查命令，再与事后确认的真实影响范围比较。

记录漏掉的调用方、误判为相关的模块、第一次复现所需的时间。若工具能找到规则却无法运行测试，优先修复环境说明。若总是漏掉同一类批处理，补充[仓库定位线索](/ai-software/repository-understanding/)和入口级验收。评估结构改动时，同时关注人工维护成本和[并行开发中的兼容风险](/ai-software/parallel-development/)。

## 参考来源

- [1] [decimal](https://docs.python.org/3/library/decimal.html) — Python 十进制运算与字符串构造方式。
- [2] [unittest](https://docs.python.org/3/library/unittest.html) — Python 单元测试运行器和子测试。
- [3] [AGENTS.md](https://agents.md/) — 项目指令文件的使用方式。
