# 模型数据标准

本目录提供可直接使用的 [JSON 数据](models.json) 和 [JSON Schema](models.schema.json)（Draft 2020-12）。文件以 UTF-8 编码，条目正文为中文。v1.6.0 收录 27 个学科模块的 189 条记录，按名称去重为 186 个。每条对应一个学科中的一个模型。

## 读取

在仓库根目录运行以下命令。程序可以直接读文件，无需安装 Node.js 或启动服务。

```bash
node bin/cdm.js --model economics.opportunity-cost
node bin/cdm.js --models
```

命令成功时仅向标准输出写 JSON。未知 ID 会向标准错误输出提示，退出码为 1。`--recommend` 的结果附带相同 ID，方便查询完整记录。

以下 Python 示例从机会成本出发，查找两个关联模型，再读取使用边界。

```python
import json
from pathlib import Path

library = json.loads(Path("data/models.json").read_text(encoding="utf-8"))
by_id = {m["id"]: m for m in library["models"]}
model = by_id["economics.opportunity-cost"]
print([by_id[key]["name"] for key in model["related_models"]])
# ['沉没成本', '比较优势']
print(model["limitations"][0])
```

## 字段和来源

顶层 `$schema` 指向同目录的校验文件。`schema_version` 标记数据格式版本，当前为 `1.0.0`。`library_version` 与项目版本同步。`models` 是按参考文件与条目原有顺序排列的数组。调用方应按 ID 查询，不能依赖数组下标。

| 字段 | 取值与意义 |
|---|---|
| `id` | 稳定的英文标识符，如 `economics.opportunity-cost`。点前是学科命名空间，点后是条目标识。 |
| `name` | 条目简名，如「机会成本」。跨学科允许同名。 |
| `discipline` | 原文模块简名，如「经济学」。与 `name` 共同构成引用标签。 |
| `description` | 原文的一句话原理，去掉 Markdown 语法和提问分隔符。 |
| `questions` | 原文的分析提问列表。一个引号内的连续提问保留为一个字符串。 |
| `applicable_scenarios` | 编辑补充的适用场景，供检索和选择模型时参考。 |
| `limitations` | 编辑补充的误用风险或使用边界。 |
| `related_models` | 编辑建议一同查阅的其他模型 ID。关联有方向，允许反向关联和环路。遍历时按 ID 去重。 |
| `source.file` | 相对仓库根目录的 Markdown 文件路径。 |
| `source.line` | 对应版本的条目起始行，从 1 开始。文档修订可能改变行号。 |
| `source.label` | 原条目的加粗标题，保留原文括号内的说明。 |

**不要按简名合并不同学科的记录。** 例如 `neuroscience.flow`、`psychology.flow`、`self-management.flow` 分别讨论脑科学、心理学和自我管理中的「心流」。选择模型时保留学科信息，引用时可用 `【自我管理·心流】`。关联代表可供比较的视角，不能据此推断因果关系。原文定位可追溯到本库，具体论断仍需查证。

## 维护和兼容

1. 原理、提问和原始标签维护在 [references](../references/) 的四份 Markdown 文件中。使用现有的模块标题、加粗条目和「分析时的提问」格式。
2. 在 [metadata](../metadata/) 中同名的 JSON 文件维护补充字段。`label` 采用 `模块简名·条目简名`，`related` 也填写这样的标签，构建时会解析为 ID。每个列表须有内容且内部无重复。关联必须存在，不能指向自身。
3. 已分配的 ID 在纠正错字、编辑提问、重新排序时保持不变。改名需同步调整所有引用标签。不要把已使用的 ID 分配给其他概念。新增学科应使用新的英文前缀。若要改动字段类型、移除字段或改变含义，应升级格式主版本并提供迁移说明。
4. 在仓库根目录运行 `npm run build:models`，再运行 `npm test`。若变更条目数量，也要更新两份 README、对应的计数测试及精简版名单。将源文件和生成结果一起提交。直接修改 `models.json` 会造成一致性检查失败。

JSON Schema 可验证字段、取值类型和 ID 格式。`node bin/cdm.js --check` 还会核对来源、同学科的 ID 前缀、全库 ID 唯一性、关联是否存在，以及提交的 JSON 是否与源文件一致。通过这些检查说明数据结构和引用可用。某条建议是否改善决策，还要用实际案例验证。
