---
title: AI 写的界面测试点错了按钮，为什么还能通过？
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 3
sidebar_title: 界面自动化
---

# AI 写的界面测试点错了按钮，为什么还能通过？

> **核心摘要**：页面上有两个“领取优惠”按钮。测试点中了一个，看见“已领取”，便报告成功。只要另一张订单本来就领过券，这条检查就可能从来没有验证目标订单。

## 1. 先让助手写出一条会误判的测试

教学示例。页面有 A7、B8 两张订单卡片，A7 已经领取 10 元优惠，B8 尚未领取。我们要验证的是 B8。假设助手根据一张截图生成了这样的步骤。

1. 在页面里找到第二个“领取优惠”按钮并点击。
2. 等待页面出现“已领取 10 元”。
3. 保存截图，报告成功。

现在让 B8 排到第一位。第二个按钮变成了 A7 的按钮。即使点击没有产生任何效果，页面也早已包含成功提示。把等待时间从一秒改成十秒，只会让这条错误的检查变得更慢。

把目标说得更具体一些：先确认 B8 的初始状态为“未领取”，只点击 B8 内的按钮，等待同一张卡片出现最终结果，再确认操作只触发一次。这样才能区分“页面上有成功提示”和“本次操作改变了目标订单”。

## 2. 让测试在两种排序下运行

下面用 Playwright 的 Python 同步接口和 Chromium。先在独立的练习环境安装依赖，已有可用环境时可跳过。

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
```

保存为 `test_claim.py`，运行 `python3 test_claim.py`。页面由脚本在浏览器内创建，无需访问业务网站。默认使用 Playwright 安装的 Chromium。若使用兼容的本地 Chromium，可用环境变量 CHROMIUM_PATH 指定其可执行文件。

```python
import os
from playwright.sync_api import sync_playwright, expect

def load(page, order):
    cards = []
    for key in order:
        label = "已领取 10 元" if key == "A7" else "未领取"
        cards.append(f"""
            <section aria-label="订单 {key}">
              <button onclick="claim(this)">领取优惠</button>
              <span role="status">{label}</span>
            </section>""")
    page.set_content("".join(cards) + """
        <script>
        window.calls = [];
        function claim(button) {
          const card = button.parentElement;
          const status = card.querySelector('[role=status]');
          window.calls.push(card.getAttribute('aria-label'));
          if (status.textContent !== '未领取') return;
          button.disabled = true;
          status.textContent = '处理中';
          setTimeout(() => { status.textContent = '已领取 10 元'; }, 150);
        }
        </script>""")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page()
    load(page, ["B8", "A7"])
    page.get_by_role("button", name="领取优惠").nth(1).click()
    expect(page.get_by_text("已领取 10 元", exact=True).first).to_be_visible()
    target = page.get_by_role("region", name="订单 B8", exact=True)
    expect(target.get_by_role("status")).to_have_text("未领取")
    print("全页检查通过，实际点击", page.evaluate("window.calls"))

    for order in [["A7", "B8"], ["B8", "A7"]]:
        load(page, order)
        card = page.get_by_role("region", name="订单 B8", exact=True)
        status = card.get_by_role("status")
        button = card.get_by_role("button", name="领取优惠", exact=True)
        expect(card).to_have_count(1)
        expect(status).to_have_text("未领取")
        button.click()
        expect(status).to_have_text("已领取 10 元", timeout=2000)
        expect(button).to_be_disabled()
        assert page.evaluate("window.calls") == ["订单 B8"]
        print(order, "目标订单通过")
    browser.close()
```

第一行会显示实际点击了 A7。后面两轮，无论卡片怎么排，记录中都只有一次 B8。页面中的 `window.calls` 是练习专用的动作记录，它不能证明真实服务收到了请求，更不能证明账本只记了一次。要验证后者，可以接着运行[接口重试实验](/ai-software/api-retry/)。

## 3. 三个动作各自解决了什么问题

**先锁定业务对象。** 示例给每个 section 设置了可访问名称，测试能先定位“订单 B8”这个区域，再在其中查按钮。Playwright 的定位器可以逐层缩小查询范围。[[1]](https://playwright.dev/docs/locators) 如果实际页面没有稳定的语义标识，可以和开发者一起补充可访问名称或明确的测试标识。两个候选都能匹配时，先让测试暴露歧义。

**只执行一次点击。** Playwright 在点击前会检查目标是否可见、稳定、可接收事件及可用等条件。[[2]](https://playwright.dev/docs/actionability) 这些检查说明可以尝试点击。按钮被禁用也可能只是前端防止重复提交，仍然要看最终结果。

**等待状态变化。** 这里给出两秒等待上限，断言会在时限内重查目标状态。[[3]](https://playwright.dev/docs/test-assertions) 它等待的是“已领取 10 元”，没有要求每次都停满两秒。如果系统很快结束，测试可以立即继续。把重试放在读取状态这一侧，避免反复提交有业务影响的操作。

## 4. 怎样确认脚本真的能抓住失败

故意把脚本里定时器中的最终文字改为“领取失败”，保留 A7 原来的成功提示。第一段全页检查仍然通过，第二段应在 B8 的最终状态断言处失败。再把文字恢复，尝试把定时器延迟改为五秒。此时两秒内的结果同样不符合预期，但原因不同。

| 失败现场 | 值得保留的证据 | 下一步 |
| --- | --- | --- |
| 同时找到两个 B8 | 两个区域的名称与所属列表 | 查列表重复渲染或测试数据重复 |
| B8 显示领取失败 | 失败文字、点击记录、关联请求 | 核对业务拒绝原因或服务错误 |
| B8 仍在处理中 | 最后状态、请求是否已发出、已等待时长 | 查等待预算和任务进度，暂不重复点击 |

超时是观察时限内没有等到预期。它不足以判断后台已经失败。只有录像时，参见[图片与视频理解](/ai-software/image-video-understanding/)，先确认短暂提示有没有进入采样画面。

## 5. 给测试智能体的任务单

```text
环境：{{隔离地址、模拟身份、可操作的测试订单}}
目标对象：{{业务标识、区域角色、预期唯一性}}
操作前：{{目标初始状态、容易混淆的其他成功提示}}
动作预算：{{可触发的动作、最多次数、禁止的真实副作用}}
观察：{{目标最终状态、等待上限、需要关联的请求和明细}}
失败时：保存脱敏证据，区分未触发、处理中与明确拒绝。
反向验收：{{改变排序、模拟失败、制造延迟后应在哪一步失败}}
```

## 6. 技术演进与当前局限

浏览器智能体可以在页面变化后重新寻找元素。允许它自动调整定位器前，可以先给它交换顺序、增加同名按钮、保留旧成功提示这三种页面。若工具通过删除范围限制、改查整页或不断延长等待来恢复绿色结果，它已经改变了测试要回答的问题。

可以让工具提出新的定位方式，同时固定业务对象、允许的点击次数和最终断言。对涉及真实支付、发券或外发通知的页面，应把练习放在模拟环境里，并在启用自动动作前核对权限和测试数据范围。

## 参考来源

- [1] [Locators](https://playwright.dev/docs/locators) — Playwright 定位器、角色选择与范围缩小。
- [2] [Auto-waiting](https://playwright.dev/docs/actionability) — 点击前的可操作性检查。
- [3] [Assertions](https://playwright.dev/docs/test-assertions) — Playwright 中可自动重试的断言。示例使用 Python 同步接口。
