# 狩猎版 MVP：效果、招式与状态结算说明

配套文件：`rules.json`、`prey.json`、`parts.json`、`absorb.json`。SPEC 没有规定字段名，本版字段由数值侧定义，结算细节以本文为准。校验与时长估算见 `../balance/validate.py`。

## 0. 单位与通用规则

| 量 | 单位 | 说明 |
|---|---|---|
| 时间：duration、windup、active、recovery、gap、cooldown、各类 Duration、Window、airDuration、airBeforeDive、invulnerable、hurtInvulnerable、hitstop、comboReset、downDuration、selfRoot、selfRecovery、landRecovery、appearDelay | 秒 | 只计游戏时间。吸收选择界面暂停时，所有计时停止 |
| 距离：range、radius、distance、width、attack 的 range、knockback、arena、dodge.distance | 格 | 1 格建议 32 像素。距离默认指双方中心点的直线距离，判定时目标半径计入：中心距 ≤ 距离 + 目标 radius 即算够到 |
| speed | 格/秒 | |
| arc、angle、frontArc | 度 | 以朝向为中心的总夹角 |
| damagePercent、breakPercent | 百分数 | 25 表示 ×0.25 |
| 概率 grades.* | 百分数 | 同一评级三项之和为 100 |
| hp、damage、break、breakMax | 整数点 | |

- **随机只出现在输入**：猎物掉落二选一（`dropPick: uniform`，两个候选各 50%），以及吸收结果（正常/变异/融合）。战斗中的伤害、命中、破防、选招、状态全部确定，没有暴击、闪避率或伤害浮动。
- **没有防御力**。减伤只有三种来源：正面硬壳、格挡、无敌。
- **取整**：所有百分比修正向下取整，但原本大于 0 的伤害或破防修正后最低为 1。多个倍率连乘后只取整一次：`floor(基础值 × 各倍率之积 + 1e-9)`。
- **整数保证**：所有配置数值都是整数或一位小数的秒数。

## 0.1 开局选部位 `rules.startChoice` 与推荐顺序

`rules.startChoice` 位于 `rules.json` 顶层，示例：

```json
"startChoice": {
  "count": 3,
  "pool": ["pincer", "shell", "wings", "tentacle", "tongue"],
  "pick": 1,
  "distinct": true,
  "required": true,
  "pause": true,
  "autoEquip": true
}
```

- 每局开始、进入竞技场之前执行一次。重开一局时重新抽取。
- `pool`：候选池，5 个不同的基础部位 ID。
- `count`：从 `pool` 中均匀随机抽出的数量，3。`distinct` 为 true 表示同一次抽出的 3 个互不重复。
- `pick`：玩家必须选择的数量，1。`required` 为 true 表示不能跳过。
- `pause`：选择界面期间暂停游戏计时。
- `autoEquip`：选中的部位直接装入它对应的槽位，立即可用，并计入 `player.startParts` 之后的装备。`player.startParts` 保持空数组，避免重复给予。
- 开局获得的部位视为普通装备，之后可以参与融合，也可以被新吞噬的部位替换。开局选择不回血，不触发吸收评级。

`rules.recommendedFirstPreyId`（`iron_beetle`）：上手关。开局在地图上标记这只猎物为推荐目标，并显示提示；玩家仍可按 SPEC 自己决定先打谁。铁甲虫出生点 `rules.arena.preySpawns[0]` 离玩家出生点最近。`preySpawns` 的顺序与 `prey.json` 中 `role: prey` 的顺序一致。

## 0.2 地图预览字段 `drops` 与 `weakTo`

- 每只猎物和首领都有这两个字段，都是 `parts.json` 中的部位 ID 数组。地图预览直接读取它们，显示对应部位名称。
- `drops`：吞噬后实际从中均匀随机的基础部位列表，预览与吸收结算读取同一字段。每个基础部位可能再变成 `absorb.json` 中对应的变异部位，或按配方融合；预览只需列出基础部位。首领 `drops` 为 `[]`，吞噬首领后本局胜利，不再获得部位。
- `weakTo`：克制该猎物的全部部位 ID，包括基础部位、对应的变异部位和具有对应效果的融合部位。
  - 正面硬壳：钳子、巨钳、俯冲抓取、钳壳。
  - 飞行：翅膀、骨翼、长舌、倒钩舌、俯冲抓取、跃空长舌、感知长舌。
  - 隐身：触须、缠绕触须、感知长舌。
  - 首领有三种特性，所以列出上述全部部位。硬壳和尖刺壳是通用防御，不列为克制。
