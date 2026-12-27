---
name: collate-theme
description: Use this skill whenever a page, prototype, report page, landing page or app screen for Collate should look like the matte black history boards, the look Alice calls 水银暗黑, even when no history board is being made. Triggers include "用 Collate 的样子", "水银暗黑", "做成黑板那种黑", "液态金属线", "套上 Collate 主题", "apply the Collate theme", "make it look like the boards". It installs the shared theme files (colours, fonts, the liquid-metal line) into a folder and gives the rules that keep the look intact. For an actual history board with the five boxes, use the board skill instead; this one is only the look.
---

# collate-theme

Collate 的样子，任何页面都能用：一张哑光黑的板铺满整个屏幕，只有线是液态金属。Alice 叫它“水银暗黑”。

它和 `skills/board` 是同一套样子。`board` 是做一块历史板的整套流程（聊、查、填五格、上板）；这里只拿走样子，给别的页面用。账号里的设计系统也叫 Collate，内容和这里的 `references/tokens.json` 一样。

## 装

```bash
python3 skills/collate-theme/scripts/install.py --to <页面所在的文件夹> --sample
```

它会放进去 `theme.css`、`line.js`、`metal.js`、`fonts/`（朱雀仿宋、Cormorant Garamond 和授权文本），加 `--sample` 再放一个示例页 `index.html`。同名文件已经存在时会停下，确认要覆盖再加 `--force`。

字体和 `metal.js` 在仓库里只存一份，在 `skills/board/assets/`。改它们就改那里，两边一起生效。

页面里这样接：

```html
<link rel="stylesheet" href="theme.css">
<body class="collate">
  <main class="c-board">…</main>
  <script src="metal.js"></script>
  <script src="line.js"></script>
</body>
```

先打开 `assets/sample.html`（装好后是 `index.html`）看一眼，再动手。

## 有什么

| 类名 | 是什么 |
|---|---|
| `body.collate` | 字体、字号、颜色的底 |
| `.c-board` | 板：铺满屏幕，没有框，指针处有一盏几乎看不见的灯（由 `line.js` 挂上） |
| `.c-big` | 那个大数字（Switzer 300） |
| `.c-head`、`.c-tale`、`.c-low` | 页头、一句话说明、小字。正好对应三级灰 |
| `.c-latin`、`.c-num` | 外文标题（Cormorant）、数字（Switzer，等宽） |
| `.c-tag` | 唯一的按钮样式 |
| `.c-sheet` | 浮在板上的弹层（用在 `<dialog>` 上，`<dialog>` 可以放在板里，也可以放在板外） |
| `.c-line` | 液态金属线：里面放一个 `<svg>`，给要变成金属的 `<path>` 加 `data-metal` |

颜色、字体、间距都是 CSS 变量，名字和设计系统一样：`--board`、`--ink`、`--ink-mid`、`--ink-low`、`--metal-violet`……完整的表和每个值的用处在 `references/tokens.json`。

## 液态金属线

```html
<div class="c-line" aria-hidden="true">
  <svg viewBox="0 0 100 40" preserveAspectRatio="none">
    <path data-metal d="M0 12 C 30 12, 45 12, 60 12"/>
    <path data-metal data-maybe d="M40 32 C 60 32, 72 22, 92 22"/>
  </svg>
</div>
```

- `data-metal`：画成金属。平时细而暗，指针（没有指针时是一盏慢慢游的灯）到哪里，哪里才亮、才鼓起来，白变紫再变桃。
- `data-maybe`：没查实的关系，画成一颗颗断开的小珠。
- `data-tip`：线头收成一颗圆。
- 断口就是线到那里没有了：两段路径之间留空，不画别的符号。
- 显卡用不了时，留下 svg 里的细线，页面照样能看。系统开了“减弱动态效果”时，灯不自己游，金属不自己流。

## 守住这个样子

这些是 Alice 定下的，理由在后面：

- **只有一处特别的材质，就是线。** 不加第二种金属、发光的背景、渐变色块。好看的是关系（谁接了谁、断在哪里），画面要克制，让思路露出来。
- **板铺满整个屏幕。** 不加圆角框、浅灰底和边框，她说那像手机或 iPad 的框。圆角和投影只有浮在板上的弹层有。
- **灰只有三级**：`--ink`、`--ink-mid`、`--ink-low`。三级在板上都过 4.5:1，`--ink-low` 不能再暗。
- **字体各管各的。** 中文朱雀仿宋，外文标题 Cormorant Garamond，数字和年份 Switzer，弹层里的中文兰亭黑。仿宋只管汉字（`unicode-range` 已经写好），Switzer 一律叫 `Board Latin`，因为 Alice 的 Mac 装了不全的 Switzer，直接写名字会变成粗斜体。
- **不要**：左右分栏加年份标签的 PPT 版式，一排一样的卡片，黑底彩虹丝绸和强光，图标，标签页。
- **字只写帮人看懂的。** 不写“仅供参考”，不写操作说明，不替自己解释；按钮只写具体动作。

## 要发成 artifact 或单文件时

`theme.css` 里的 Switzer 从 `cdn.fontshare.com` 加载。claude.ai 的 artifact 会拦掉外站字体，所以要发成 artifact 或打包成单文件时，把那三档 `@font-face` 换成 `data:`，再确认 `grep -c fontshare` 是 0。黑板的 `skills/board/scripts/pack.py` 现在也还没做这一步。

## 在别的 agent 里

这份说明不依赖 Claude：Codex、Gemini 或人手都可以照着跑 `install.py`，再按上面的类名写页面。要连同整个仓库一起用：`install.py` 从 `skills/board/assets/` 取字体和 `metal.js`，只拷走这一个文件夹是装不起来的。设计系统在 claude.ai 账号里，名字叫 Collate；没有它也不影响使用，值都在 `references/tokens.json`。
