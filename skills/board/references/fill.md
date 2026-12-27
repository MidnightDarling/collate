# 五格怎么落到网页上

从 `assets/blank.html` 开始。里面用【】标出了每一处要填的地方，填完一个【】都不该剩。

## 对应关系

| 五格 | 网页里的位置 |
|------|--------------|
| ① 有谁 | 每个 `data-id` 按钮：两个在 `.ends` 里，其余是 `.dot` |
| ② 谁接了谁的 | `data-from`（实线）、`data-maybe`（虚线），写对方的 `data-id`，多个用空格隔开 |
| ③ 谁说自己，谁说别人 | `.ends` 里的两个在最上面一行，`.dot` 都在下面；这一行的名字写在 `.row` |
| ④ 断在哪里 | `.ends` 的第一个是断口左边，第二个是右边；大数字写在 `.sum b` |
| ⑤ 今天补哪一笔 | `.read` 的 `data-done`、`data-done-tale` |

## 左上角 `.read`

| 位置 | 写什么 | 例子 |
|------|--------|------|
| `.sum b` | 断了多少年 | `407` |
| `.side` | 断了什么 | 没有人教 |
| `.tale` | 断口两头各发生了什么 | 1502 年保定的石刻…… |
| `data-wait` | 拉到一半时 | 还没有人教 |
| `data-done` | 拉到头时 | 有人教了 |
| `data-done-tale` | 今天补的那一笔 | 教我们的是…… |

`<input type="range">` 的 `max` 要和大数字一样，`aria-label` 写“从某年拉到某年”。

## 年份的尺子 `.plot`

| 属性 | 意思 |
|------|------|
| `data-since`、`data-until` | 真实比例从哪年到哪年，不必是整数年，刻度会自己对齐 |
| `data-step` | 每隔几年一根短刻度 |
| `data-ten` | 每隔几年一根长刻度，要能被 `data-step` 整除 |
| `data-label` | 底下写出来的年份，用空格隔开 |

公元前写负数，比如 `-44`。没有公元 0 年，所以前 44 年到公元 14 年是 57 年，不是 58。比 `data-since` 更早的点，放在尺子左边断开的地方，用 `data-at` 写位置。

## 每个点

| 属性 | 意思 |
|------|------|
| `data-id` | 英文小写短名，不重复 |
| `data-year` | 年份，写整数。没有确切年份、当源头用的点整个不写，它会待在最左边 |
| `data-at`、`data-at-small` | 只给比 `data-since` 早的点用：离左边多远，0 到 0.2；后一个是手机上的 |
| `data-h` | 上下位置，0 在上，1 在下，常用 0.15 到 0.78 |
| `data-when`、`data-who`、`data-tale` | 指到它时，左上角显示的年份、是谁、一句话 |
| `data-big` | 圈画大一点，只给最要紧的那个 |
| `data-end` | 标签往左写。靠右边的点都要加 |
| `style="--x:…;--y:…"` | 标签离点多远；`--sx`、`--sy` 只管手机 |

按钮里面，`<b>` 是标题，`<small>` 是年份，`<small>` 里的 `<i>` 是人名（手机上不显示）。

## 长卷

能滑动、能缩放的长历史。从 `examples/homer.html` 复制，比从空白页改起来快。时间短、点又密的，看 `examples/quijote.html`。

| 写法 | 意思 |
|------|------|
| `.plot` 加 `data-long` | 打开滑动和缩放。`data-step`、`data-ten`、`data-label` 不用写，刻度跟着远近自己换 |
| `data-open="350 1650"` | 打开时先看哪一段，不写就看全部；`data-open-small` 只管手机 |
| 点上加 `data-top` | 和断口两头坐在同一行，不写 `data-h` |
| `<p class="row">`、`<p class="row under">` | 上面一行和下面那片的名字 |
| `.head` 里的 `.zoom` | 缩小、放大两个按钮，先小后大 |
| `long.js` | 放在 `board.js` 前面加载 |

每个点都要有 `data-year`，也都要落在尺子上，不用 `data-at`。标签的位置由板子来排，`--x`、`--y` 不起作用；想让标签先试左边，加 `data-end`。

看的人这样动：

- 触控板横滑是走，竖滑或捏合是远近；鼠标滚轮是远近，按住拖是走，双击放大。
- 手机上单指拖，双指捏。
- 键盘 `←` `→` 走，`+` `-` 远近，`0` 看全部。
- 断口两头都在屏幕里时才能拉。

## 标题的语种

`<b>` 要标 `lang`，字体跟着语种走：

| 写法 | 用在 |
|------|------|
| `lang="zh-Hans"` | 中文，朱雀仿宋 |
| `lang="en"`、`"de"`、`"la"`、`"ru"` 等 | 外文，Cormorant Garamond，有拉丁和西里尔字母 |
| `lang="ar" dir="rtl"` | 阿拉伯文，用系统字体 |
| `lang="grc"`、`"el"` | 希腊文，用系统的 Palatino |
| `class="code"` | 编号，Switzer |

## 少见的文字

西夏文、女书这类文字，多数电脑显示不出来。要写三样：

1. 不挡路地加载字体，`text=` 里只放用到的字：

   ```html
   <link rel="stylesheet" media="print" onload="this.media='all'" href="https://fonts.googleapis.com/css2?family=Noto+Serif+Tangut&amp;display=block&amp;text=…">
   ```

2. 告诉板子字体的名字：`<style>:root { --rare: "Noto Serif Tangut"; }</style>`
3. 每个标题写好退路：`<b lang="txg" data-plain="胜相幢">…</b>`。连不上网时显示 `data-plain`。

## 出处

`<dialog>` 里按年份排，一个点一条，先写年份，再给能点开的链接。有争议就用一句话说清。

- 虚线要写明没查到什么。
- 倒数第二行写“只收了我们查过的几处”。
- 最后一行写真正的作者和日期。

## 检查

```bash
python3 scripts/check.py 某一页.html
python3 scripts/pack.py 某一页.html 成品.html
```

`check.py` 查得出算错的年数、断掉的线、接反了先后的线、超长的句子、漏填的【】。查不出史实错误，也看不出标签有没有压到线，这两样要自己看。

`pack.py` 把样式、程序和字体装进一个文件。装了 `fonttools` 和 `brotli` 时，中文字体只带用到的字；没装就整份带上，文件会大三四兆。Switzer 和少见文字的字体仍从网上加载，断网时换成系统字体或 `data-plain`。

字体的许可在 `assets/fonts/OFL.txt`，打包时会跟着进成品，不要删。
