# 骨架建模器

独立网页工具。读取骨架 catalog 和可替换风格包，导出配方、PNG、图集和 frame JSON。

```bash
python3 -m http.server 4173
```

打开 `http://localhost:4173/modeler/`。

```bash
node creature-data/validate.mjs
node modeler/test.mjs
node modeler/export-artifacts.mjs
```

契约见 `creature-data/CONTRACT.md`。`debug` 风格只是占位，不是最终美术。
