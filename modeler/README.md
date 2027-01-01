# 像素生物建模器

独立网页工具。读取 `../creature-data/`，导出配方 JSON 和 PNG。不依赖 Godot，也不改游戏代码。

```bash
python3 -m http.server 4173
```

打开 `http://localhost:4173/modeler/`。

测试：

```bash
node creature-data/validate.mjs
node modeler/test.mjs
```

契约见 `creature-data/CONTRACT.md`。
