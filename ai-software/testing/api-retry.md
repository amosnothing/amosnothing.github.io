---
title: AI 辅助接口测试：响应丢失后，优惠会不会发两次？
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 2
sidebar_title: 接口重试测试
---

# AI 辅助接口测试：响应丢失后，优惠会不会发两次？

> **核心摘要**：一笔订单只能享受一次优惠。第一次请求没有收到响应，第二次返回了正确的优惠金额。光看这两个结果，你仍然不知道后台记了几笔账。给 AI 一张接口说明时，记得把要检查的最终状态也写进去。

## 1. 一次超时，至少有三种可能

接着[会员优惠测试](/ai-software/quality-engineering/)的教学示例。用户订单 A7 满足优惠条件，点击领取后页面一直转圈。再次点击，页面显示“已优惠 10 元”。

| 响应缺失的位置 | 后台可能处于什么状态 | 哪项证据可以区分 |
| --- | --- | --- |
| 请求没有到达处理程序 | 尚无优惠记录 | 请求入口与业务记录 |
| 到达后尚未完成 | 原请求还在处理，或稍后会回滚 | 作业状态、事务结果 |
| 写入已完成，响应没有送达 | 已经有一笔优惠 | 按订单号查到的持久化明细 |

HTTP 客户端只观察到响应缺失，无法仅凭这一点判定能否重试。HTTP 规范讨论了方法的幂等性以及何时可以自动重试。[[1]](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) 这个示例使用 POST，重复请求的处理方式由应用约定。实际系统要先确认接口契约。

## 2. 让 AI 把请求和后果写在同一个用例里

本例规定，同一订单的同一活动只能有一笔 1000 分的优惠。重复申请返回已有优惠的编号和金额。响应中的金额表示该订单享有的优惠总额。第二次仍显示 1000 分，不代表又增加了 1000 分。

先让助手设计两组容易混淆的请求。第一组让订单 A7 重试，最终只有一笔记录。第二组换成同一用户的另一张合格订单 B8，最终各有一笔记录。如果只用用户编号去重，第一组可能通过，第二组会误拒合法申请。

生产系统里还有两层经常混淆的标识。请求标识可以用来追踪一次传输，业务去重条件则决定两次操作是否代表同一笔权益。若客户端每次重试都生成新请求标识，就不能只靠这个标识落实“每单一次”。用户、活动、租户和订单的组合应由真实业务规则决定。

## 3. 在本机制造一次响应丢失

把代码保存为 `retry_test.py`，运行 `python3 retry_test.py`。脚本只用 Python 标准库，在本机回环地址启动临时 HTTP 服务，并自动选择端口。它在第一次记账后关闭连接，不发响应。这样可以稳定复现一种响应丢失的情况，无需等待真实超时。客户端和服务端分别使用 http.client 与 http.server。[[2]](https://docs.python.org/3/library/http.client.html) [[3]](https://docs.python.org/3/library/http.server.html)

```python
import json
from http.client import HTTPConnection, RemoteDisconnected
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

def experiment(deduplicate):
    ledger = []
    calls = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            order = self.path.split("/")[-1]
            calls.append(order)
            prior = next((row for row in ledger if row["order"] == order), None)
            if deduplicate and prior:
                row = prior
            else:
                row = {"id": len(ledger) + 1, "order": order, "amount": 1000}
                ledger.append(row)
            if len(calls) == 1:
                self.close_connection = True
                return
            body = json.dumps(row).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        def claim(order):
            client = HTTPConnection(*server.server_address, timeout=3)
            try:
                client.request("POST", "/claim/" + order)
                reply = client.getresponse()
                assert reply.status == 200
                return json.loads(reply.read())
            finally:
                client.close()

        worker = Thread(target=server.serve_forever)
        worker.start()
        try:
            try:
                claim("A7")
            except RemoteDisconnected:
                print("首次未收到响应")
            else:
                raise AssertionError("没有触发断连")
            retry = claim("A7")
            other = claim("B8")
        finally:
            server.shutdown()
            worker.join()

    assert calls == ["A7", "A7", "B8"]
    assert retry["amount"] == other["amount"] == 1000
    rows = [row for row in ledger if row["order"] == "A7"]
    assert sum(row["order"] == "B8" for row in ledger) == 1
    print("重试返回", retry, "A7 账本合计", sum(row["amount"] for row in rows))
    return len(rows) == 1 and retry == rows[0] and other["order"] == "B8"

broken = experiment(False)
fixed = experiment(True)
assert broken is False and fixed is True
```

关闭去重时，重试返回编号 2、金额 1000，A7 的账本合计却是 2000 分。开启去重时，重试返回原编号 1，A7 的账本合计为 1000 分。两种实现都能通过“响应是 200，金额是 1000”的检查。

为什么最后还要检查实际调用次序？如果客户端根本没有发出第二次请求，账本只有一行也不能证明重试正确。验收一项故障恢复能力，需要同时证明故障发生过、恢复动作执行过、业务结果符合约定。

## 4. 把顺序实验带到真实接口

这里的内存列表只模拟写入，服务串行处理请求。进程重启会丢失记录，两个并发写入也可能在另一种实现中同时通过事前查询。不要把这个服务用于生产。需要验证并发时，参照[规格驱动开发的双连接实验](/ai-software/sdd-practice/)，在实际使用的数据库上检查唯一性和冲突处理。

把模拟实验移到测试环境时，可以让 AI 生成请求与响应检查，由测试人员掌握独立的只读对账方式。后台是异步处理时，按业务约定轮询到完成或明确超时，超时应保留最后状态。若根本查不到记账结果，就把“是否重复记账”标为待确认。

```text
规则：{{同一业务操作的识别条件、重复响应的含义}}
初始状态：{{测试身份、活动、唯一测试订单、已有记录}}
故障注入：{{在何处断开、如何确认第一次已处理}}
动作：{{重试次数、请求标识、另一张订单作为对照}}
响应：{{状态码、业务编号、金额单位}}
独立核查：{{只读明细来源、预期笔数、合计与等待上限}}
清理：{{测试数据归属、清理范围、异常现场保留位置}}
```

## 5. 技术演进与当前局限

当测试智能体可以自动重试失败请求时，先看看客户端、网关和测试框架有没有各自的重试策略。界面只点了一次，业务服务可能收到多次调用。可以按[执行链路](/ai-software/agent-tracing/)对齐每次尝试，再分清哪一层增加了请求。

如果涉及真实发券、扣款或对外通知，应在隔离环境中使用模拟下游。重放前先查询旧请求状态，无法确认是否已执行时停止自动操作。这个练习里的主动断连只发生在本机自建的教学服务里。

## 参考来源

- [1] [RFC 9110 §9.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) — HTTP 幂等方法与自动重试语义。
- [2] [http.client](https://docs.python.org/3/library/http.client.html) — Python HTTP 客户端与连接异常。
- [3] [http.server](https://docs.python.org/3/library/http.server.html) — Python 本地 HTTP 服务和请求处理程序。
