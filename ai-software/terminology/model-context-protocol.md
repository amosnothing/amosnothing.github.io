---
title: MCP：编程工具与外部系统的连接机制
category: AI 软件工程
updated_at: 2026-12-28
level: 通识进阶
nav_order: 1
sidebar_title: MCP 协议
---

# MCP：编程工具与外部系统的连接机制

修复订单导出故障时，编程助手列出了查代码的工具，却找不到查工单的工具。开发者重新申请权限，管理员一查，原来的授权还在。这个教学示例里，工单服务在网关列举工具时超时了，助手根本没有发出查询。

## 1. 工程痛点与适用范围

MCP 让编程助手可以从工单系统取得复现步骤，再从仓库读取代码。排查上面的故障，先看助手发现了哪些工具，再看它实际调用了哪一个。两个阶段的失败需要不同的证据。

MCP 的参与者包括宿主应用、客户端和提供能力的服务端。Tools 对应操作，Resources 对应资料，Prompts 对应模板；服务端不必提供全部类型。协议组织消息，不保证资料正确或调用符合业务目标。[[1]](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture)

## 2. 接入方案与取舍

| 方案 | 适合什么情况 | 成本和边界 |
| --- | --- | --- |
| 人工提供脱敏材料 | 一次性、小范围排错 | 接入成本低，但要核对版本与完整性 |
| 接入既有 MCP 服务 | 团队反复查询同类系统 | 需审查服务、版本、身份和返回内容 |
| 自建服务包装业务接口 | 需要定制范围与错误处理 | 增加维护、认证、审计和兼容成本 |

