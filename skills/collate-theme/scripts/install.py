#!/usr/bin/env python3
"""把 Collate 主题装进一个文件夹：theme.css、line.js、metal.js 和两种字体。

字体和 metal.js 只在 skills/board/assets/ 里存一份，这里复制过去，不在仓库里放第二份。

    python3 skills/collate-theme/scripts/install.py --to <文件夹> [--sample] [--force]
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
BOARD = HERE.parent / "board" / "assets"
FILES = {
    "theme.css": HERE / "assets" / "theme.css",
    "line.js": HERE / "assets" / "line.js",
    "metal.js": BOARD / "metal.js",
    "fonts/board-fang.woff2": BOARD / "fonts" / "board-fang.woff2",
    "fonts/cormorant-garamond.woff2": BOARD / "fonts" / "cormorant-garamond.woff2",
    "fonts/OFL.txt": BOARD / "fonts" / "OFL.txt",
}
SAMPLE = {"index.html": HERE / "assets" / "sample.html"}


def plan(sample: bool) -> dict[str, Path]:
    return {**FILES, **(SAMPLE if sample else {})}


def install(target: Path, sample: bool = False, force: bool = False) -> list[Path]:
    files = plan(sample)
    missing = [str(src) for src in files.values() if not src.is_file()]
    if missing:
        raise FileNotFoundError("缺少源文件：" + "，".join(missing))
    if target.exists() and not target.is_dir():
        raise NotADirectoryError(f"不是文件夹：{target}")
    blocked = sorted({str(parent) for rel in files for parent in (target / rel).parents if parent != target and parent.is_relative_to(target) and os.path.lexists(parent) and not parent.is_dir()})
    if blocked:
        raise NotADirectoryError("这些路径应该是文件夹，现在是文件：" + "，".join(blocked))
    clash = [target / rel for rel in files if os.path.lexists(target / rel)]
    if clash and not force:
        raise FileExistsError("这些文件已经存在，加 --force 覆盖：" + "，".join(map(str, clash)))
    dirs = [str(target / rel) for rel in files if (target / rel).is_dir()]
    if dirs:
        raise IsADirectoryError("这些位置是文件夹，不能用文件覆盖：" + "，".join(dirs))
    written = []
    for rel, src in files.items():
        dest = target / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.is_symlink():
            dest.unlink()
        shutil.copyfile(src, dest)
        written.append(dest)
    return written


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="把 Collate 主题装进一个文件夹")
    ap.add_argument("--to", required=True, type=Path, help="要装进去的文件夹，不存在就新建")
    ap.add_argument("--sample", action="store_true", help="同时放一个示例页 index.html")
    ap.add_argument("--force", action="store_true", help="覆盖已经存在的同名文件")
    args = ap.parse_args(argv)
    try:
        written = install(args.to.expanduser().resolve(), args.sample, args.force)
    except OSError as e:
        print(f"install.py: {e}", file=sys.stderr)
        return 1
    for path in written:
        print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
