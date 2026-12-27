#!/usr/bin/env python3
"""The board skill: samples pass the checker, every rule can fail, packing yields one file, pages run.

The browser part needs Chrome or Chromium. Without one it is skipped, and says so.
"""
from __future__ import annotations

import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "skills" / "board"
FELLAH = (ROOT / "examples" / "fellah.html").read_text(encoding="utf-8")
HOMER = (ROOT / "examples" / "homer.html").read_text(encoding="utf-8")


def run(script: str, *args: object) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, str(ROOT / "scripts" / script), *map(str, args)], capture_output=True, text=True)


def expect(ok: bool, why: str, detail: str = "") -> None:
    if not ok:
        raise AssertionError(f"{why}\n{detail}")


def swap(text: str, *pairs: tuple[str, str]) -> str:
    for old, new in pairs:
        expect(old in text, f"the page no longer contains {old!r}")
        text = text.replace(old, new, 1)
    return text


# What the checker must say -> how to break the page.
BROKEN = {
    "两头隔了 112 年": [("<b>112</b>", "<b>113</b>")],
    "range 的 max": [('max="112"', 'max="99"')],
    "比左边": [('data-id="haykal" data-year="1914"', 'data-id="haykal" data-year="2026"')],
    "不存在的 nobody": [('data-from="spengler" data-maybe', 'data-from="nobody" data-maybe')],
    "指向了自己": [('data-maybe="chinese"', 'data-maybe="liu"')],
    "data-id 重复": [('data-id="english"', 'data-id="root"')],
    "缺 data-h": [('data-year="1957" data-h=".17"', 'data-year="1957"')],
    "要写 data-at": [(' data-at=".105"', "")],
    "不要写 data-at": [('data-year="1957"', 'data-year="1957" data-at=".1"')],
    "却没有 data-year": [('data-year="1743" ', "")],
    "要写整数": [('data-year="1957"', 'data-year="约1957"')],
    "没有 0 年": [('data-year="1957"', 'data-year="0"')],
    "超出了": [('data-year="1957"', 'data-year="2100"')],
    "要落在尺子上": [('data-since="1900"', 'data-since="1920"'), ('data-label="1900', 'data-label="1925')],
    "缺 data-label": [('data-label="1900 1950 2000"', "")],
    "不在尺子上": [('data-label="1900', 'data-label="1800')],
    "整除": [('data-step="5"', 'data-step="7"')],
    "缺 data-who": [('data-who="凯鲁亚克"', "")],
    "缺 data-done-tale": [("data-done-tale=", "data-x=")],
    "句子太长": [('data-tale="已知', 'data-tale="' + "长" * 30 + "已知")],
    "左上角 的句子太长": [('<p class="tale">', '<p class="tale">开头<br/>' + "长" * 20)],
    "一个链接都没有": [("<dialog", "<div"), ("</dialog>", "</div>")],
}

# The same, for a long page that slides and zooms.
BROKEN_LONG = {
    "要有 .zoom": [('class="zoom"', 'class="x"')],
    "要有 .zoom，里面放": [('aria-label="缩小"', 'aria-label="缩小" hidden'), ('<button class="tag" type="button" aria-label="放大">+</button></div>', "</div>")],
    "前面加载 long.js": [('<script src="../assets/long.js"></script>\n<script src="../assets/board.js"></script>', '<script src="../assets/board.js"></script>\n<script src="../assets/long.js"></script>')],
    "virgil 不要写 data-at": [('data-id="virgil"', 'data-id="virgil" data-at=".1"')],
    "加载 long.js": [('<script src="../assets/long.js"></script>', "")],
    "data-open-small 要写两个年份": [('data-open-small="350 1650"', 'data-open-small="1650 350"')],
    "homer 缺 data-year": [('data-id="homer" data-year="-700"', 'data-id="homer"')],
    "（-700）要落在尺子上": [('data-since="-750"', 'data-since="-600"')],
    "接的是比它晚的 chapman": [('data-id="chapman" data-year="1598"', 'data-id="chapman" data-year="1611"')],
    "缺 data-h": [('data-id="virgil" data-year="-19" data-top', 'data-id="virgil" data-year="-19"')],
}

