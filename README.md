# Lee Lab website

Website of the Advanced Additive Manufacturing Lab (Prof. Brian Jun Lee), School of Mechanical Engineering, Sungkyunkwan University. It is a static site served by GitHub Pages.

## Layout

- `src/*.dc.html` — page sources (Main, Research, Publications, Team, News, Join, plus the shared Nav and Footer). Edit these.
- `assets/` — images, named by their asset id.
- `js/dcmini.js` — the small runtime that fills each page from its data and handles pop-ups and tabs.
- `tools/build.py` — turns `src/` into the pages at the top level (`index.html`, `research.html`, …).
- `index.html`, `research.html`, … — built output. Don't edit these by hand; they are overwritten by the build.

## Updating the site

1. Edit the page source in `src/` (most content is plain HTML; Research projects and News events are lists at the top of each page's script).
2. Put any new image in `assets/` and point to it as `assets/<name>`.
3. Run `python3 tools/build.py` and open `index.html` in a browser to check.
4. Commit and push to `main`. GitHub Pages republishes in about a minute.

Only publishable content goes in this repository: it is public, and git keeps every past version. No unpublished data, personal phone numbers, or grant documents.
