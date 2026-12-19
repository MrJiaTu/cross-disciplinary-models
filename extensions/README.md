# 产品研究扩展包

遇到新用户在注册中途离开的问题时，可以按手头缺少的证据选择模型。[产品研究示例包](./product-research.json)提供三个模型，按需加载。

| 要做的决定 | 模型 | 可以先做什么 |
| --- | --- | --- |
| 是否应该让访客先预览内容 | 用户任务分析 | 邀请完成注册和中途离开的访客，分别回顾上次访问时想完成的事、遇到的障碍和替代做法。 |
| 应该修改注册页的哪一步 | 可用性测试 | 让新用户独立完成注册，记录第一次停顿、误操作或求助发生的位置。 |
| 是否向所有访客推广新版 | A/B 测试 | 预先约定激活率的计算口径、值得上线的改善幅度和可接受的投诉率上限，再随机分组比较。 |

访谈能帮助解释动机，观察能发现操作障碍。要估计改动的实际影响，还需要可比的对照组和足够的样本。模型推荐本身无法替代这些证据。

## 在命令行和 MCP 中加载

在仓库根目录试用内置示例。

```bash
node bin/cdm.js --extension extensions/product-research.json --search "可用性测试"
node bin/cdm.js --extension extensions/product-research.json --related product-research.usability-testing 2
node bin/cdm.js --extension extensions/product-research.json --recommend "怎样判断简化注册流程能否提高新用户激活率？"
```

重复指定 `--extension 文件.json` 可以加载多个包。可用于 `--model`、`--search`、`--related`、`--route`、`--recommend`、`--check-output`、`review add` 和 `mcp`。内置数据导出和图谱保持原有范围。MCP 客户端的 `args` 数组在脚本路径之后、`"mcp"` 之前加入 `"--extension", "/absolute/path/pack.json"`，再重启服务。

## 在 Node.js 中加载

在已安装 `cross-disciplinary-models` 的项目中，将示例 JSON 和 [Schema](./extension.schema.json) 放到调用脚本旁的 `extensions/` 目录，运行以下 CommonJS 代码。

```js
const { createLibrary } = require('cross-disciplinary-models');
const library = createLibrary({
  extensions: [require('./extensions/product-research.json')]
});

const result = library.route('如何通过可用性测试找出新用户在注册流程中卡住的步骤？');
const { model, reasons } = result.models[0];
console.log(model.id, reasons); // product-research.usability-testing 及推荐理由
console.log(model.questions);
```

也可以直接描述场景。例如，询问「怎样判断简化注册流程能否提高新用户激活率？」时，查看结果中的 `product-research.ab-testing`，对照它的提问检查实验设计。

## 编写自己的扩展包

1. 复制示例 JSON，保留 `$schema` 和 `schema_version`。为专业领域选择独立的 `namespace`，避免与内置模型或其他包冲突。
2. 每条模型使用固定的 `namespace.slug` 作为 `id`，例如 `product-research.usability-testing`。两段均以小写英文字母开头，可用小写字母和数字，单词间用一个连字符。修改显示名称时保留已有 ID。
3. 用 `discipline`、`name`、`description` 写清领域、模型名和原理。分别在 `applicable_scenarios`、`questions`、`limitations` 中填写具体场景、可直接提问的问题和误用边界。每个列表至少一项，内容非空且不重复。扩展条目不填内置参考库的 `source`。
4. 在 `related_models` 中列出至少一个相关模型的完整 ID，只可指向本包其他模型或[内置模型](../data/models.json)。允许引用本包后面定义的模型。自引、重复、跨包引用和悬空引用都会导致加载失败。

## 校验与冲突

先用支持 JSON Schema Draft 2020-12 的校验器检查字段、格式和列表，再用 `createLibrary` 加载准备一起使用的扩展包。加载器会核对引用，并检查以下约束。

- 每个扩展包独占一个 `namespace`，不能复用内置或其他扩展包的命名空间。模型 ID 的前缀必须与本包命名空间一致，完整 ID 全局唯一。
- 学科和名称写在一行，去掉首尾空格、加粗标记和报告标签的方括号【】。学科名不能包含分隔符「·」。内置学科使用模型库中的短名。相同学科的全半角和大小写必须一致。
- 不同学科可以各有同名模型。在同一 `discipline` 内，`name` 不能与其他模型名或内置条目的完整原名（`source.label`）冲突。比较时会忽略大小写，并统一全角与半角字符。
- 加载器自动为扩展条目添加 `source.extension`，值为包的命名空间。包内额外字段会被拒绝。遇到错误时，按消息中的字段名修正数据后再加载。
