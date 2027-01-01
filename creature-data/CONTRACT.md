# Wildsplice 生物数据契约

这份契约只描述画面数据。建模器写入，游戏只读。两边可以拆成两个仓库，各自构建、测试和发布。

当前 `schema_version` 为 **1**。

## 目录

```text
creature-data/
  CONTRACT.md
  catalog.json
  schema/catalog.schema.json
  schema/recipe.schema.json
  recipes/*.json
  validate.mjs
  load.mjs
  exports/            # 建模器导出的 PNG，可选
modeler/              # 独立网页建模器，只读本目录
```

游戏工程不要把战斗数值写进这些文件。器官战斗效果继续用游戏自己的配置，通过相同的器官 `id` 关联。

## 文件

### `catalog.json`

一份总表，包含：

- `schema_version`
- `bodies`：身体核心。第一版只有 `body_pikaia`
- `organs`：器官。每个器官有 `slot`（`head` / `back` / `tail`）、`role`（`attack` / `defence` / `mobility`）、`shape`、以及 1/2/3 级尺寸
- `materials`：`bone` / `flesh` / `biomech` / `cosmic`
- `slots`：三个固定生长方向。头向前，背向上，尾向后
- `display`：游戏视口、手机横屏尺寸、整数放大倍数
- `checks`：剪影相似和器官重叠的警告阈值

像素索引：

| 值 | 含义 |
| --- | --- |
| 0 | 透明 |
| 1 | 描边 |
| 2 | 阴影 |
| 3 | 中间色 |
| 4 | 高光 |
| 5 | 功能强调色 |

建模器按形状即时栅格化，不把最终颜色写进配方。换材质只换色表和表面纹理。

### 配方 `recipes/*.json`

```json
{
  "schema_version": 1,
  "id": "sample_anomalocaris_hunter",
  "name": "奇虾猎手",
  "body": "body_pikaia",
  "material": "flesh",
  "organs": {
    "head": { "id": "head_anomalocaris_claw", "level": 2 },
    "back": { "id": "back_orthoceras_shell", "level": 2 },
    "tail": { "id": "tail_stegosaurus_spikes", "level": 2 }
  }
}
```

规则：

- 只有 `head`、`back`、`tail` 三个槽
- 槽位可以是 `null`
- 器官必须属于对应槽
- `level` 只能是 1、2、3
- 禁止嵌套嫁接、额外装饰槽、自由角度
- 使用稳定字符串 ID，不用数组下标

## 版本与兼容

- 读取方必须检查 `schema_version`
- 同一主版本内只允许增加可选字段。读取方忽略不认识的字段
- 删除字段、改 ID、改槽位含义、改索引含义，必须把 `schema_version` 加一
- 读取方遇到更高主版本应拒绝加载，并给出明确错误
- 旧配方不做自动猜测迁移

## 游戏如何读取

仓库内路径：

- 目录：`creature-data/catalog.json`
- 配方：`creature-data/recipes/<id>.json`

合并到 `main` 并完成 Pages 部署后：

- 目录：`https://bellerswang.github.io/rogue_game/creature-data/catalog.json`
- 配方：`https://bellerswang.github.io/rogue_game/creature-data/recipes/sample_anomalocaris_hunter.json`
- 建模器：`https://bellerswang.github.io/rogue_game/modeler/`

拆库之后，把上面的 Pages 地址换成建模器仓库发布的静态地址即可。游戏只依赖这些 URL 或一份拷贝下来的 JSON，不依赖建模器代码。

参考读取：

```bash
node creature-data/validate.mjs
node creature-data/load.mjs sample_anomalocaris_hunter
```

`load.mjs` 只校验并打印解析结果，不渲染、不改文件。

## 建模器

```bash
python3 -m http.server 4173
```

浏览器打开 `http://localhost:4173/modeler/`。建模器通过相对路径读取 `../creature-data/`。

导出：

- 配方 JSON
- 当前帧 PNG
- 待机 + 出击帧条

本契约与引擎无关。Godot、网页或其他运行时都可以按同一份 JSON 装配。
