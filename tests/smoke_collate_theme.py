#!/usr/bin/env python3
"""The collate-theme skill: install copies what a page needs, refuses to clobber, and the theme matches its tokens."""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "skills" / "collate-theme"
BOARD = ROOT.parent / "board" / "assets"
INSTALL = ROOT / "scripts" / "install.py"


def expect(ok: bool, why: str, detail: str = "") -> None:
    if not ok:
        raise AssertionError(f"{why}\n{detail}")


def run(*args: object) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, str(INSTALL), *map(str, args)], capture_output=True, text=True)


def check_install(td: Path) -> None:
    target = td / "page"
    r = run("--to", target, "--sample")
    expect(r.returncode == 0, "a fresh install should work", r.stderr)
    pairs = {
        "theme.css": ROOT / "assets" / "theme.css",
        "line.js": ROOT / "assets" / "line.js",
        "metal.js": BOARD / "metal.js",
        "fonts/board-fang.woff2": BOARD / "fonts" / "board-fang.woff2",
        "fonts/cormorant-garamond.woff2": BOARD / "fonts" / "cormorant-garamond.woff2",
        "fonts/OFL.txt": BOARD / "fonts" / "OFL.txt",
        "index.html": ROOT / "assets" / "sample.html",
    }
    for rel, src in pairs.items():
        dest = target / rel
        expect(dest.is_file(), f"install did not write {rel}")
        expect(dest.read_bytes() == src.read_bytes(), f"{rel} is not a faithful copy of {src}")
    again = run("--to", target)
    expect(again.returncode == 1 and "--force" in again.stderr, "a second install must refuse to overwrite", again.stderr)
    forced = run("--to", target, "--force")
    expect(forced.returncode == 0, "--force should overwrite", forced.stderr)
    plain = run("--to", td / "bare")
    expect(plain.returncode == 0 and not (td / "bare" / "index.html").exists(), "without --sample there is no index.html", plain.stderr)
    afile = td / "afile"
    afile.write_text("x")
    bad = run("--to", afile)
    expect(bad.returncode == 1 and "Traceback" not in bad.stderr, "installing onto a file must fail cleanly", bad.stderr)
    half = td / "half"
    half.mkdir()
    (half / "fonts").write_text("x")
    stuck = run("--to", half)
    expect(stuck.returncode == 1 and not (half / "theme.css").exists(), "a file where fonts/ should go must stop the install before anything is written", stuck.stderr)
    linked = td / "linked"
    linked.mkdir()
    (linked / "theme.css").symlink_to(td / "elsewhere.css")
    refused = run("--to", linked)
    expect(refused.returncode == 1 and not (td / "elsewhere.css").exists(), "a dangling link must count as an existing file", refused.stderr)
    through = run("--to", linked, "--force")
    expect(through.returncode == 0 and not (td / "elsewhere.css").exists() and not (linked / "theme.css").is_symlink(), "--force replaces the link instead of writing through it", through.stderr)


def check_tokens() -> None:
    css = (ROOT / "assets" / "theme.css").read_text(encoding="utf-8")
    declared = dict(re.findall(r"--([a-z][a-z0-9-]*):\s*(#[0-9a-f]{3,8})\b", css))
    tokens = json.loads((ROOT / "references" / "tokens.json").read_text(encoding="utf-8"))
    for t in tokens["color"]["tokens"]:
        name, value = t["name"], t["value"]["dark"]
        expect(declared.get(name) == value, f"theme.css --{name} should be {value}", f"found {declared.get(name)!r}")
    board = (BOARD / "board.css").read_text(encoding="utf-8")
    for face in ("Board Fang", "Board Title", "Board Latin"):
        expect(face in board and face in css, f"{face} is no longer shared by board.css and theme.css")
    # The same values must come out of the board's own stylesheet.
    own = dict(re.findall(r"--([a-z]+):\s*(#[0-9a-f]{3,8})\b", board))
    for theirs, mine in {"hi": "ink", "mid": "ink-mid", "low": "ink-low"}.items():
        expect(own.get(theirs) == declared.get(mine), f"board.css --{theirs} and theme.css --{mine} disagree", f"{own.get(theirs)} vs {declared.get(mine)}")
    for value, mine in {"#101011": "board", "#19191a": "board-top", "#ffffff30": "line-rest", "#ffffff1c": "hairline", "#ffffff40": "hairline-strong", "#ffffff66": "pip-ring", "#0c0c0d": "hole", "#111112": "pip"}.items():
        expect(value in board, f"board.css no longer uses {value}")
        expect(declared.get(mine) == value, f"theme.css --{mine} should follow board.css {value}", str(declared.get(mine)))
    for clamp in re.findall(r"--(?:big|text|small|pad):\s*(clamp\([^;]+\))", board):
        expect(clamp in css, f"theme.css lost the board's {clamp}")
    # Every font the tokens name is either installed or fetched from the web; every relative url() in the theme is installed.
    installed = set(json.loads(subprocess.run([sys.executable, "-c", "import json,sys;sys.path.insert(0,sys.argv[1]);import install;print(json.dumps(list(install.plan(False))))", str(INSTALL.parent)], capture_output=True, text=True, check=True).stdout))
    for f in tokens["type"]["fonts"]:
        expect(f["file"].startswith("https://") or f["file"] in installed, f"tokens.json names a font that is never installed: {f['file']}")
    for url in re.findall(r'url\("([^"]+)"\)', css):
        expect(url.startswith("https://") or url in installed, f"theme.css loads {url}, which install.py never writes")


def check_sample() -> None:
    page = (ROOT / "assets" / "sample.html").read_text(encoding="utf-8")
    loads = re.findall(r'<(?:script|link)[^>]+(?:src|href)="([^"]+)"', page)
    expect(sorted(loads) == ["line.js", "metal.js", "theme.css"], "the sample should load only the installed files", str(loads))
    expect(page.index('src="metal.js"') < page.index('src="line.js"'), "metal.js must load before line.js")
    line = (ROOT / "assets" / "line.js").read_text(encoding="utf-8")
    expect("http" not in line, "line.js must not fetch anything")
    expect("prefers-reduced-motion" in line, "line.js must honour reduced motion")
    css = (ROOT / "assets" / "theme.css").read_text(encoding="utf-8")
    hidden = re.findall(r"\.c-line\.is-metal ([^{]+)\{\s*visibility:\s*hidden", css)
    expect(hidden and all("[data-metal]" in sel for sel in hidden), "with WebGL on, only the paths the canvas redraws may be hidden", str(hidden))


def main() -> int:
    check_tokens()
    check_sample()
    with tempfile.TemporaryDirectory() as td:
        check_install(Path(td))
    print("smoke_collate_theme: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