# A break across the turn of the era: 44 BC to AD 14 is 57 years, there is no year 0.
ERA = [
    ('data-since="1900" data-until="2026" data-step="5" data-ten="50" data-label="1900  1950 2000"',
     'data-since="-50" data-until="20" data-step="5" data-ten="10" data-label="-50  -20 10"'),
    ('data-id="last" data-year="1910"', 'data-id="last" data-year="-44"'),
    ('data-id="next" data-year="2010"', 'data-id="next" data-year="14"'),
    ('data-id="other" data-year="1930"', 'data-id="other" data-year="-30"'),
    ('data-id="guess" data-year="1980"', 'data-id="guess" data-year="5"'),
    ('data-maybe="other"', 'data-maybe="other\nroot"'),
    ("<b>100</b>", "<b>57</b>"),
    ('max="100"', 'max="57"'),
]


def era_page() -> str:
    blank = (ROOT / "assets" / "blank.html").read_text(encoding="utf-8")
    text = swap(blank, ('data-label="1900 1950 2000"', 'data-label="1900  1950 2000"'), *ERA)
    return text.replace("【", "").replace("】", "")


def check_rules(td: Path) -> None:
    def judge(text: str) -> subprocess.CompletedProcess:
        page = Path(tempfile.mkdtemp(dir=td)) / "page.html"
        page.write_text(text, encoding="utf-8")
        return run("check.py", page)

    broken = {**{m: swap(FELLAH, *p) for m, p in BROKEN.items()}, **{m: swap(HOMER, *p) for m, p in BROKEN_LONG.items()}}
    sound = {"a page across the era": era_page(), "self-closing tags": swap(FELLAH, ("</b><small>1914", "</b><br/><small>1914")),
             "a ruler that starts between years": swap(FELLAH, ('data-since="1900"', 'data-since="1899.5"')),
             "a long ruler that ends between years": swap(HOMER, ('data-since="-750"', 'data-since="-750.5"'))}
    with ThreadPoolExecutor(4) as pool:
        for message, r in zip(broken, pool.map(judge, broken.values())):
            expect(r.returncode == 1 and message in r.stdout, f"should report {message!r}", r.stdout + r.stderr)
        for name, r in zip(sound, pool.map(judge, sound.values())):
            expect(r.returncode == 0, f"{name} should pass", r.stdout + r.stderr)


def check_pack(td: Path) -> None:
    out = td / "one.html"
    r = run("pack.py", ROOT / "examples" / "tangut.html", out)
    expect(r.returncode == 0, "packing failed", r.stdout + r.stderr)
    packed = out.read_text(encoding="utf-8")
    left = re.findall(r'(?:src|href)="(?!https?:|#)[^"]+"|url\("(?!https?:|data:)[^"]+"\)', packed)
    expect(not left, "the packed page still needs local files", str(left))
    expect("PERMISSION & CONDITIONS" in packed, "the font licence text is missing")
    expect(run("pack.py", out, out).returncode == 2, "packing onto itself should be refused")

    odd = ROOT / "examples" / "fellah.html"
    page = td / "odd.html"
    page.write_text(swap(FELLAH, ('<link rel="stylesheet" href="../assets/board.css">', f'<link href="{odd.parent}/../assets/board.css" rel="stylesheet" />')), encoding="utf-8")
    r = run("pack.py", page, td / "odd-out.html")
    expect(r.returncode == 1 and not (td / "odd-out.html").exists(), "a half-packed page should be refused", r.stdout + r.stderr)

    try:
        import base64
        import io

        import brotli  # noqa: F401
        from fontTools.ttLib import TTFont
    except ImportError:
        print("  skipped: font contents (no fonttools or brotli)")
        return
    fonts = [TTFont(io.BytesIO(base64.b64decode(b))).getBestCmap() for b in re.findall(r"data:font/woff2;base64,([^\")]+)", packed)]
    for c in "西夏前公A":
        expect(any(ord(c) in f for f in fonts), f"no packed font has {c}")


def browser() -> str | None:
    cache = Path.home() / "Library" / "Caches" / "ms-playwright"
    found = [os.environ.get("COLLATE_BROWSER"), *map(str, sorted(cache.glob("chromium_headless_shell-*/*/chrome-headless-shell"), reverse=True)),
             "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", *map(shutil.which, ("google-chrome", "chromium", "chromium-browser"))]
    return next((b for b in found if b and Path(b).is_file()), None)


# Headless browsers do not promise animation frames, so the page gets them from a timer.
PROBE = """<script>
window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16);
addEventListener('error', (e) => { document.documentElement.dataset.error = e.message; });
const note = (k) => { const t = (s) => document.querySelector(s).textContent; document.documentElement.dataset[k] = JSON.stringify([t('.sum b'), t('.side'), window.board?.state().done, getComputedStyle(document.querySelector('.plot svg path.base:not([d=""])')).display, [...document.querySelectorAll('.years span')].map((s) => s.textContent).join(' ')]); };
setTimeout(() => { note('rest'); window.board?.pull(1); }, 1500); setTimeout(() => note('done'), 6000);
</script>"""


