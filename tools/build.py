#!/usr/bin/env python3
"""Build the static Lee Lab site from the page sources in src/.

Each src/*.dc.html file is one page (or a shared part such as Nav and Footer)
in the same format as the Claude design canvas. This script turns them into
plain HTML pages in the repository root, served by GitHub Pages.

    python3 tools/build.py

Page names map to files: Main -> index.html, Research -> research.html, ...
"""
import html
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
ASSETS = ROOT / "assets"

PARTS = ["Nav", "Footer"]          # shared components, imported by pages
PAGES = {                          # source name -> output file
    "Main": "index.html",
    "Research": "research.html",
    "Publications": "publications.html",
    "Team": "team.html",
    "News": "news.html",
    "Join": "join.html",
}
TITLES = {
    "Main": "Lee Lab · Advanced Additive Manufacturing Lab · SKKU",
    "Research": "Research · Lee Lab, SKKU",
    "Publications": "Publications · Lee Lab, SKKU",
    "Team": "Team · Lee Lab, SKKU",
    "News": "News · Lee Lab, SKKU",
    "Join": "Join · Lee Lab, SKKU",
}
DESCRIPTION = ("Advanced Additive Manufacturing Lab at Sungkyunkwan University (SKKU): "
               "CLIP and DLP vat photopolymerization, process systems, functional photopolymers, "
               "porous and lattice architectures.")


def asset_map():
    m = {}
    for f in ASSETS.glob("*"):
        if re.fullmatch(r"[0-9a-f]{32}\.\w+", f.name):
            m[f.stem] = f"assets/{f.name}"
    return m


def rewrite(text, amap):
    def blob(mo):
        path = amap.get(mo.group(1))
        if not path:
            raise SystemExit(f"missing asset {mo.group(1)}: put it in assets/")
        return path
    text = re.sub(r"/_blob/([0-9a-f]{32})", blob, text)
    for name, out in PAGES.items():
        text = text.replace(f"{name}.dc.html", out)
    return text


def parse(name):
    s = (SRC / f"{name}.dc.html").read_text(encoding="utf-8")
    body = re.search(r"<x-dc>(.*)</x-dc>", s, re.S).group(1)
    helmet = ""
    hm = re.search(r"<helmet>(.*?)</helmet>", body, re.S)
    if hm:
        helmet = hm.group(1)
        body = body.replace(hm.group(0), "")
    script = re.search(r'<script type="text/x-dc"[^>]*>(.*?)</script>', s, re.S).group(1)
    script = script.replace("class Component extends DCLogic", f"DC.register({name!r}, class extends DCLogic", 1)
    script = script.rstrip()
    if not script.endswith("}"):
        raise SystemExit(f"{name}: unexpected script shape")
    script += f", {{ child: {str(name in PARTS).lower()} }});\n"
    return {"helmet": helmet.strip(), "body": body.strip(), "script": script}


def helmet_lines(helmets):
    links, styles, seen = [], [], set()
    for h in helmets:
        for ln in re.findall(r"<link[^>]*>", h):
            if ln not in seen:
                seen.add(ln); links.append(ln)
        for st in re.findall(r"<style>(.*?)</style>", h, re.S):
            st = st.strip()
            if st and st not in seen:
                seen.add(st); styles.append(st)
    return links, styles


def build():
    amap = asset_map()
    parts = {n: parse(n) for n in PARTS}
    for name, out in PAGES.items():
        page = parse(name)
        links, styles = helmet_lines([page["helmet"]] + [p["helmet"] for p in parts.values()])
        templates = [f'<template id="tpl-{name}">\n{page["body"]}\n</template>']
        templates += [f'<template id="tpl-{n}">\n{p["body"]}\n</template>' for n, p in parts.items()]
        scripts = [p["script"] for p in parts.values()] + [page["script"]]
        doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(TITLES[name])}</title>
<meta name="description" content="{html.escape(DESCRIPTION)}">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
{chr(10).join(links)}
<style>
{chr(10).join(styles)}
</style>
</head>
<body>
<div id="app"></div>
{chr(10).join(templates)}
<script src="js/dcmini.js"></script>
<script>
{chr(10).join(scripts)}
DC.mount({name!r});
</script>
<noscript><p style="font-family: sans-serif; padding: 24px">This site needs JavaScript to show its content.</p></noscript>
</body>
</html>
"""
        (ROOT / out).write_text(rewrite(doc, amap), encoding="utf-8")
        print("wrote", out)


if __name__ == "__main__":
    build()
