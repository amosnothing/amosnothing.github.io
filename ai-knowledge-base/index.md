---
layout: page
title: AI 通识
updated_at: 2026-12-04
nav_order: 1
has_toc: false
subtitle: 人工智能基础、前沿能力、应用实践与安全合规
permalink: /ai-knowledge-base/
---

# AI 通识

面向非 AI 专业读者，以研发、测试、运维和技术产品人员为主，用具体问题说明 AI 的基本机制、常见误区和实际用法。研究结果、产品声明与操作建议分别说明依据。

建议按下列模块顺序阅读，也可以按当前工作需要选择主题。各篇从具体问题展开，文末列出专业来源及其支持范围。产品入口、访问条件和法规实施安排，实际使用前仍需核对当前说明。

## 研发与测试阅读路径

用于培训时，可按“基础控制 → 工具连接 → 接口与测试 → 部署安全”阅读；日常查阅时，可从具体问题跳转。下列主题从具体任务展开，构造示例不作为实测收益。

| 当前问题 | 建议阅读 |
| --- | --- |
| 请求费用难估、输出变化大 | [Token 与计费](/ai-knowledge-base/fundamentals/tokens-and-cost/)、[生成参数](/ai-knowledge-base/fundamentals/generation-parameters/)、[能力边界](/ai-knowledge-base/fundamentals/capability-and-knowledge-limits/) |
| 工具如何执行、代码和日志怎样提供 | [工具调用与 MCP](/ai-knowledge-base/frontiers/tool-calling-and-mcp/)、[上下文工程](/ai-knowledge-base/frontiers/context-engineering/) |
| 接口解析失败、修改提示后效果下降 | [结构化输出](/ai-knowledge-base/practice/structured-outputs/)、[效果评估](/ai-knowledge-base/practice/evals-and-regression/) |
| 是否需要训练、生成代码怎样验收 | [微调选型](/ai-knowledge-base/practice/fine-tuning-decisions/)、[编程与测试协作](/ai-knowledge-base/practice/ai-coding-and-testing/) |
| 云端或自建如何选择、怎样限制风险 | [部署与量化](/ai-knowledge-base/ecosystem/deployment-and-quantization/)、[工程安全](/ai-knowledge-base/ecosystem/engineering-security/) |

## 怎样阅读来源与证据等级

下列等级是本知识库用于区分证据用途的约定，不是论文质量排名或法律效力排序。同一来源也可能包含不同性质的内容，应按它实际支持的论断使用。

| 等级 | 可以用来支持什么 | 需要保留什么限制 |
| --- | --- | --- |
| E1 · 研究证据 | 有方法描述的论文、技术报告或工程实验；综述用于梳理定义和已有研究 | 说明模型、数据、任务与评测条件；预印本不等于已经同行评审，厂商实验不等于独立复现 |
| E2 · 实现与实践依据 | 官方接口、协议、公开实现、安全指南与工程经验 | 可解释具体机制或提供实践建议，不自动证明普遍效果；OWASP 指南也不是法律 |
| E3 · 产品方声明 | 产品名称、定位、发布与开放安排 | 用于确认厂商声明；演示、宣传与自报分数不能直接作为通用能力或业务收益结论 |
| N · 规范依据 | 法律、规章、规范性文件与官方实施说明 | 先判断法域、业务角色和适用条件；官方说明与法律文本的性质仍需分别标明 |

各篇参考来源同时标明类型、等级和支持范围。文中提出的评价与选型方法是实践建议，其适用性需要独立检验；教学构造不作为实测结果。

## 01 · 核心原理与基础概念

{% capture article_url %}{% link ai-knowledge-base/01-核心原理与基础概念/01-大语言模型基础：AI是如何理解与生成内容的.md %}{% endcapture %}
- [语言模型基础：生成过程与训练目标]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/01-核心原理与基础概念/02-上下文窗口（Context Window）：AI的短期工作记忆边界.md %}{% endcapture %}
- [上下文窗口：输入容量、位置与计算成本]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/01-核心原理与基础概念/03-大模型幻觉（Hallucination）：成因分析与应对策略.md %}{% endcapture %}
- [模型幻觉：事实、来源与待核实状态]({{ article_url | uri_escape }})

