#!/usr/bin/env python3
"""把一块板装进一个文件，发给别人双击就能开。

用法：python3 pack.py 某一页.html 成品.html
装了 fonttools 和 brotli 时，中文字体只带这一页用到的字。
"""
from __future__ import annotations

import base64
import html
import io
import re
import sys
from pathlib import Path

LICENCE = Path(__file__).resolve().parents[1] / "assets" / "fonts" / "OFL.txt"
LOCAL = re.compile(r'(?:\ssrc|\shref)="(?!https?:|#|data:|mailto:)[^"]*"|url\((?!["\']?(?:https?:|data:|#))[^)]*\)')
STYLE = re.compile(r'<link rel="stylesheet" href="(?!https?:)([^"]+)">')
SCRIPT = re.compile(r'<script src="(?!https?:)([^"]+)"></script>')
FONT = re.compile(r'url\("(?!https?:|data:)([^"]+\.woff2)"\)')


def cut(font: Path, text: str) -> bytes:
    """裁到只剩 text 里的字；没装 fonttools 就原样返回。"""
    try:
        import brotli  # noqa: F401  fontTools 写 woff2 时要用
        from fontTools import subset
        from fontTools.ttLib import TTFont
    except ImportError:
        print(f"没装 fonttools 或 brotli，{font.name} 整份带上", file=sys.stderr)
        return font.read_bytes()
    options = subset.Options()
    options.flavor = "woff2"
    options.name_IDs = ["*"]
    face = TTFont(font)
    cutter = subset.Subsetter(options)
    cutter.populate(text=text)
    cutter.subset(face)
    face.flavor = "woff2"
    out = io.BytesIO()
    face.save(out)
    return out.getvalue()


def pack(page: Path) -> str:
    source = page.read_text(encoding="utf-8")
    text = html.unescape(source) + "0123456789“”‘’—…·前公元"
    cache: dict[Path, str] = {}

    def font(match: re.Match, folder: Path) -> str:
        path = (folder / match[1]).resolve()
        if path not in cache:
            cache[path] = base64.b64encode(cut(path, text)).decode()
        return f'url("data:font/woff2;base64,{cache[path]}")'

    def style(match: re.Match) -> str:
        path = page.parent / match[1]
        css = FONT.sub(lambda m: font(m, path.parent), path.read_text(encoding="utf-8"))
        return f"<style>\n{css}</style>"

    def script(match: re.Match) -> str:
        return f"<script>\n{(page.parent / match[1]).read_text(encoding='utf-8')}</script>"

    packed = SCRIPT.sub(script, STYLE.sub(style, source))
    if left := sorted({m[0].strip() for m in LOCAL.finditer(packed)}):
        raise ValueError("还有本地文件没装进去：" + "，".join(left))
    notice = re.sub(r"-{2,}\n?", "", LICENCE.read_text(encoding="utf-8"))
    packed, done = re.subn(r"<head[^>]*>", lambda m: f"{m[0]}\n<!--\n{notice}-->", packed, count=1)
    if not done:
        raise ValueError("页面里没有 <head>，字体许可没地方放")
    return packed


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    page, out = map(Path, argv)
    if not page.is_file():
        print(f"找不到 {page}", file=sys.stderr)
        return 2
    if out.resolve() == page.resolve():
        print("成品不能和原来的页面同名", file=sys.stderr)
        return 2
    try:
        packed = pack(page)
    except FileNotFoundError as e:
        print(f"页面用到的文件不在：{e.filename}", file=sys.stderr)
        return 1
    except ValueError as e:
        print(e, file=sys.stderr)
        return 1
    out.write_text(packed, encoding="utf-8")
    print(f"{out}（{out.stat().st_size // 1024} KB）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
