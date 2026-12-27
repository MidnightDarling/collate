#!/usr/bin/env python3
"""查一块板填得对不对：年数、关系、句子长短、漏填的地方。

用法：python3 check.py 某一页.html [更多页面]
有错误时退出码为 1。史实和画面要自己看，这里查不了。
"""
from __future__ import annotations

import math
import sys
from html.parser import HTMLParser
from pathlib import Path

LONGEST = 49  # 一行放得下的字数；一个西文字母或数字算半个字
VOID = {"meta", "link", "input", "br", "img", "stop", "hr"}


class Page(HTMLParser):
    """只收板子用得到的东西。"""

    def __init__(self) -> None:
        super().__init__()
        self.points: list[dict] = []
        self.ends: list[dict] = []
        self.plot: dict = {}
        self.read: dict = {}
        self.range: dict = {}
        self.text = {"sum": "", "side": "", "tale": ""}
        self.links = 0
        self.zoom = 0
        self.scripts: list[str] = []
        self._open: list[tuple[str, set]] = []

    def _inside(self, name: str) -> bool:
        return any(name in classes for _, classes in self._open)

    def handle_starttag(self, tag: str, attrs: list) -> None:
        a = {k: v or "" for k, v in attrs}
        classes = set(a.get("class", "").split())
        if "plot" in classes:
            self.plot = a
        if "read" in classes:
            self.read = a
        if a.get("type") == "range":
            self.range = a
        self.zoom += tag == "button" and self._inside("zoom")
        if tag == "script":
            self.scripts.append(a.get("src", "").rsplit("/", 1)[-1])
        if "data-id" in a:
            self.points.append(a)
            if self._inside("ends"):
                self.ends.append(a)
        if tag == "a" and any(t == "dialog" for t, _ in self._open):
            self.links += 1
        if tag not in VOID:
            self._open.append((tag, classes))

    def handle_endtag(self, tag: str) -> None:
        if tag in VOID or all(t != tag for t, _ in self._open):
            return
        while self._open.pop()[0] != tag:
            pass

    def handle_data(self, data: str) -> None:
        if not self._open:
            return
        if self._open[-1][0] == "b" and self._inside("sum"):
            self.text["sum"] += data
        for name in ("side", "tale"):
            if self._inside(name):
                self.text[name] += data


def width(text: str) -> float:
    return sum(0.55 if ord(c) < 0x2E80 and c not in "“”—…" else 1 for c in text)


def whole(value: str | None) -> int | None:
    try:
        return int(value or "")
    except ValueError:
        return None


def number(value: str | None) -> int | float | None:
    """尺子的两头不必是整数年：1899.5 也行。整数照样写成整数。"""
    try:
        n = float(value or "")
    except ValueError:
        return None
    if not math.isfinite(n):
        return None
    return int(n) if n.is_integer() else n


def span(first: int, last: int) -> int:
    """两个年份隔多少年。没有公元 0 年，跨过公元前后要少算一年。"""
    return last - first - (first < 0 < last)


def check_gap(page: Page) -> list[str]:
    if len(page.ends) != 2:
        return [f"断口要有两头，.ends 里现在有 {len(page.ends)} 个"]
    years = [whole(p.get("data-year")) for p in page.ends]
    if None in years:
        return ["断口两头都要写 data-year"]
    gap, out = span(*years), []
    if gap <= 0:
        out.append(f"断口右边（{years[1]}）要比左边（{years[0]}）晚")
    if page.text["sum"].strip() != str(gap):
        out.append(f"大数字写的是 {page.text['sum'].strip()}，两头隔了 {gap} 年")
    if page.range.get("max") != str(gap):
        out.append(f"range 的 max 是 {page.range.get('max')}，应该是 {gap}")
    return out