{% capture article_url %}{% link ai-knowledge-base/01-核心原理与基础概念/04-Token 与计费：从文本长度到请求预算.md %}{% endcapture %}
- [Token 与计费：从文本长度到请求预算]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/01-核心原理与基础概念/05-生成参数：稳定性、多样性与验证.md %}{% endcapture %}
- [生成参数：稳定性、多样性与验证]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/01-核心原理与基础概念/06-能力边界：计算、逻辑与知识时效.md %}{% endcapture %}
- [能力边界：计算、逻辑与知识时效]({{ article_url | uri_escape }})

## 02 · 前沿能力演进（2026最新进展）

{% capture article_url %}{% link ai-knowledge-base/02-前沿能力演进（2026最新进展）/01-推理模型（Reasoning Models）：慢思考与复杂逻辑推演.md %}{% endcapture %}
- [推理模型：训练反馈与作答计算预算]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/02-前沿能力演进（2026最新进展）/02-原生多模态技术：跨文本、图像与音视频的统一理解.md %}{% endcapture %}
- [多模态技术：图像、声音与文字如何参与计算]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/02-前沿能力演进（2026最新进展）/03-AI智能体（AI Agents）：从对话交互到自主任务执行.md %}{% endcapture %}
- [AI 智能体：工具执行、任务状态与授权边界]({{ article_url | uri_escape }})

{% capture article_url %}{% link ai-knowledge-base/02-前沿能力演进（2026最新进展）/04-工具调用与 MCP：从生成参数到受控执行.md %}{% endcapture %}
- [工具调用与 MCP：从生成参数到受控执行]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/02-前沿能力演进（2026最新进展）/05-上下文工程：代码、规范与错误证据的组织.md %}{% endcapture %}
- [上下文工程：代码、规范与错误证据的组织]({{ article_url | uri_escape }})

## 03 · 高效应用与工程实践

{% capture article_url %}{% link ai-knowledge-base/03-高效应用与工程实践/01-提示词工程（Prompt Engineering）：结构化指令设计方法.md %}{% endcapture %}
- [提示词设计：任务定义、示例与对照检验]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/03-高效应用与工程实践/02-检索增强生成（RAG）：构建个人与企业专属知识库.md %}{% endcapture %}
- [检索增强生成：证据查找、排序与回答核验]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/03-高效应用与工程实践/03-AI工作流自动化：多工具协同与效率提升实践.md %}{% endcapture %}
- [AI 工作流自动化：步骤、状态与失败恢复]({{ article_url | uri_escape }})

{% capture article_url %}{% link ai-knowledge-base/03-高效应用与工程实践/04-结构化输出：格式约束与数据正确性的分工.md %}{% endcapture %}
- [结构化输出：格式约束与数据正确性的分工]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/03-高效应用与工程实践/05-AI 效果评估：样本、评分与效果回归.md %}{% endcapture %}
- [AI 效果评估：样本、评分与效果回归]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/03-高效应用与工程实践/06-微调的适用边界：提示、检索与训练的选择.md %}{% endcapture %}
- [微调的适用边界：提示、检索与训练的选择]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/03-高效应用与工程实践/07-人机协作：任务拆解、测试与代码审查.md %}{% endcapture %}
- [人机协作：任务拆解、测试与代码审查]({{ article_url | uri_escape }})

## 04 · 生态格局与安全合规

{% capture article_url %}{% link ai-knowledge-base/04-生态格局与安全合规/01-全球主流大模型与AI工具生态全景（2026版）.md %}{% endcapture %}
- [模型与工具选型：以实际任务为比较单位]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/04-生态格局与安全合规/02-AI数据安全与隐私保护：合规使用准则.md %}{% endcapture %}
- [AI 数据安全：处理依据、数据流与责任]({{ article_url | uri_escape }})

{% capture article_url %}{% link ai-knowledge-base/04-生态格局与安全合规/03-部署选型：云端接口、开放权重与量化.md %}{% endcapture %}
- [部署选型：云端接口、开放权重与量化]({{ article_url | uri_escape }})
{% capture article_url %}{% link ai-knowledge-base/04-生态格局与安全合规/04-工程安全：指令边界、源码与许可核查.md %}{% endcapture %}
- [工程安全：指令边界、源码与许可核查]({{ article_url | uri_escape }})