# On a long page: nothing may cross the break, the view must move, and labels must sit by their own points.
LONG_PROBE = """<script>
setTimeout(() => {
  const far = board.far, plot = document.querySelector('.plot'), out = {}, span = () => { const [a, b] = far.view(); return b - a; };
  const [head, tail] = [...document.querySelectorAll('.ends [data-id]')].map((b) => far.x(+b.dataset.year)), line = +document.querySelector('.plot circle').getAttribute('cy');
  out.crossed = [...document.querySelectorAll('.plot svg path.base')].filter((p) => p.getAttribute('d') && !p.hasAttribute('pathLength')).filter((p) => { const n = p.getTotalLength(); return Array.from({ length: 200 }, (_, i) => p.getPointAtLength(n * i / 199)).some((q) => q.x > head + 40 && q.x < tail - 40 && Math.abs(q.y - line) < 12); }).length;
  out.full = span(); document.querySelector('.zoom button:last-child').click();
  setTimeout(() => {
    out.near = span(); const from = far.view()[0], box = plot.getBoundingClientRect(), y = box.bottom - 20;
    const fire = (type, x) => plot.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    plot.setPointerCapture = () => {}; fire('pointerdown', 900); for (const x of [800, 700, 600]) fire('pointermove', x); setTimeout(() => fire('pointerup', 600), 200); /* a pause, so that no momentum helps */
    const width = plot.clientWidth - 2 * parseFloat(getComputedStyle(document.querySelector('.board')).paddingLeft);
    setTimeout(() => {
      out.slid = (far.view()[0] - from) / span() * width;
      out.loose = [...document.querySelectorAll('.plot [data-id]')].filter((b) => { const t = b.closest('.ends') ? b : b.querySelector('span'); if (t.classList.contains('is-away')) return false; const r = t.getBoundingClientRect(), x = far.x(+b.dataset.year); return Math.abs((t.classList.contains('is-left') ? r.right - x : x - r.left) - 6) > 2; }).length;
      document.querySelector('.bar > .tag').click(); out.opened = document.querySelector('dialog').open; document.querySelector('dialog').close(); /* no click followed the drag */
      document.querySelector('[data-id="wilson"]').focus(); out.pushed = document.querySelector('.board').scrollLeft;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true })); setTimeout(() => { out.back = span(); document.documentElement.dataset.long = JSON.stringify(out); }, 900);
    }, 900);
  }, 900);
}, 2500);
</script>"""


# On the Homer page: names that are hard to seat still show, and the pull's last words are not covered by the point the hand lands on.
SEAT_PROBE = """<script>
setTimeout(() => {
  const far = board.far, out = {}, shown = (id) => { const b = document.querySelector(`[data-id="${id}"]`), t = b.closest('.ends') ? b : b.querySelector('span'); return !t.classList.contains('is-away'); };
  out.big = [...document.querySelectorAll('.dot[data-big]')].filter((b) => !shown(b.dataset.id)).map((b) => b.dataset.id);
  far.aim([1900, 1960]);
  setTimeout(() => {
    out.close = ['kafka', 'woolf', 'weil'].filter((id) => !shown(id));
    far.aim([-749, 2026]);
    setTimeout(() => {
      const tank = document.querySelector('.tank'), box = tank.getBoundingClientRect(), y = box.top + box.height / 2;
      const fire = (type, x) => tank.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', clientX: x, clientY: y, bubbles: true, cancelable: true }));
      tank.setPointerCapture = () => {}; document.querySelector('.plot').setPointerCapture = () => {};
      fire('pointerdown', box.left + 31); fire('pointermove', box.right); fire('pointerup', box.right + 20);
      setTimeout(() => {
        document.querySelector('[data-id="print"]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', clientX: box.right + 20, clientY: y }));
        out.after = [board.state().picked ?? null, document.querySelector('.side').textContent];
        document.documentElement.dataset.seat = JSON.stringify(out);
      }, 300);
    }, 900);
  }, 900);
}, 2500);
</script>"""