- 战斗结算判断“是否为克制部位”时读取 `weakTo`。`counterPartIds` 是为兼容旧引擎保留的同值字段，内容必须与 `weakTo` 完全相同。新引擎优先读取 `weakTo`；若旧数据没有 `weakTo`，才回退到 `counterPartIds`。
- 首领的钳类克制仍受 `traits.flipLimit` 限制：只有在破防倒地或收招破绽时才能掀翻。

## 1. 玩家

### 1.1 三段普攻 `player.combo`
- 手动按普攻键。第 1、2、3 段依次为数组第 1、2、3 项。每段从按下起持续 `duration` 秒，期间不能移动、不能再次普攻、不能使用部位技能；可以按闪避取消当前段（已经打出的命中不撤销）。
- 命中判定发生在该段开始后 `windup` 秒：玩家朝向的 `arc` 度扇形内、距离 ≤ `range` 的猎物受到 `damage`，并按第 3 节增加破防。命中后猎物被推开 `knockback` 格（猎物处于翻倒、倒地时不推开）。
- 一段结束后 `comboReset` 秒内再按普攻，进入下一段；第 3 段之后或超时后回到第 1 段。
- 连段时间：第 1 段命中在 0.10 秒，第 2 段在 0.56 + 0.10 = 0.66 秒，第 3 段在 1.12 + 0.10 = 1.22 秒，第 3 段在 1.74 秒结束。因此 1.6–1.8 秒的破绽窗口够打完整 3 段普攻。铁甲虫和首领有正面硬壳，即使先花 0.3 秒绕到背后，1.8 秒内仍能打出 3 段。
- 普攻属于**地面攻击**：目标处于 `airborne` 且玩家不处于 `airborne` 时，普攻挥空，不造成伤害也不加破防。目标处于 `invisible` 且没有被显形时，同样挥空。

### 1.2 闪避 `player.dodge`
- 朝移动方向位移 `distance` 格，历时 `duration`。开始后的 `invulnerable` 秒内不受任何伤害。
- 闪避结束后开始 `cooldown` 计时。闪避可以取消普攻和部位技能的后摇。

### 1.3 受击
- 玩家每次被扣 HP 后获得 `hurtInvulnerable` 秒无敌。被无敌、格挡或弹反完全挡掉的攻击不触发这段无敌。
- 玩家 HP 最低为 0，HP = 0 本局结束。
- `hitstop` 是命中时双方停顿的表现时间，计入游戏时间，不改变任何数值。

### 1.4 朝向与正面 `facing.frontArc`
- 从目标中心指向攻击者中心的方向，与目标朝向的夹角 ≤ `frontArc` / 2（即 60 度）时，这次攻击算**正面**命中；否则算侧面或背面。
- 猎物在 gap 和 recovery 期间会转身面向玩家，转身速度不限，所以玩家要打背面需要绕到背后，或者等它冲锋冲过头。

## 2. 猎物与首领通用

- `prey.json` 是数组，`role` 为 `prey` 的 3 只是猎物，`boss` 的 1 只是首领。三只猎物同时在场，各自待在出生点附近；玩家进入某只猎物 6 格内，它开始按 `movePattern` 循环出招。首领在三只猎物都被吞噬、经过 `boss.appearDelay` 秒后出现。
- `movePattern` 是招式 `id` 的循环顺序，确定不变。
- 每招依次经历：**windup 蓄力 → active 出招 → recovery 收招破绽 → gap 间隔**，然后进入下一招。
  - windup：显示预警（方向线、范围圈或落点），猎物不移动。
  - active：招式生效，见第 5 节。
  - recovery：猎物不能移动、不能出招、不转身。此时是**破绽期**。
  - gap：猎物以 `speed` 缓慢接近或调整位置，不攻击，没有接触伤害。
- 猎物被掀翻、定身、硬直、倒地时，当前招式中断，循环暂停；状态结束后从下一招继续。
- 猎物没有接触伤害，只有招式造成伤害。

