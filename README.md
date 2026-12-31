# 基因变异肉鸽对战（Web MVP）

> 接手本项目前请先读 [docs/DESIGN.md](docs/DESIGN.md)：用户的设计意图、准则和每一版的改动原因都在里面。

## V5 · Wildsplice / Endless Expedition

[横屏试玩](https://bellerswang.github.io/rogue_game/lab/) · [Windows x64](https://bellerswang.github.io/rogue_game/lab/Wildsplice.exe)

用 Godot 4.4.1 标准版导入 lab/project.godot，按 F5 运行。旧的 npm 开发服务器只负责 V1–V3。

地图上点按移动，也可用摇杆或 WASD。靠近后按 J、E 或 A 互动。B、手柄 X 或 BODY 检查骨架和器官。地图、事件和战前会在同一设备存档，战斗中刷新从战前继续，死亡清空本局。New Hunt 重新开始。LAB 的 Reveal map、100 EVO、Gate warp、Next stage 用于跳关。

每区有 15 只猎物。普通 +10 EVO，精英 +18，遗迹 +15。达到 100 后去右上角挑战守护者，偶数阶段还要清掉两个红色巢穴。击败后再次进入出口选择下一副骨架。森林与沼泽交替并增强。

每个器官等级占 1 点容量，最高五级。同槽替换清掉旧等级和绑定变异。双头每第三次有效攻击追击，双尾令尾技增加 75% 伤害，轻甲为器官保留更多容量。第二阶段起可在基因池为一个已成长器官变异，后选的变异覆盖前一个。没有合适的奖励可选择存精华，每次伤害额外提升 9% × 精华数平方根（总加成）。

| 操作 | 键鼠 | 手柄 | 触屏 |
| --- | --- | --- | --- |
| 选择和确认 | 方向键、回车或点击 | 方向键、A | 点卡片 |
| 移动 | WASD | 左摇杆 | 左半屏拖动 |
| 自动朝向并连续攻击 | 按住 J 或左键 | 按住 A | 按住头部技能 |
| 冲刺或反击 | 空格或右键 | B | 背部技能 |
| 震荡或拉拽 | K 或中键 | X | 尾部技能 |
| 暂停和调参 | Tab | Start | LAB |

避开红色攻击轨迹，趁 EXPOSED 进攻。黄色破防条蓄满后靠近即可吞噬，超时自动结算。先破防且全程无伤为 S，先破防为 A，先打空血量为 B。S/A/B 分别回复 55/45/35 HP，上限 120。

战斗中按 F、手柄 Y 或进入 LAB 点 Instant Kill 可以直达奖励，首领直达出口开启。秒杀显示 LAB，按 35 HP 回复。LAB 部位名称切换种类，+ 提升一级，达到五级后 Base 可重置。开局是基础咬击、翻滚和电火花。每次吸收可选猎物的两个部位，已有进化时也可继续升级一个已长出的部位。每槽只能留一种，换种类会丢掉旧部位等级，单个部位最高三级。

- Wings + Spines 冲刺结束自动射击，仍需在射程内。
- Hook + Fangs 拉近后自动咬击，趁破绽回复生命。
- Shell + Pulse 格挡成功追加震荡伤害。

LAB 可以换部位、跳关、重置当前对决、开启无敌与判定显示、调节时间倍率。五项战斗参数点 Save & Back 后保存在本机。重置对决会回满血并重置统计。

在 lab 下执行 `godot --headless --script tests.gd` 运行模拟测试。CI 用虚拟显示器额外验证实际渲染并导出 Web 单线程版和 Windows x64 单文件。

## V1–V3

手机竖屏优先的纯前端肉鸽对战：三宠轮换、四属性克制、基因触发与 6 连战。数值全部来自 `src/data/` 中的配置。

## 本地运行

```bash
npm install
npm run dev
```

```bash
npm test
npm run build
```

## 玩法

1. 从 8 只基因宠中选出 3 只出战。
2. 每回合先看敌人「下回合意图」，再释放技能或点替补换人。
3. 护盾先于 HP 吸收伤害。火 > 草 > 水 > 电 > 火，克制 ×1.5，抵抗 ×0.7。
4. 战胜后从三个盲盒中选一项：抓新宠、基因抽取、杂交变异。
5. 打穿第 6 战首领后结算。进度自动写入 `localStorage`。

点宠物或基因芯片可查看完整说明。

## 实时吸收版

站点根路径仍是原来的回合制对战。实时俯视角吸收玩法在 `/realtime/`：

```bash
npm run dev
```

然后打开 `http://localhost:5173/realtime/`。构建后对应 `dist/realtime/index.html`。数值来自 `src/realtime/data/`。

## 狩猎决斗版

第三种玩法在 `/hunt/`：一对一读招、破防吞噬、部位盲盒。

```bash
npm run dev
```

然后打开 `http://localhost:5173/hunt/`。构建后对应 `dist/hunt/index.html`。数值来自 `src/hunt/data/` 的正式配置表，结算以 `EFFECTS.md` 为准。调试首领战可打开 `http://localhost:5173/hunt/?debug=boss`。

## GitHub Pages

仓库已包含 `.github/workflows/deploy.yml`。Vite `base` 为 `./`，同一份构建可部署在项目页或任意静态目录。

启用方式：

1. 打开 GitHub 仓库 **Settings → Pages**
2. **Build and deployment → Source** 选择 **GitHub Actions**
3. 将本分支合并到 `main`，或在 Actions 里手动运行 **Deploy to GitHub Pages**
4. 部署完成后访问 `https://bellerswang.github.io/rogue_game/`

工作流会先执行 `npm test` 与 `npm run build`，再把 `dist/` 发布到 Pages。
