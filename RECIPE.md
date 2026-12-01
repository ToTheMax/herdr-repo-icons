# Repo icons

Herdr's Spaces sidebar, unchanged except for the avatar: a space whose repo carries an
icon file shows that icon instead of its colored letter. A repo can also carry one icon
per space name (a monorepo's services, a trading repo's strategies). The icons live in
the repo, so every window and every machine shows the same ones without any setup.

![Repo icons](preview.png)

## What you see

The shipped Spaces sidebar: machine group headers, one 30 px row per space, worktree
spaces indented under their main checkout with a 13 px branch glyph, the branch and
ahead/behind tail on the right, the compact numbered rail below 160 px width.

The only difference is the 18 px avatar at the left of a space row:

- the space has an image icon: that image at 18×18 px, corners rounded 5 px, no tile
  behind it
- an emoji or letter entry (from another mod): the shipped tile with that text
- nothing, and the repo's `origin` is a github.com repository: that owner's picture
  (organization or user) at 18×18 px, corners rounded 5 px
- nothing else: the shipped avatar, an 18 px tile rounded 5 px in the space's stored
  color with its first letter (or leading emoji) in bold 10.5 px white

## How it behaves

- Where an icon comes from, read on the space's own machine; the space folder is where
  its first terminal is now, the repo root is that folder's `--show-toplevel`:
  1. `.herdr/icon.local.svg|png` in the space folder, then the repo root: the checkout's
     own, never committed;
  2. `.herdr/icons/<space name>.svg|png` in the space folder, then in the repo root,
     matching the space's name case-insensitively;
  3. else the repo's own: `<space folder>/.herdr/icon.svg|png`, `<repo root>/.herdr/icon.svg|png`,
     `<repo root>/icon.svg|png`, first found.
  4. else, when `origin` is `github.com/<owner>/...`, that owner's picture
     (`https://github.com/<owner>.png`), fetched on this computer, once per owner
     for the session (a failure waits ten minutes).
- Icons are looked up after each of the sidebar's own git checks of that place (on load,
  on changes, at most every 60 s while the window is visible).
- When the machine can't be reached, its spaces keep the icon they showed. A removed
  file brings the letter back on the next check.
- An icon another mod picked for a space is never replaced.
- Clicks, drag to reorder, right-click menus and agent states behave exactly as the
  shipped sidebar's.

## Built from

- The seam is the shared `space.icons` map proposed in herdrdev/herdr-app#1183:
  `{ [space id]: { kind: "image" | "emoji" | "letter", value } }`. This mod writes
  `{ kind: "image", value: <app-home-relative path>, source: "repo" }` entries and draws
  any entry; entries without `source: "repo"` belong to other mods and are left alone.
- `mod.json`: `{ "place": "none", "title": "Spaces with repo icons" }`; a layout shows it
  by setting the Spaces block's `content.mod` to `repo-icons`.
- `spaces-base.js`: the shipped `mods/spaces/main.js` copied verbatim, plus three seams:
  1. a method `avatar(w, t, fill, g)` returning the shipped letter tile, called from
     `row()` as `.when(!tree, el => el.child(this.avatar(w, t, fill, g)))`;
  2. `top` (the `--show-toplevel` result) added to the info object `check()` stores in
     `this.git[key]`;
  3. `export` on the module-level `where(space, panes)`, the place key `check()` gets.
- `main.js`: `export default class extends Spaces`, overriding
  - `avatar()`: read `shared("space.icons")[w.id]`; `kind: "image"` →
    `image(value).size(18).flex_none().rounded(5)`; `emoji` / `letter` →
    `super.avatar({ ...w, name: value }, …)`; else `super.avatar(...)`;
  - `check(key, cx)`: `await super.check(key, cx)`; skip when `this.git[key]` is null or
    `checking()`; `findIcons(on, cwd, info.top)` (keep everything on rejection); then for
    each space with `where(w, panes()) === key` and no foreign entry, set its entry to
    `local ?? named[w.name.toLowerCase()] ?? icon ?? org` (delete it when all are null), drop `repo`
    entries of spaces that no longer exist, and `setShared` only when something changed.