### 2.1 特性 `traits`
- `frontArmor`：不为 null 时，正面命中的伤害 × `damagePercent`%，破防 × `breakPercent`%。侧面、背面命中不受影响。目标处于 `flipped` 时硬壳失效。
- `flight`：不为 null 时，该猎物的某些招式会让自己进入 `airborne`。
- `stealth`：不为 null 时，该猎物的某些时段会进入 `invisible`，地上留下脚印（`footprints`），脚印只是表现，不改变判定。

### 2.2 首领专属掀翻限制 `traits.flipLimit`
只有首领配置了 `traits.flipLimit`；没有这个字段的猎物（铁甲虫等）继续使用默认掀翻规则。

| 字段 | 当前值 | 含义 |
|---|---|---|
| `allowedPhases` | `["breakDown", "recovery"]` | 首领只在破防倒地或收招破绽时可被掀翻 |
| `damagePercent` | 150 | 翻倒期间受到的伤害 × 150%（×1.5）；普通甲虫为 ×2 |
| `breakPercent` | 150 | 翻倒期间受到的破防 × 150%（×1.5）；普通甲虫为 ×2 |
| `maxDuration` | 1.5 | 单次翻倒最长秒数 |

- 适用于所有会施加 `flipped` 的部位：钳子、巨钳（`grab`）、俯冲抓取（`leap` 且 `grab: true`）、钳壳弹反（`guard` 且 `parryFlip: true`）。没有新增 effect、move 或 status 类型。
- 掀翻条件以本次掀翻命中结算**之前**首领所处的阶段为准；若这次命中本身让首领破防倒地，也允许掀翻。
  - `breakDown` 指破防条满导致的破防倒地。HP 归 0 的力竭倒地不属于 `breakDown`。
  - `windup`、`active`、空中停留、`gap`，以及弹反造成的 `staggered`，都不能直接掀翻首领。
  - 界面应在首领可以被掀翻时显示明确提示，例如“可掀翻”。
- 不满足条件时：本次攻击如果命中，照常造成伤害和破防，技能进入冷却，部位自身的僵直照常发生。首领不进入 `flipped`，也不改为 `rooted`，当前招式不被这次掀翻中断。俯冲抓取命中空中首领时同样如此，首领继续滞空。
- 翻倒期间正面硬壳失效。首领翻倒期间的破防只用 `flipLimit.breakPercent`，不再乘 `break.counterMultiplier` 或 `break.recoveryMultiplier`，即使这次命中来自克制部位或玩家滞空。弱点加成仍在之后相加。
  - 可选字段 `skillBreakPercent`（首领当前为 100）：首领尚未翻倒时，钳类部位（钳子、巨钳、俯冲抓取、钳壳反刺）对首领的那一次命中，用 `skillBreakPercent`% 代替 `break.counterMultiplier`。破绽期仍乘 `break.recoveryMultiplier`。例如钳子在破绽期命中首领：8 × 2 × 100% = 16 点破防。该字段只影响首领，其他部位不受影响；省略时按普通克制倍率计算。
- 实际翻倒时间 = `min(部位的 flipDuration, maxDuration)`。
- 破防倒地期间被掀翻：首领保持破防倒地，原有的 3 秒倒计时不重置、不延长；倒计时结束仍未被吞噬时，破防倒地和翻倒一起结束，首领站起来。
- 钳壳弹反首领时，如果首领当前不能被掀翻：照常挡住攻击并造成反刺伤害和破防，首领只进入普通弹反 `staggered`，持续 `parryStagger` 秒，不会被掀翻。

## 3. 破防、倒地与吞噬

- 每只猎物有破防条，上限 `breakMax`，开场为 0。破防只增不减，除非破防倒地后没被吞噬（见下）。
- 玩家的一次命中增加的破防 = `break`（普攻段或部位技能的 `break`），然后依次修正：
  1. 命中发生在猎物的 **recovery 破绽期**，或猎物处于 `staggered`：× `break.recoveryMultiplier`。猎物处于 `flipped` 时不叠加这一条。
  2. 这次命中来自**克制该猎物的部位**（部位 id 在猎物 `weakTo` 中），或者命中时猎物处于 `flipped`，或者玩家处于 `airborne` 且装备着克制该猎物的翅膀类部位（玩家滞空中的普攻算作借助该部位命中）：× `break.counterMultiplier`。多个条件同时满足也只乘一次。
  3. 正面硬壳：× `breakPercent`%。
  4. 弱点加成：见 `reveal`。
  - 倍率 1、2 相乘。例如破绽期用克制部位命中：×2 ×2 = ×4。
  - 目标有 `traits.flipLimit` 且处于 `flipped` 时，第 1、2 条改为只乘 `flipLimit.breakPercent`%，见 2.2 节。