def check_ruler(page: Page) -> list[str]:
    since, until = (number(page.plot.get(f"data-{k}")) for k in ("since", "until"))
    step, ten = (whole(page.plot.get(f"data-{k}")) for k in ("step", "ten"))
    if "data-long" in page.plot and None not in (since, until):
        return check_long(page, since, until)
    if None in (since, until, step, ten):
        return ["尺子缺 data-since、data-until、data-step 或 data-ten"]
    out = []
    if since >= until:
        out.append(f"data-since（{since}）要早于 data-until（{until}）")
    if not page.plot.get("data-label", "").split():
        out.append("尺子缺 data-label")
    if step <= 0 or ten <= 0 or ten % step:
        out.append(f"data-ten（{ten}）要能被 data-step（{step}）整除")
    for label in page.plot.get("data-label", "").split():
        if not whole(label) or not since <= int(label) <= until:
            out.append(f"data-label 里的 {label} 不在尺子上")
    for p in page.points:
        year, name = whole(p.get("data-year")), p["data-id"]
        if not year:
            if "data-year" in p:
                out.append(f"{name} 的 data-year 写的是“{p['data-year']}”，要写整数，公元前写负数，没有 0 年")
            elif "data-at" in p:
                out.append(f"{name} 有 data-at，却没有 data-year")
            continue
        if p in page.ends and not since <= year <= until:
            out.append(f"断口的 {name}（{year}）要落在尺子上（{since} 到 {until}）")
            continue
        if year > until:
            out.append(f"{name}（{year}）超出了 data-until（{until}）")
        if year < since and "data-at" not in p:
            out.append(f"{name}（{year}）早于 data-since（{since}），要写 data-at")
        if year >= since and "data-at" in p:
            out.append(f"{name}（{year}）在尺子上，不要写 data-at")
    return out


def check_long(page: Page, since: int | float, until: int | float) -> list[str]:
    """长历史的刻度自己会换，只看年份在不在尺子上、两样要紧的东西在不在。"""
    out = [] if since < until else [f"data-since（{since}）要早于 data-until（{until}）"]
    out += [] if page.zoom == 2 else ["长历史要有 .zoom，里面放缩小、放大两个按钮"]
    out += [] if "long.js" in page.scripts[: page.scripts.index("board.js") if "board.js" in page.scripts else 0] else ["长历史要在 board.js 前面加载 long.js"]
    for key in ("data-open", "data-open-small"):
        if key in page.plot:
            pair = [whole(y) for y in page.plot[key].split()]
            if len(pair) != 2 or None in pair or not since <= pair[0] < pair[1] <= until:
                out.append(f"{key} 要写两个年份，从早到晚，都在尺子上")
    for p in page.points:
        year = whole(p.get("data-year"))
        if not year:
            out.append(f"{p['data-id']} 缺 data-year，要写整数，没有 0 年")
        elif "data-at" in p:
            out.append(f"{p['data-id']} 不要写 data-at，长历史按年份来摆")
        elif not since <= year <= until:
            out.append(f"{p['data-id']}（{year}）要落在尺子上（{since} 到 {until}）")
    return out


def check_points(page: Page) -> list[str]:
    ids, out = [p["data-id"] for p in page.points], []
    out += [f"data-id 重复：{i}" for i in sorted({i for i in ids if ids.count(i) > 1})]
    for p in page.points:
        name = p["data-id"]
        out += [f"{name} 缺 {k}" for k in ("data-when", "data-who", "data-tale") if not p.get(k)]
        for key in ("data-from", "data-maybe"):
            for target in p.get(key, "").split():
                if target not in ids:
                    out.append(f"{name} 的 {key} 指向不存在的 {target}")
                if target == name:
                    out.append(f"{name} 的 {key} 指向了自己")
                if (year := whole(p.get("data-year"))) and any(whole(q.get("data-year")) and int(q["data-year"]) > year for q in page.points if q["data-id"] == target):
                    out.append(f"{name}（{year}）接的是比它晚的 {target}")
        if p not in page.ends and not p.get("data-h") and "data-top" not in p:
            out.append(f"{name} 缺 data-h")
    return out


def check_words(page: Page, source: str) -> list[str]:
    out = [f"缺 {k}" for k in ("data-wait", "data-done", "data-done-tale") if not page.read.get(k)]
    tales = {"左上角": page.text["tale"].strip(), "拉到头": page.read.get("data-done-tale", "")}
    tales |= {p["data-id"]: p.get("data-tale", "") for p in page.points}
    out += [f"{k} 的句子太长（{width(v):.0f}，最多 {LONGEST}）" for k, v in tales.items() if width(v) > LONGEST]
    if source.count("【"):
        out.append(f"还有 {source.count('【')} 处【】没填")
    if not page.links:
        out.append("出处里一个链接都没有")
    return out


def check(path: Path) -> list[str]:
    source = path.read_text(encoding="utf-8")
    page = Page()
    page.feed(source)
    return check_gap(page) + check_ruler(page) + check_points(page) + check_words(page, source)


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__, file=sys.stderr)
        return 2
    failed = False
    for name in argv:
        path = Path(name)
        if not path.is_file():
            print(f"找不到 {name}", file=sys.stderr)
            return 2
        problems = check(path)
        failed |= bool(problems)
        print(f"{path.name}：{'没有问题' if not problems else ''}")
        for p in problems:
            print(f"  - {p}")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