- `remote-icon.js`, `findIcons(on, cwd, top)` → `{ local, icon, named, owner }`:
  - one `exec("sh", ["-c", script, "sh", cwd, top], { on, timeout: 10000 })`; the script
    prints each found file as `\n--herdr-repo-icons-- <path>\n` followed by the SVG as
    text or the PNG as base64 without newlines; files over 256 KiB are skipped; at most
    64 per-name icons; the repo root is scanned for `.herdr/icons/` only when it differs
    from the space folder; then the first `.herdr/icon.local.*`, then the first repo icon,
    then one `origin` line with `git remote get-url origin` (newlines stripped);
  - `owner` is the github.com account in that URL, or null. It is one path segment, 1–39
    letters, digits or hyphens, not starting or ending with a hyphen. `check()` calls
    `orgAvatar(owner)` only when a space in that place has no icon file. That calls
    `fetch("https://github.com/<owner>.png")`. `fetch` follows that redirect and the
    final URL is kept only when it is `https://avatars.githubusercontent.com/u/<id>`.
    The body is text, and a byte that is not valid UTF-8 is replaced, so a PNG or
    JPEG usually cannot be saved and the space keeps its letter;
  - a PNG is wrapped as `<svg viewBox="0 0 64 64"><image width="64" height="64"
    href="data:image/png;base64,..."/></svg>` so the renderer resamples it smoothly;
  - refuse SVGs without `<svg`, or with `<script`, `<!ENTITY`, `<foreignObject`, an
    `on*=` attribute, an `href` not starting with `#` or `data:image/`, or a `url(` not
    starting with `#`;
  - cache as `.cache/repo-icons/<fnv1a hash of the svg>.svg` under the app home with
    `writeTextFile(path, svg, null)`, creating the folder once with `mkdir -p`; the first
    file per name wins (space folder over repo root).
- `herdr` functions: `exec`, `writeTextFile`, `appHome`, `checking`, `shared`,
  `setShared`, `spaces`, `panes`, and `fetch` for the owner's picture.
  `gpui-kit`: `image`.

## Watch out

- `image()` resolves paths only under the app home, so remote icons must be cached there.
- Don't cache inside the mod's own folder: Herdr reloads a mod when its folder changes,
  and every new icon would reload the sidebar.
- `readTextFile` reads only UTF-8 text, so PNGs go through `base64` in the remote shell.
  The owner's picture is requested here with `fetch`. Only the owner name from `origin`
  is used, and only an `avatars.githubusercontent.com` URL is kept.
- A PNG drawn directly at 18 px is resampled without smoothing and looks jagged; the SVG
  wrapper fixes that.
- An SVG that switches colors with `@media (prefers-color-scheme)` is drawn in its
  default (light) colors: such repos should ship one fixed variant.
- `herdr-app check` runs `init()` and execs for real: the lookup is skipped while
  `checking()`.
- Several places are checked at once; `publish` reads, changes and writes
  `space.icons` without awaiting in between, so concurrent checks don't lose entries.
- `spaces-base.js` is frozen at the Herdr version it was copied from.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/repo-icons` passes.
- A space in a repo with `icon.svg` in its root shows that icon (check with
  `herdr-app shot`); a space without one, whose `origin` is `github.com/<owner>/...`,
  shows that owner's picture; a space with neither shows the letter tile.
- Adding `.herdr/icons/<that space's name>.svg` switches that space, and only that one,
  to the new icon within a minute; removing it switches back.
- Adding `.herdr/icon.local.svg` to one checkout switches that checkout's space to it,
  while spaces in other checkouts of the same repo keep the repo's icon.
- A remote space (another machine) whose repo has `icon.png` shows it, smooth.
- An `icon.svg` containing `<script>` is ignored: the space keeps its letter.
- An entry another mod wrote to `space.icons` (say `{ kind: "emoji", value: "🚀" }`)
  is drawn and survives the next check.
- Worktree spaces still nest under their checkout with the branch glyph.