- 伤害的修正只有：正面硬壳 × `damagePercent`%、`flipped` × 2（有 `flipLimit` 时为 `flipLimit.damagePercent`%）、弱点加成。破绽期本身不增加伤害。
- 破防条满（≥ breakMax）：猎物进入 `downed`，持续 `break.downDuration` 秒。这是**破防倒地**。
- 猎物 HP 归 0：同样进入 `downed`，但**不会自己起来**，直到被吞噬。这是**力竭倒地**。若同一次命中同时让破防满和 HP 归 0，按破防倒地算。
- 吞噬：猎物 `downed` 且玩家距离 ≤ `break.devourRange` 时按吞噬键，立即吸收。
- `missedDevour: standUpBreakReset`：破防倒地 3 秒内没有吞噬，猎物站起来，破防条清零，HP 不变，继续战斗。
- 吞噬后玩家回复 `absorb.healOnDevour` HP，不超过 `player.hp`。首领被吞噬后本局胜利，不回复。

## 4. 吞噬评级 `rating`

本场“受击次数”= 本场战斗中玩家 HP 实际减少的次数（被闪避、格挡、弹反、无敌挡掉的不算）。
- 力竭倒地后吞噬：评级 = `hpEmptyGrade`（B）。
- 破防倒地后吞噬：
  - 受击次数 ≤ `sMaxHitsTaken`（2）→ S
  - 受击次数 ≤ `aMaxHitsTaken`（5）→ A
  - 否则 → B

## 5. 招式类型 `move.type`

所有招式共有：`id`、`name`、`type`、`windup`、`active`、`recovery`、`gap`、`damage`、`selfState`。蓄力为 0.9–1.3 秒；有伤害的招式（包括首领）每次造成 4–6 点伤害，夜蝠起飞不攻击，伤害仍为 0。所有攻击招式的收招破绽至少能打 3 段普攻。`selfState` 表示这一招让猎物进入的状态，null 表示不变。

### `charge`
- windup 开始时锁定朝玩家的方向，显示宽 `width` 的直线预警，长度 `distance`。
- active 期间沿锁定方向以 `speed` 冲刺，最多 `distance` 格，碰到竞技场边界提前结束并直接进入 recovery。
- 冲刺路径上碰到玩家（玩家中心到路径的距离 ≤ width / 2 + 玩家 radius）造成一次 `damage`，同一次冲刺只命中一次。
- 参数：`distance`、`speed`、`width`。

### `slam`
- windup 开始时锁定朝向，显示半径 `radius`、夹角 `angle` 的扇形预警；`angle` = 360 时是以自身为中心的圆。
- active 开始的瞬间判定一次：范围内的玩家受到 `damage`。
- 参数：`radius`、`angle`。

### `line`
- windup 开始时锁定朝玩家的方向，显示长 `range`、宽 `width` 的直线预警。
- active 开始的瞬间判定一次：线上的玩家受到 `damage`。
- `hideDuringGap`：为 true 时，这一招的 gap 期间猎物隐身。
- 参数：`range`、`width`、`hideDuringGap`。

### `takeoff`
- windup 是起飞预警。windup 结束时猎物进入 `airborne`，持续 `active + airDuration` 秒，然后落地，直接进入下一招（recovery 和 gap 为 0）。
- `damage` 为 0，起飞本身不攻击。
- 参数：`airDuration`。

### `dive`
- 夜蝠的 dive：开始时已在空中。windup 期间在玩家当时的位置显示半径 `radius` 的落点圈，之后不跟随。windup 结束时俯冲到落点，active 结束时落地，落点圈内的玩家受到 `damage`。recovery 期间在地面。
- 首领的 sky_dive 带 `airBeforeDive`：windup 结束时先起飞，在空中停留 `airBeforeDive` 秒，期间落点圈跟随玩家；随后锁定落点并俯冲，active 结束时落地造成 `damage`。这段空中时间计入本招，不额外延长 windup。
- 参数：`radius`、可选 `airBeforeDive`。