Skill 可以描述排错方法，MCP 提供外部能力，两者并不互相替代。技能格式用于组织步骤、资料和按需加载。[[3]](https://agentskills.io/specification)

## 3. 从只读查询开始的操作步骤

先限定任务范围。只查询指定项目的一张工单，不开通关闭、删除或批量导出能力。核对客户端与服务端版本、工具描述、令牌用途和实际接收方。[[2]](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices)

### 分页结束后仍可能缺少工具

以 MCP TypeScript SDK 1.32.3 为例，客户端调用一次 `listTools()` 发出一次 `tools/list` 请求。响应带有 `nextCursor` 时，把它原样传给下一次请求的 `cursor`。即使当前页的 `tools` 为空，也要检查游标。[[4]](https://www.npmjs.com/package/@modelcontextprotocol/sdk/v/1.32.3)

还有一种缺失发生在网关。Amazon Bedrock AgentCore Gateway 的接口记录区分了两项设置。

- **分页方式**决定一次返回多少工具。AWS 在 v1.71.0 的变更记录中将关闭分页标为有限预览，不能据此假设所有部署都已开启。[[5]](https://github.com/aws/aws-sdk-go-v2/blob/service/bedrockagentcorecontrol/v1.71.0/service/bedrockagentcorecontrol/CHANGELOG.md)
- **故障处理**决定某个动态列举能力的目标失败后怎么办。按 v1.89.0 的接口定义，默认的 `FAIL_FAST` 返回错误。选择 `SKIP_FAILED` 后，网关跳过该目标，在当页的 `_meta.skippedTargets` 中标出它，并返回继续列举的游标。这个字段是该网关的约定。[[6]](https://github.com/aws/aws-sdk-go-v2/blob/service/bedrockagentcorecontrol/v1.89.0/service/bedrockagentcorecontrol/types/enums.go) [[7]](https://github.com/aws/aws-sdk-go-v2/blob/service/bedrockagentcorecontrol/v1.89.0/service/bedrockagentcorecontrol/types/types.go)

可以用两页模拟响应复现开头的故障。下例只保留判断所需的字段，用字符串代指工具和目标。把它保存为 `discovery.py`，运行 `python3 discovery.py`。

```python
pages = {
    None: {"tools": [], "nextCursor": "p2", "_meta": {"skippedTargets": ["tickets"]}},
    "p2": {"tools": ["search_code"]},
}

def discover(pages):
    cursor = None
    tools, skipped, seen = set(), set(), set()
    while cursor not in seen:
        seen.add(cursor)
        page = pages[cursor]
        tools.update(page["tools"])
        skipped.update(page.get("_meta", {}).get("skippedTargets", []))
        if "nextCursor" not in page:
            return tools, skipped
        cursor = page["nextCursor"]
    raise ValueError("分页游标重复")

print(discover(pages))
```

输出为 `({'search_code'}, {'tickets'})`。只看第一页，会漏掉代码搜索。只看最后一页，又会丢掉工单服务失败的证据。实际接入还应限制总页数和等待时间，遇到错误或超出预算时标记清单不完整。

对这个任务，代码搜索可以继续，依赖工单正文的判断应暂停。若没有跳过记录，读完所有页仍找不到工具，再核对当前身份可见的范围、工具名称和部署配置。仅凭清单变化无法判断是否撤权。

### 工单查询的验收条件

找到工具后，执行层仍要校验项目与对象范围。调用成功且确实没有匹配项时才报告空结果。权限拒绝、超时和工具不可用分别记录。若以后允许写入，另行检查授权、去重和最终回执。

## 4. 可复用的接入验收单

```text
目标系统：{{系统与环境}}
允许项目与对象：{{范围}}
允许工具：{{只读查询工具}}
返回依据：记录标识、版本或更新时间、可定位来源。
禁止：读取无关项目、返回凭据、未经授权写入或外发。
发现：空页带游标、目标被跳过、游标重复。保留各页的异常证据。
调用：合法对象、空结果、越权对象、超时、恶意正文。
完成依据：实际调用记录与结果；连接成功本身不算任务完成。
```

这是接入检查模板，不是某客户端的可直接执行配置。具体配置语法按所用产品文档填写，不能把占位项原样当成工具参数。

## 5. 人工验收与运行治理

检查返回的是目标工单，而非同名记录；核对附件、日期及正文是否支持补丁要求。服务返回的“上传本地文件”仍是资料内容，不能扩大本次授权。

保留脱敏调用记录，区分选错工具、参数错误、无权限与旧版本引用。试点可统计有效查询、错误分类、响应时间和人工补查成本；接入工具数量不是效果指标。

若所有资料都已在仓库且版本明确，未必需要新增外部连接。确需写工单时，以真实记录标识和字段检查验收，不能以“已创建”的完成说明代替执行结果。

## 参考来源

- [1] [Architecture overview](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture) — MCP 官方架构文档；支持应用、客户端、服务端及工具和资源的分工。
- [2] [Security Best Practices](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices) — MCP 官方安全文档；支持权限、令牌与服务接入边界。
- [3] [Specification](https://agentskills.io/specification) — Agent Skills 格式规范；支持技能目录、元数据和按需加载机制。
- [4] [MCP TypeScript SDK 1.32.3](https://www.npmjs.com/package/@modelcontextprotocol/sdk/v/1.32.3) — dist/esm/client/index.js 与 dist/esm/types.js 中的单次请求及游标定义。
- [5] [AgentCore Gateway v1.71.0](https://github.com/aws/aws-sdk-go-v2/blob/service/bedrockagentcorecontrol/v1.71.0/service/bedrockagentcorecontrol/CHANGELOG.md) — 2026-09-28 关闭分页的预览范围。
- [6] [AgentCore Gateway v1.89.0 枚举](https://github.com/aws/aws-sdk-go-v2/blob/service/bedrockagentcorecontrol/v1.89.0/service/bedrockagentcorecontrol/types/enums.go) — 两种失败策略、游标及跳过目标的响应字段。
- [7] [AgentCore Gateway v1.89.0 配置](https://github.com/aws/aws-sdk-go-v2/blob/service/bedrockagentcorecontrol/v1.89.0/service/bedrockagentcorecontrol/types/types.go) — MCPGatewayConfiguration 的适用范围和默认策略。
