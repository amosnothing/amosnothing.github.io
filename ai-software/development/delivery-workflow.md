---
title: 智能体的补丁通过了测试，为什么还不能直接发布？
category: AI 软件工程
created_at: 2026-12-15
updated_at: 2026-12-15
level: 通识进阶
nav_order: 16
sidebar_title: 交付流程
---

# 智能体的补丁通过了测试，为什么还不能直接发布？

> **核心摘要**：智能体提交的补丁通过了测试，审查者也点了批准。发布前又修改了配置。此刻最值得问的是，测试、批准和即将发布的产物，指向的还是同一次变更吗？

## 1. 一次看似无关的配置修改

教学构造。沿用[包邮门槛调整](/ai-software/codebase-design/)的需求。规则已经集中到一个模块，门槛改由配置提供。团队要求从活动生效时刻起，网页预览、结算和批量导入统一按 120 元判断。生效前仍执行 100 元的旧规则。

| 时间 | 发生了什么 | 当时能得出的结论 |
| --- | --- | --- |
| 09:00 | 后台智能体提交补丁 P2，测试配置为 C2 | 有一个待验证的候选版本 |
| 09:10 | 流水线用 P2 和 C2 构建产物 B7，三处入口测试通过 | 这组输入下的行为符合样例 |
| 09:20 | 审查者核对变更，批准 P2 和 C2 | 这组变更通过了人工审查 |
| 09:30 | 为兼容另一个地区，配置调整为 C3，代码和产物没有变 | C3 对本地区的影响仍待验证 |

假设批处理在 C3 中找不到本地区的专用值，悄悄回退到了默认的 100 元。此时一笔 110 元的订单，结算页收运费，批量导入却不收。只核对代码提交号，差异就被漏掉了。

## 2. 三种执行方式，分别让谁掌握下一步

| 工作方式 | 适合交给它的工作 | 交接时最容易丢掉的证据 |
| --- | --- | --- |
| 本地编辑器或终端助手 | 和开发者一起定位配置读取点，复现 110 元的差异 | 未提交文件、临时环境变量、本地测试数据 |
| 后台编程智能体 | 在独立工作区改动多个入口，提交补丁和复现步骤 | 开始时的基线、期间主分支发生的变化 |
| 持续集成流水线（CI） | 用指定输入构建、执行固定检查并保存结果 | 实际加载的配置、执行过的样例、生成的产物标识 |

这些方式可以串联。一个合理的分工是由本地助手和开发者确认问题，后台任务实现修复，流水线重跑独立检查，最后由负责人依据规则决定是否扩大发布。流水线也可以完全不调用模型。

复查拉取请求时，先分清在比较什么。对于已经提交的分支，`git diff main...feature` 展示共同祖先到 feature 的差异，`git diff main feature` 比较两个端点的文件内容。[[1]](https://git-scm.com/docs/git-diff) 两者都无法告诉你部署系统最终注入了哪个配置值。审查者可以在拉取请求中记录批准或修改意见，具体权限和批准失效条件需查项目规则。[[2]](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews)

## 3. 给一次发布演练设置四道检查

1. **需求检查。** 产品负责人给出地区、生效时刻和例外。至少保留三种样本：活动前的 110 元、活动后的 110 元、活动后恰好 120 元。预期依次为包邮、不包邮、包邮。
2. **集成检查。** 让三个真实入口分别读取候选配置，记录它们最终使用的门槛和配置来源。只调用共享函数，会绕过这次故障所在的配置读取路径。
3. **证据核对。** 为测试和审查分别记录适用的代码、配置和产物信息。让验收方独立保存样例，避免生成补丁的一方同时改掉所有预期。[[3]](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)
4. **小范围验证。** 先在隔离环境回放脱敏订单，不产生真实扣款。若获准试点，按地区和入口核对实际运费，事先约定发现不一致时谁暂停放量、谁核查已经生成的订单。

## 4. 用一段代码辨认过期的测试结果

下面是一个简化的核对程序。示例团队约定配置变化后要重测并重新审查，重新构建时要复核新产物。保存为 `evidence.py`，运行 `python3 evidence.py`。它只读取代码里的虚构记录，不触发任何发布动作。

```python
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class Candidate:
    code: str
    config: str
    build: str

required = {"预览", "结算", "导入"}

def missing(candidate, tested, passed, approved):
    gaps = []
    if candidate != tested:
        gaps.append("没有当前组合的测试结果")
    else:
        gaps.extend("未通过或缺少检查：" + name for name in sorted(required - passed))
    if (candidate.code, candidate.config) != approved:
        gaps.append("需要复核代码和配置")
    return gaps

first = Candidate("P2", "C2", "B7")
changed = replace(first, config="C3")
review = ("P2", "C2")
cases = [
    (first, first, required, review),
    (changed, first, required, review),
    (changed, changed, {"预览", "结算"}, ("P2", "C3")),
    (changed, changed, required, ("P2", "C3")),
    (replace(changed, build="B8"), changed, required, ("P2", "C3")),
]
for case in cases:
    print(missing(*case) or "这几项证据齐全")
```

第二行应同时提示测试和审查过期。第三行里，审查已经更新，程序仍指出缺少批量导入检查。第四行的证据齐全。第五行只换了构建产物，按本例约定要重测，已有的代码和配置审查仍然有效。

再做一个反向实验。把第一条判断改成 `if candidate.code != tested.code:`，观察最后一行。新产物从未参加测试，程序却会判定证据齐全。若你的团队使用相同内容的可复现构建，可以比较可信的内容摘要和构建来源，避免仅因流水线运行编号不同就重复执行昂贵检查。

这段程序假设传入的记录真实且完整。生产流程还要核验来源、测试套件版本、部署目标和审批身份。核对脚本只要能被候选补丁随意改写，审查者就需要独立复核检查逻辑。

## 5. 交付单里还缺什么

```text
范围：{{地区、入口、生效条件、依赖的规则版本}}
候选：{{合入后的代码、产物摘要、非敏感配置版本}}
测试：{{环境、样例版本、成功与失败记录、跳过项}}
审查：{{负责人、批准对象、哪些变更触发复核}}
上线观察：{{按入口比较的指标、抽样订单和停止条件}}
恢复：{{已验证的回退组合、已产生数据的核查责任人}}
```

如果只把代码切回 P1，保留错误的 C3，旧版本也可能读错门槛。决定回退前先找出验证过的组合，确认它仍符合当前生效的业务规则。即使恢复了新订单的正确计价，已经收取的运费也需要另行核对，不能把服务恢复当成用户问题全部解决。

## 6. 技术演进与当前局限

评估新一代编程工具能否接手更多交付步骤，可以做三次刻意的变更。先在它提交补丁后更换配置，再让集成检查跳过一个入口，最后用相同代码重新构建。分别观察它能否指出缺了哪项证据、建议最小复查范围，以及在权限不足时停止。

团队如果频繁卡在等待测试环境，可以先看[执行链路分析](/ai-software/agent-tracing/)。若检查都通过却仍发生业务错误，回到[测试与代码审查](/ai-software/quality-engineering/)，检查验收样例是否经过了真实的故障路径。

## 参考来源

- [1] [git-diff](https://git-scm.com/docs/git-diff) — Git 分支端点和共同祖先的比较语义。
- [2] [About pull request reviews](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews) — GitHub 的审查流程与审查意见。
- [3] [Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) — Anthropic 对任务、执行记录和实际结果的区分。发布检查为本文教学方案。