### `vanish`
- windup 期间可见，显示预警闪光。windup 结束时进入 `invisible`，持续 `active` 秒。
- 隐身期间猎物以 `speed` × 1.5 移动到玩家身边，active 结束的瞬间显形并攻击：距离 ≤ `range`、位于朝向 `width` 宽的线上的玩家受到 `damage`。攻击方向是显形瞬间朝向玩家的方向，显形前 0.3 秒在地上显示攻击方向。
- recovery 期间可见。`hideDuringGap` 为 true 时 gap 期间再次隐身。
- 参数：`range`、`width`、`hideDuringGap`。

## 6. 部位

- `category`：`base` 基础、`mutation` 变异、`fusion` 融合。`family` 表示它属于哪个基础部位的系列，变异的 family 等于原基础部位 id。
- `slot`：head / back / tail。`kind`：active 主动（按对应槽位的技能键释放），passive 被动（一直生效）。
- 主动部位的冷却写在 `effect.cooldown`，成功释放的瞬间开始计时。装上时就绪。冷却中按键无效。
- `drawback`：变异的代价，null 表示没有。`speedAdd` 在装备期间加到移动速度上；`selfRoot`、`selfRecovery`、`landRecovery` 是使用后玩家不能移动、攻击、放技能的时间，可以被闪避取消。
- `pixels.layers` 列出外观图层，融合部位有两个图层，分别来自两个原料部位。

## 7. 部位效果类型 `effect.type`

### `grab`（钳子、巨钳）
- 对朝向 `arc` 度、距离 ≤ `range` 的目标造成 `damage` 和 `break`。
- 目标有正面硬壳（`traits.frontArmor` 不为 null）：进入 `flipped`，持续 `flipDuration` 秒。目标有 `traits.flipLimit` 时，还要遵守 2.2 节的首领限制。
- 目标没有正面硬壳：进入 `rooted`，持续 `holdDuration` 秒。
- `selfRoot`（可选）：使用后玩家僵直这么久。
- 参数：`cooldown`、`range`、`arc`、`damage`、`break`、`flipDuration`、`holdDuration`、可选 `selfRoot`。

### `guard`（硬壳、尖刺壳、钳壳）
- 释放后 `guardDuration` 秒内，玩家**正面**来的伤害变为 0。背面来的攻击不能格挡。格挡期间可以缓慢移动（速度减半）。
- 释放后 `parryWindow` 秒内被正面命中 = **弹反**：这次伤害为 0，攻击者进入 `staggered`，持续 `parryStagger` 秒。硬直期间视为破绽期。
- 弹反时攻击者额外受到 `reflectDamage` 伤害和 `reflectBreak` 破防（为 0 则没有）。
- `parryFlip` 为 true（钳壳）：弹反时攻击者若有正面硬壳则改为 `flipped`，持续 `flipDuration`；否则改为 `rooted`，持续 `holdDuration`。翻倒或定身取代硬直。目标有 `traits.flipLimit` 时，遵守 2.2 节。
- 参数：`cooldown`、`guardDuration`、`parryWindow`、`parryStagger`、`reflectDamage`、`reflectBreak`、可选 `parryFlip`、`flipDuration`、`holdDuration`。

### `leap`（翅膀、骨翼、俯冲抓取、跃空长舌）
- 朝移动方向位移 `distance` 格，玩家进入 `airborne`，持续 `airborneDuration` 秒。
- 玩家 airborne 期间：普攻和部位技能可以命中 airborne 的猎物；地面招式（charge、slam、line、vanish 的落地攻击）打不中玩家。dive 的落点砸地属于地面招式。
- `damage` > 0（骨翼）：落地瞬间对周围 `landRadius` 格内的目标造成 `damage` 和 `break`。这是从空中砸下的攻击，可以命中仍在空中的猎物。
- `landRecovery`：落地后玩家硬直这么久。
- `grab` 为 true（俯冲抓取）：落地时对落点 1.5 格内的目标结算一次 `grab`，使用本效果的 `damage`、`break`、`flipDuration`、`holdDuration`。若目标在空中且没有正面硬壳，改为把它拽到地面并进入 `grounded`，持续 `groundDuration` 秒。滞空期间玩家可以普攻空中目标。目标有 `traits.flipLimit` 时，遵守 2.2 节。
- `tongue`（跃空长舌）：起跳同时朝起跳方向伸出长 `tongue.range`、宽 `tongue.width` 的舌头，造成 `tongue.damage` 和 `tongue.break`。命中 airborne 目标时，它被拽到地面并进入 `grounded`，持续 `tongue.groundDuration`。不会把目标拉近。
- 参数：`cooldown`、`distance`、`airborneDuration`、`damage`、`break`、`landRecovery`、可选 `landRadius`、`grab`、`flipDuration`、`holdDuration`、`tongue`。

