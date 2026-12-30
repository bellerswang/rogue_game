# 基因变异肉鸽对战（Web MVP）

> 接手本项目前请先读 [docs/DESIGN.md](docs/DESIGN.md)：用户的设计意图、准则和每一版的改动原因都在里面。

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
