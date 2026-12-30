# 实时吸收版 MVP 规则书（v2）
验证目标：挑怪堆、赌头目、把吸来的部位装到身上，这个过程是否好玩。一局约 5 分钟。

## 操作
- 俯视角实时。单指拖动（虚拟摇杆）移动，电脑支持 WASD。靠近自动攻击。
- 一个主动技能键，技能来自已装的主动部位（主动部位只放在头部槽，最多一个）；没有则用骨架自带的短冲刺。

## 骨架与部位
- 只有 1 副骨架，3 个槽：head / back / tail，每槽 1 个部位。
- 获得部位时暂停，玩家选择装上或放弃；槽已占用则替换。
- 部位画成简单像素色块，挂在身体对应位置。

## 怪与精华
- 4 种怪：poison_frog 毒蛙、shell_beetle 甲虫、bat 蝙蝠、fire_lizard 火蜥。
- 每种 1 个小能力 + 1 个大能力，共 8 个部位。每个部位固定属于一个槽，三个槽都要有覆盖。
- 小怪掉该种精华，跨地图累计，满 20 个获得该种小能力，计数清零。
- 清完一堆怪后按概率出现该种头目。带迹象（体型偏大的一只或巢穴）的怪堆概率更高。击败头目掉该种大能力。

## 流程
- 3 张小地图 + 1 张 Boss 图。布局固定，怪堆类型和迹象每局随机。
- 每张小图 6 堆怪，清满 3 堆（含引出的头目）后出口打开。
- 进图能看到各堆怪的类型和迹象。
- 死亡本局结束，可立即重开。

## 不做
骨架升级/切换、惊扰、提前离开、随机生成地图、局外成长。

## 配置表 /workspace/gene-pet-mvp/realtime/data/
- rules.json: { "skeleton": {"hp","speed","attack","attackInterval","attackRange","slots":["head","back","tail"],"defaultActive"}, "essenceThreshold":20, "packsPerMap":6, "packsToClear":3, "mapCount":3, "clueChance", "leaderChance", "leaderChanceWithClue", "healBetweenMaps", "mapScaling":[{"hp","attack"}] }
- monsters.json: 数组，每项 { "id","name","color","packSize","essencePerKill","hp","speed","attack","behavior", "smallPartId","bigPartId", "leader": {"name","hp","speed","attack","moves":[{"type","windup","cooldown","damage","..."}]} }
- parts.json: 数组，每项 { "id","name","monsterId","tier":"small"|"big","slot","kind":"passive"|"active","desc","effect":{"type",...},"pixels":{"shape","color"} }
- boss.json: { "name","hp","speed","attack","moves":[...] }
效果与招式类型尽量少而通用，可复用。

## 补充（29 Dec）
- 每张图最多清 3 堆。清满第 3 堆（含其头目）后，其余怪堆撤离，不能再打。
- 获得的部位与该槽已装备的部位相同时，不弹窗，只给一条不暂停的提示。
