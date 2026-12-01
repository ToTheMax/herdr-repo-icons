# Repo icons

Herdr's Spaces sidebar, unchanged except for the avatar: a space whose repo carries an
icon file shows that icon instead of its colored letter. The icon lives in the repo, so
every window and every machine shows the same one without any setup.

![Repo icons](preview.png)

## What you see

The shipped Spaces sidebar: machine group headers, one 30 px row per space, worktree
spaces indented under their main checkout with a 13 px branch glyph, the branch and
ahead/behind tail on the right, the compact numbered rail below 160 px width.

The only difference is the 18 px avatar at the left of a space row:

- the repo has an icon: that image at 18×18 px, corners rounded 5 px, no tile behind it
- no icon (or not a repo, or the icon was refused): the shipped avatar, a 18 px tile
  rounded 5 px in the space's stored color with its first letter (or leading emoji) in
  bold 10.5 px white

## How it behaves

- Where the icon comes from, first found wins, read on the space's own machine:
  `<space folder>/.herdr/icon.svg`, `<space folder>/.herdr/icon.png`,
  `<repo root>/.herdr/icon.svg`, `<repo root>/.herdr/icon.png`, `<repo root>/icon.svg`,
  `<repo root>/icon.png`. The space folder is where its first terminal is now.
- The icon is looked up after each of the sidebar's own git checks of that place (on
  load, on changes, at most every 60 s while the window is visible).
- While asking, and when the machine can't be reached, the row keeps the icon it showed.
- Removing the file brings the letter back on the next check.
- Clicks, drag to reorder, right-click menus and agent states behave exactly as the
  shipped sidebar's.

## Built from

- `mod.json`: `{ "place": "none", "title": "Spaces with repo icons" }`; a layout shows it
  by setting the Spaces block's `content.mod` to `repo-icons`.
- `spaces-base.js`: the shipped `mods/spaces/main.js` copied verbatim, plus two seams:
  1. a method `avatar(w, t, fill, g)` returning the shipped letter tile, called from
     `row()` as `.when(!tree, el => el.child(this.avatar(w, t, fill, g)))`;
  2. `top` (the `--show-toplevel` result) added to the info object `check()` stores in
     `this.git[key]`.
- `main.js`: `export default class extends Spaces`, overriding
  - `avatar()`: `image(g.icon).size(18).flex_none().rounded(5)` when `g?.icon` is set,
    else `super.avatar(...)`;
  - `check(key, cx)`: remember `this.git[key]?.icon`, `await super.check(key, cx)`, put
    the remembered icon on the new info, then set `info.icon` from `findIcon(on, cwd,
    info.top)`, keeping the old one if that rejects. Skip the lookup when `checking()`.
- `remote-icon.js`, `findIcon(on, cwd, top)`:
  - one `exec("sh", ["-c", script, "sh", ...candidates], { on, timeout: 10000 })`; the
    script prints the first existing candidate's path on a line, then its content (SVG
    as text, PNG as base64 without newlines); exit 1 none found, exit 3 over 256 KiB;
  - a PNG is wrapped as `<svg viewBox="0 0 64 64"><image width="64" height="64"
    href="data:image/png;base64,..."/></svg>` so the renderer resamples it smoothly;
  - refuse SVGs without `<svg`, or with `<script`, `<!ENTITY`, `<foreignObject`, an
    `on*=` attribute, an `href` not starting with `#` or `data:image/`, or a `url(` not
    starting with `#`;
  - cache as `mods/repo-icons/cache/<fnv1a hash of the svg>.svg` with
    `writeTextFile(path, svg, null)`, creating the folder once with `mkdir -p`; resolve
    with that app-home-relative path for `image()`.
- `herdr` functions: `exec`, `writeTextFile`, `appHome`, `checking`; `gpui-kit`: `image`.

## Watch out

- `image()` resolves paths only under the app home, so remote icons must be cached there.
- Writing into the mod's own folder reloads the mod. The cache is content-addressed and
  written only when the file is new, so each new icon costs one reload and then it
  settles; never rewrite an existing cache file.
- `readTextFile` reads only UTF-8 text, so PNGs go through `base64` in the remote shell.
- A PNG drawn directly at 18 px is resampled without smoothing and looks jagged; the SVG
  wrapper fixes that.
- An SVG that switches colors with `@media (prefers-color-scheme)` is drawn in its
  default (light) colors: such repos should ship one fixed variant.
- `herdr-app check` runs `init()` and execs for real: the lookup is skipped while
  `checking()`.
- `spaces-base.js` is frozen at the Herdr version it was copied from.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/repo-icons` passes.
- A space in a repo with `icon.svg` in its root shows that icon (check with
  `herdr-app shot`); a space without one shows the letter tile.
- A remote space (another machine) whose repo has `icon.png` shows it, smooth.
- Deleting the icon file brings the letter back within a minute.
- An `icon.svg` containing `<script>` is ignored: the space keeps its letter.
- Worktree spaces still nest under their checkout with the branch glyph.
