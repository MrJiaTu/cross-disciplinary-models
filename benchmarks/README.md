# 决策基准 cdm-decisions-v1

本轮有 12 道虚构的中文单选题。职业选择、副业创业、技术方案各 4 题。每题都给出判断所需的信息和四个选项，另有标准答案、解释、人工复核要点与可参考的模型 ID。

## 复现实验

在仓库根目录执行。命令只处理本地文件，不调用 AI 服务。

```bash
node bin/cdm.js benchmark export baseline > baseline.json
node bin/cdm.js benchmark export checklist > checklist.json
node bin/cdm.js benchmark export lite > lite.json
```

每个文件包含相同题面和不同的作答说明。baseline 直接作答，checklist 先检查约束、计算和反例，lite 使用精简版五步流程与模型名单，统一改为选择题输出。lite 只测试提示词带来的影响，未加载完整参考库。

为每个条件使用同一模型版本、相同参数和输出预算，各开一个干净会话。仅提供对应导出文件，让模型遵循其中的 `instruction`，不要允许访问仓库、搜索答案或读取先前结果。把原始回答分别保存为 UTF-8 JSON，不带 Markdown 围栏。将 `model` 填为实际的同一模型标识，另存运行日期、参数及重复次数。下面是只含一题的格式示意，字母和理由用示意值代替。

```json
{
  "suite": "cdm-decisions-v1-5c1f6c22e3cb",
  "variant": "baseline",
  "model": "my-model-version",
  "answers": [
    {"id": "career-01", "choice": "A", "reason": "在这里填写判断依据"}
  ]
}
```

```bash
node bin/cdm.js benchmark score baseline-answers.json
node bin/cdm.js benchmark compare baseline-answers.json lite-answers.json
```

`score` 可用 `-` 读取标准输入。命中数只计正确选项，准确率为命中数除以全套题数，漏答列在 `missing`。未知题号、重复作答、空理由或不合法的选项会报错。按领域汇总见 `by_domain`。核对每题的 `rubric` 和 `reason`，将猜对字母但理由错误的题单独记录。模型 ID 是供复查使用的参考视角。

`compare` 只比较同一模型、不同条件的完整作答。以右侧相对左侧计算，`improvements` 表示答错变答对，`regressions` 表示答对变答错。顺序不影响结果。文件中的模型标识由实验者提供，工具无法独立核实。

## 怎么解释结果

这套题适合发现算错机会成本、忽视现金流时点、漏掉共同故障等明确错误。样本少且题目公开，分数不等同于真实决策能力。若各组都满分，应寻找更有区分度的新题，保留旧题用于回归测试。不要根据一次运行宣传某种方法更优。

贡献题目时请核算选项，确保题设充分、正确答案唯一，且所有关联 ID 可查询。题集标识包含根据题库内容计算的后缀。变更题面、选项或答案后，请重新导出三组题目，旧作答无法混入新结果。涉及真实经历时，先取得授权并去除可识别信息。

## 2026-12-19 试跑

题集 `cdm-decisions-v1-5c1f6c22e3cb` 在三个独立的 Codex 会话中各跑一次。会话各自只获得对应的导出题面，按要求使用统一代号 `codex-pilot`。没有记录可重放的模型快照或采样参数。这轮用于检查出题、作答、评分与比较流程。

| 条件与原始作答 | 正确选项 | 漏答 |
| --- | --- | --- |
| [直接回答](pilot/baseline.json) | 12/12 | 0 |
| [简短清单](pilot/checklist.json) | 12/12 | 0 |
| [精简版方法](pilot/lite.json) | 12/12 | 0 |

```bash
node bin/cdm.js benchmark compare benchmarks/pilot/baseline.json benchmarks/pilot/lite.json
node bin/cdm.js benchmark score benchmarks/pilot/checklist.json
```

三组在选项上打平。逐题对照解释后，发现两项复核要求在三组中都没有明确写出。

- `career-03` 都算出了等权通过率，但没有说明直接合计会受岗位比例影响，导致排序反转。
- `engineering-01` 都找到了升级后的入库瓶颈，但没有指出升级前的瓶颈是校验环节。

题面没有直接要求这两点，作答说明又限一句理由，因此只记录为解释未覆盖。下一轮应把需要解释的内容写进题面，并增加信息不足时需要追问或暂缓判断的案例。现有结果无法判断提示词是否改善了真实决策。