### `reveal`（触须、缠绕触须；感知长舌的 `effect.reveal`）
- 被动。半径 `radius` 格内处于 `invisible` 的猎物被显形：玩家能看到它，并且能打中它。离开半径后恢复隐身。
- 被显形的猎物身上标出弱点。玩家对**带弱点的目标**的每次命中，伤害 + `weakPointDamageAdd`，破防 + `weakPointBreakAdd`，在所有倍率之后相加。只有本来会隐身的猎物（变色蜥、首领）会被标出弱点。
- 参数：`radius`、`weakPointDamageAdd`、`weakPointBreakAdd`。

### `pull`（长舌、倒钩舌、感知长舌）
- 朝玩家朝向伸出长 `range`、宽 `width` 的舌头，命中线上第一个目标，造成 `damage` 和 `break`，并把它拉到玩家面前 1.2 格处。
- 目标处于 airborne：改为把它拽到地面，进入 `grounded`，持续 `groundDuration` 秒，然后拉到面前。
- 目标处于 flipped 或 downed 时不会被拉动，但仍受伤害和破防。
- `selfRecovery`：收回舌头后玩家硬直这么久。
- `reveal`（感知长舌）：同时具有 reveal 被动。
- 参数：`cooldown`、`range`、`width`、`damage`、`break`、`groundDuration`、`selfRecovery`、可选 `reveal`。

## 8. 状态类型 `status`

| 状态 | 施加者 | 效果 |
|---|---|---|
| `airborne` | takeoff、dive、玩家 leap | 猎物：地面攻击打不中，除非攻击者自己 airborne。玩家：见 leap |
| `grounded` | pull、跃空长舌的 tongue | 猎物被强制留在地面，期间不会起飞；再次起飞类招式会被跳过。可以被正常命中 |
| `invisible` | vanish、hideDuringGap | 玩家的攻击打不中，除非被 reveal 显形。windup 预警照常显示 |
| `flipped` | grab、俯冲抓取、钳壳弹反 | 猎物仰面倒地，不能行动，正面硬壳失效，受到的伤害 ×2，破防 × `counterMultiplier`。首领使用 `traits.flipLimit` 的倍率，见 2.2 节 |
| `rooted` | grab 对没有硬壳的目标、钳壳弹反 | 猎物不能移动、不能出招，可以被正常命中，没有伤害加成 |
| `staggered` | 弹反 | 猎物硬直，不能行动，期间视为破绽期（破防 × `recoveryMultiplier`） |
| `downed` | 破防满或 HP 归 0 | 倒地，可以被吞噬。见第 3 节 |
| `guarding` | 玩家 guard | 玩家正面来的伤害为 0 |

- 同一目标同一状态再次施加时，持续时间刷新为两者中较长的剩余时间，不叠加。
- flipped、rooted、staggered 都会中断猎物当前招式。

## 9. 吸收 `absorb.json`

- 吞噬后先按第 4 节得到评级，再按 `grades[评级]` 的百分数随机结果类型：`normal`、`mutation`、`fusion`。
- 然后从该猎物的 `drops` 中均匀随机一个基础部位，记为“本次部位”。首领 `drops` 为空，不触发吸收。
- **normal**：获得本次部位。
- **mutation**：获得 `mutationOf[本次部位]`。
- **fusion**：在 `recipes` 中找一条配方，满足：原料之一的 family 等于本次部位的 family；另一原料的 family 等于玩家当前任一已装备部位的 family（`fusionUsesFamily: true`，所以装备着变异版本也算）。
  - 找到一条：获得配方的 `result`。找到多条：按 `recipes` 数组顺序取第一条。
  - 一条都没有（包括身上没有任何部位）：按 `fusionFallback` 改为 mutation。
- 融合装上时，占据结果部位的 `slot`；身上作为原料的那个已装备部位被消耗移除。若结果槽位原本是另一个部位（不是原料），按普通替换处理，玩家左右对比后决定。融合结果本身也弹出装上/放弃选择。
- 放弃部位不改变当前装备。
