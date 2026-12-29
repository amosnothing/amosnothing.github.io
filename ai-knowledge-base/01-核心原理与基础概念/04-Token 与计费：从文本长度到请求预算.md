---
title: Token 与计费：从文本长度到请求预算
category: 核心原理与基础概念
updated_at: 2026-12-29
level: 通识进阶
parent: 核心原理与基础概念
grand_parent: AI 知识库
nav_order: 4
slug: tokens-and-cost
sidebar_title: Token 与成本
last_verified_at: 2026-12-04
verification_scope: 正文机制与所列官方文档及研究的支持范围；未进行产品实测、价格测算或部署实验
change_summary: 增加缓存计价对照、流式用量缺失和分层重试的对账示例
core_terms: ["词元", "上下文缓存"]
---

# Token 与计费：从文本长度到请求预算

一条日志只得到一个分类结果，后台却发出了两次请求。第一次响应在途中断开，第二次成功，系统还收到了两份相同的成功回执。财务问这条日志花了多少钱。只看回执数量，恰好也是两份，却算不出这笔账。（教学示例）

**词元**（Token）是文本编码后参与模型计算的单位，可能对应字、词的一部分或符号。切分规则随模型变化，代码路径、英文标识符和中文日志也会产生不同计数。[[1]](https://huggingface.co/docs/transformers/tokenizer_summary)

## 日志分类的请求用量估算

团队每天要给一批中文业务日志和英文异常堆栈分类。每次请求除了当前日志，还会带上分类规则、示例和工具说明。多轮排查时，前面选入的消息和工具返回也可能继续计入输入。

先用目标模型的计数方法测量代表性样本，再读取接口返回的实际用量。只数用户最后一句“查一下原因”，会遗漏真正占用的大部分材料。

**上下文缓存**复用重复输入前缀的计算，不是直接复用上次答案。命中条件、有效期和计费类别由服务规定。[[2]](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) 可以把稳定分类规则放在前部、变化的日志放在后部，但是否享受缓存计价必须看返回的用量记录。

| 费用项 | 日志任务里对应什么 | 核对方式 |
| --- | --- | --- |
| 普通输入 | 未按缓存计价的规则与日志 | 读取请求实际用量 |
| 缓存写入、读取 | 重复前缀的创建或复用 | 按服务口径区分，避免重复计算 |
| 计费输出 | 分类、解释及服务计入的其他生成用量 | 对照接口用量与账单 |
| 额外执行 | 外部检索和工具服务 | 与任务编号关联 |

## 缓存失效和重试怎样影响账单

先算拿到完整回执的第二次请求。假设输入共 10,000 个词元，其中 8,000 个按缓存读取计价，输出 500 个。下面采用虚构费率，单位是每百万词元的费用点数，暂不计缓存写入、工具和阶梯计价。

| 项目 | 用量 | 每百万词元点数 | 本次点数 |
| --- | ---: | ---: | ---: |
| 普通输入 | 2,000 | 4 | 0.008 |
| 缓存读取 | 8,000 | 1 | 0.008 |
| 输出 | 500 | 12 | 0.006 |

合计 0.022 点。若输入输出长度相同，但缓存完全未命中，按这张表要花 0.046 点。两者相差 0.024 点。这是两种条件下的**单次请求**对照，不能据此推算第一次中断请求的费用。

这里从总输入量中扣除了缓存读取量。接入真实服务时，先查清每个字段是总量、其中一部分，还是已经单列的用量。若普通输入字段本来就排除了缓存，再减一次会少算。另有缓存写入费用时，还要核对写入量和适用费率。

## 中断后如何核对缺失的用量

以 OpenAI Python 3.76.1 的 Chat Completions 流式接口为例，即使设置了 `stream_options={"include_usage": True}`，中断或取消也可能让调用方收不到最后的用量汇总。没有这份记录，无法仅凭客户端日志确定该次费用。[[3]](https://pypi.org/project/openai/3.76.1/)

下面用 Python 3 模拟开头那笔账。假设应用已为每次实际发送分配独立编号，并把回执转换成三个互不重叠的数值，依次是普通输入、缓存读取、输出。每份回执都是一次尝试的完整汇总，不能把逐段增加的流式计数直接交给这个函数。

```python
from decimal import Decimal

def reconcile(sent, receipts):
    usage = {}
    for attempt, counts in receipts:
        if len(counts) != 3 or any(type(n) is not int or n < 0 for n in counts):
            raise ValueError("需要三项非负整数用量")
        if attempt not in sent:
            raise ValueError("回执没有对应的发送记录")
        if attempt in usage and usage[attempt] != counts:
            raise ValueError("同一次尝试的用量冲突")
        usage[attempt] = counts
    units = sum(4 * normal + cached + 12 * output
                for normal, cached, output in usage.values())
    return Decimal(units) / 1_000_000, sorted(sent - usage.keys())

sent = {"A1", "A2"}
receipts = [("A2", (2000, 8000, 500)), ("A2", (2000, 8000, 500))]
known, pending = reconcile(sent, receipts)
print(known, pending)
```

运行结果为 `0.022 ['A1']`。A2 的两份相同回执只计一次，A1 仍待核对。假如事后取得 A1 的完整记录，确认它使用了 10,000 个普通输入词元和 500 个输出词元，可以执行 `receipts.append(("A1", (10000, 0, 500)))`，再调用 `reconcile(sent, receipts)`。此时两次合计 0.068 点，待核对列表为空。

若服务只提供账户级账单，能对齐账户总额也未必能准确分摊到单条日志，应标明分摊假设。

### 任务重试次数和实际请求次数

同一版本的 SDK 对部分连接错误和 HTTP 错误默认最多重试两次，前提包括请求体可安全重发。若应用又允许失败后重试一次，且每轮都用完 SDK 的重试额度，两轮合计最多发出 2 × 3 = 6 次请求。这个算例只计算两层重试，不表示流式响应中途断开必然触发自动重试，也不表示六次都收费。[[3]](https://pypi.org/project/openai/3.76.1/)

应用若只在调用 SDK 前记一条日志，就看不到内部的每次发送。可把[执行链路](/ai-software/agent-tracing/)里的任务编号、发送编号与服务端返回的请求标识关联起来。拿不到完整发送记录时，先标明观测缺口，不要把上面函数返回的空列表当作费用已全部核清。

## 批量任务的预算边界

选取正常、超长和缺失信息的日志，记录每条请求的模型版本、输入类别、输出量、耗时与失败原因。再估算批量任务的费用范围，而非只使用最短样本的均值。

为单次输出、重试次数、任务总费用和并发设置上限；达到上限时明确停止或交由人工处理。对比不同模型时，再把工具费、人工核查与维护投入计入[每次合格交付的成本](/ai-software/model-routing/)。

## 参考来源

- [1] [Tokenization algorithms](https://huggingface.co/docs/transformers/tokenizer_summary) — 类型：官方实现文档；证据等级：E2；支持：文本切分机制，不支持固定中英文换算比例。
- [2] [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) — 类型：官方接口文档；证据等级：E2；支持：缓存前缀、命中条件和用量类别；具体报价须另查当期价目表。
- [3] [OpenAI Python 3.76.1](https://pypi.org/project/openai/3.76.1/) — 类型：官方发行说明与源码；证据等级：E2；支持：Retries 说明、`_base_client.py` 重试循环与 `chat_completion_chunk.py` 中流式用量缺失的条件。示例费率、编号和对账方法均为教学设计。
