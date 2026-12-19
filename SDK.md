# Node.js SDK

在 Node.js 14 及以上版本中，安装后可离线运行。包内包含 [TypeScript 声明](index.d.ts)、模型库与产品研究扩展示例。没有运行时依赖。

```bash
npm install github:MrJiaTu/cross-disciplinary-models
```

## 从问题找到能核对的证据

```js
const { createLibrary } = require('cross-disciplinary-models');
const library = createLibrary();
const result = library.route('如何给订单服务安排备用数据库？');

for (const { model, reasons } of result.models) {
  console.log(model.id, model.name, reasons);
  console.log(model.questions[0], model.limitations[0]);
}
```

第一条推荐是「冗余设计」。负责人可以先核对现有服务的单点故障、故障损失和备份成本，再决定是否实施。推荐理由说明匹配依据，没有给出选择正确的概率。

## 接口约定

| 方法或属性 | 结果 |
| --- | --- |
| `createLibrary({ extensions: [] })` | 创建独立实例，参数可省略。传入已解析的 JSON 对象数组，校验失败会抛出异常。 |
| `library.version`、`library.models` | 内置库版本、包含本实例扩展的只读记录数组。 |
| `library.get(id)` | 返回模型。ID 不存在时返回 `undefined`。 |
| `library.search(query, limit?)` | 返回匹配记录数组，无匹配时为空数组。默认 10 条，范围 1–50。 |
| `library.route(question)` | 返回 `{ topics, models }`。每个推荐项为 `{ model, reasons }`，无主题时仍有通用提问。 |
| `library.related(id, depth?)` | 返回 `{ model, depth, path }` 数组。沿出边搜索，默认 1 层，范围 1–3。起点不存在时抛出异常。 |
| `library.checkReport(markdown)` | 返回格式问题列表、报告标题、基准日、结论和对账项，不写入个人复盘。 |

方法均为同步调用。查询词、问题和 ID 不能为空，数值参数必须是范围内的整数。模型对象及其嵌套字段均只读。内置条目的 `source` 提供原文文件、行号与完整名称。扩展条目的来源用 `source.extension` 标出。

## 检查报告

在仓库根目录运行下面的代码。正式使用时，将文件名换成自己的报告路径。

```js
const fs = require('fs');
const { createLibrary } = require('.');
const report = createLibrary().checkReport(fs.readFileSync('examples/review-demo.md', 'utf8'));
if (report.problems.length) {
  console.error(report.problems);
} else {
  console.log(report.base, report.verdict, report.checkpoints);
}
```

校验依据是中文 Markdown 模板。每项对账包含日期 `due` 和原文 `text`。格式通过后仍需自行检查事实、口径和判断。

## 扩展与兼容性

```js
const { createLibrary } = require('cross-disciplinary-models');
const pack = require('cross-disciplinary-models/extensions/product-research.json');
const library = createLibrary({ extensions: [pack] });
console.log(library.models.length); // 192
console.log(library.get('product-research.ab-testing').source.extension);
```

扩展包只影响显式加载它的实例。自己的 JSON 可以用 `JSON.parse(fs.readFileSync(file, 'utf8'))` 读取。只加载来源可信、内容已核对的数据。字段和引用规则见[扩展包指南](extensions/README.md)。

从 v1.x 升级时，原有命令和 189 个内置 ID 继续可用。内置模型和扩展包分别使用自己的 1.0.0 版 Schema。需要保存关联时使用 ID，推荐顺序和文字说明可能随版本调整。