def visit(chrome: str, td: Path, text: str, before: str = "", size: str = "1440,900") -> dict:
    """Open a page with no network, pull the break shut, and report what it showed."""
    text = re.sub(r'(href|src)="(?:\.\./assets/)?((?:board|metal|long)\.(?:css|js))"', lambda m: f'{m[1]}="{(ROOT / "assets" / m[2]).as_uri()}"', text)
    page = Path(tempfile.mkdtemp(dir=td)) / "visit.html"
    page.write_text(text.replace("<body>", f"<body>{before}{PROBE}", 1), encoding="utf-8")
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        r = subprocess.run([chrome, "--headless", "--no-first-run", f"--user-data-dir={profile}", f"--window-size={size}", "--host-resolver-rules=MAP * ~NOTFOUND",
                            "--enable-unsafe-swiftshader", "--virtual-time-budget=7000", "--dump-dom", page.as_uri()], capture_output=True, text=True, timeout=180)
    tag = re.search(r"<html[^>]*>", r.stdout)
    expect(bool(tag), "the browser returned no page", r.stderr[-400:])
    data = {k: html.unescape(v) for k, v in re.findall(r'data-(error|rest|done|long|seat)="([^"]*)"', tag[0])}
    expect("error" not in data, "the page threw an error", data.get("error", ""))
    expect("rest" in data and "done" in data, "the page never settled", tag[0])
    return {k: json.loads(v) for k, v in data.items()}


def check_pages(td: Path) -> None:
    chrome = browser()
    if not chrome:
        print("  skipped: pages in a browser (no Chrome or Chromium found; set COLLATE_BROWSER)")
        return
    samples = {p.name: p.read_text(encoding="utf-8") for p in sorted((ROOT / "examples").glob("*.html"))}
    nogl = "<script>HTMLCanvasElement.prototype.getContext = () => null;</script>"
    with ThreadPoolExecutor(3) as pool:  # each page gets its own browser and folder
        shown = {name: pool.submit(visit, chrome, td, text) for name, text in samples.items()}
        era = pool.submit(visit, chrome, td, era_page())
        walk = pool.submit(visit, chrome, td, HOMER, LONG_PROBE)
        seat = pool.submit(visit, chrome, td, HOMER, SEAT_PROBE, "1024,768")  # a laptop screen, where names crowd
        plain = pool.submit(visit, chrome, td, FELLAH, nogl)
    for name, job in shown.items():
        gap, seen = re.search(r'class="sum"><b>(\d+)', samples[name])[1], job.result()
        expect(seen["rest"][0] == gap and seen["done"][0] == "0" and seen["done"][2] is True, f"{name} did not close its break", str(seen))
    seen = era.result()
    expect(seen["rest"][0] == "57", "44 BC to AD 14 should show 57", str(seen))
    expect(seen["rest"][4].strip() == "前 50 前 20 10", "the ruler labels are wrong", str(seen))
    seen = walk.result().get("long")
    expect(bool(seen), "the long page never finished its walk")
    expect(seen["crossed"] == 0, "a line runs across the break", str(seen))
    expect(seen["near"] < seen["full"] * 0.7 and abs(seen["slid"] - 300) < 3 and abs(seen["back"] - seen["full"]) < 2, "zooming or sliding does not work", str(seen))
    expect(seen["opened"] is True, "the first tap after a drag is swallowed", str(seen))
    expect(seen["pushed"] == 0, "focus on a far point pushes the page away", str(seen))
    expect(seen["loose"] == 0, "a label left its point", str(seen))
    expect(plain.result()["rest"][3] != "none", "without WebGL the plain lines should show")
    seen = seat.result().get("seat")
    expect(bool(seen), "the seating probe never finished")
    expect(seen["big"] == [], "a big point has no name on the opening view", str(seen))
    expect(seen["close"] == [], "close up, these names never show", str(seen))
    expect(seen["after"][0] is None and seen["after"][1] == "又读到荷马了", "after the pull, the point under the hand covers the last words", str(seen))


def main() -> int:
    samples = sorted((ROOT / "examples").glob("*.html"))
    expect(len(samples) >= 3, "samples are missing")
    r = run("check.py", *samples)
    expect(r.returncode == 0, "samples should pass", r.stdout + r.stderr)
    blank = run("check.py", ROOT / "assets" / "blank.html")
    lines = [x for x in blank.stdout.splitlines() if x.startswith("  - ")]
    expect(blank.returncode == 1 and len(lines) == 1 and "【】" in lines[0], "blank should fail only on unfilled brackets", blank.stdout)
    with tempfile.TemporaryDirectory() as td:
        check_rules(Path(td))
        check_pack(Path(td))
        check_pages(Path(td))
    print("smoke_board: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
