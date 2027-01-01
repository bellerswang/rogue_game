# Wildsplice 生物数据契约

这份契约把**骨架功能层**和**风格包**完全分开。建模器写入，游戏只读。两边可以拆成两个仓库。

当前 `schema_version` 为 **2**。版本 1 把颜色、材质和外形写在同一份 catalog 里，属于破坏性变更，读取方必须拒绝 v1，不做自动迁移。

## 目录

```text
creature-data/
  CONTRACT.md
  catalog.json                 # 只含骨架、器官功能数据
  styles/index.json
  styles/<style_id>/style.json # 只含外观
  schema/
  recipes/*.json
  validate.mjs
  load.mjs
  exports/
modeler/
```

## 骨架层 `catalog.json`

骨架数据不得出现颜色、纹理或最终像素外形。它只描述结构和战斗几何。

每个 skeleton 包含：

- `locomotion`：`swim` / `walk` / `flap` / `paddle` / `jet` / `pulse`
- 可选 `locomotion_cycle`：帧数、速度和循环名称
- `max_organs` 与 `slots`
- 每个 slot 的 `type`、`socket`、固定生长方向、`max_length`、`envelope`
- `core` 尺寸包络
- `joints` 层级
- `level_size`：器官 1/2/3 级在这副骨架上的尺寸倍率

当前七副骨架：

| id | 运动 | 槽位 |
| --- | --- | --- |
| `skel_swimmer` | swim | head, back, tail |
| `skel_crawler` | walk | head, back, tail |
| `skel_flyer` | flap | head, back, tail |
| `skel_myriapod` | walk | head, back |
| `skel_arthropod` | paddle | head, back, tail |
| `skel_cephalopod` | jet | head, back |
| `skel_drifter` | pulse | top, bottom |

`top` / `bottom` 是 schema v2 新增的可选槽位类型，旧的 head/back/tail 含义不变。多足骨架仍然没有尾槽。头足骨架的长锥壳是身体本身，所以只有头、背两槽。

器官声明：

- `slot_types`：能装进哪种槽
- `skeletons`：能装上哪几副骨架
- `role`：attack / defence / mobility，这是功能分类，不是颜色
- 每一级的 `length`、`bulk`、`reach`、`hitbox`、`hurtbox`
- `anim.idle` / `anim.attack`（windup、strike、recover、extend）/ `anim.hit`

配方：

```json
{
  "schema_version": 2,
  "id": "sample_swimmer_loaded",
  "skeleton": "skel_swimmer",
  "style": "debug",
  "material": "flesh",
  "organs": {
    "head": { "id": "head_anomalocaris_claw", "level": 2 },
    "back": { "id": "back_orthoceras_shell", "level": 2 },
    "tail": { "id": "tail_stegosaurus_spikes", "level": 2 }
  }
}
```

槽位必须和该骨架的 slots 完全一致，没有的槽不要写。`max_organs` 限制可吸收器官数量。换骨架时，不兼容的器官必须卸下。

## 风格包 `styles/<style_id>/style.json`

风格包不得包含 hitbox、hurtbox、reach、locomotion、joints、slots、skeletons 或 max_organs。

风格包作者需要提供：

1. `id`、`schema_version`
2. 每种材质的身体色和 attack/defence/mobility 色：`outline`、`fill`、`shade`、`highlight`
3. `outline_px`、`shading`（`flat` 或后续规则名）
4. 可选 `texture`
5. `shapes.cores`、`shapes.organs`、`shapes.limbs`：绘制种类，或以后改成 sprite 源
6. 如使用 sprite，把 PNG 放在同一风格目录，并在 shape 里写相对路径

当前占位风格是 `debug` 和 `debug_alt`。正式风格包是 `lithic`（石印纪）。

`schema_version` 仍为 2。新增骨架、槽位类型和器官都是可选扩展，旧配方继续可读。lithic 只增加可选字段，旧风格包继续可读：

- `pipeline: "indexed16"`
- 材质使用 16 色 `palette`，不再要求 `body` / `roles`
- `shapes.cores` 可写头、躯干、尾根、眼睛、嘴线和肢体尺寸
- `shapes.organs` 可写形状种类和每级参数
- 可选 `sprites`，`draw: "sprite"` 时按索引行贴图

骨架 catalog 仍然不含颜色和外形。

建模器可以用任意骨架搭配任意已登记风格包。

## 动画与导出

每一帧导出：

- 像素
- `sockets`：root 和各 slot / joint 的整数坐标
- `hitbox`、`hurtbox`
- `phase`：idle / windup / strike / recover / hit

`exportAtlas` 生成一张横排图集和对应 frame JSON。游戏用 sockets 挂特效，用 hitbox 做判定。

校验器会报告：

- 器官超出 slot envelope
- 器官重叠超过阈值
- 两套装配剪影过于相似
- 器官超过 `max_length`
- 器官不适合该骨架或槽位

## 版本与兼容

- 读取方必须检查 `schema_version`
- v2 读取方拒绝 v1
- 同一主版本内只允许增加可选字段
- 删除字段、改 ID、改槽位含义必须升主版本

## 游戏如何读取

- `creature-data/catalog.json`
- `creature-data/styles/index.json`
- `creature-data/styles/<style_id>/style.json`
- `creature-data/recipes/<id>.json`

合并到 `main` 并完成 Pages 部署后：

- https://bellerswang.github.io/rogue_game/creature-data/catalog.json
- https://bellerswang.github.io/rogue_game/modeler/

```bash
node creature-data/validate.mjs
node creature-data/load.mjs sample_swimmer_loaded
python3 -m http.server 4173
```
