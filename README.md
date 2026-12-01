# herdr-repo-icons

Herdr's Spaces sidebar, where each repo brings its own icon. Put an `icon.svg` in a
repo and every Herdr window that opens a space there shows it in place of the letter
avatar, on whichever machine the space runs. Nothing to configure per computer.

![repo-icons](preview.png)

## The convention

For a space, the mod looks on the space's own machine, in this order:

1. `.herdr/icon.svg` or `.herdr/icon.png` in the space's folder or its repo root
2. `icon.svg` or `icon.png` in the repo root

The first one found wins. Spaces outside a git repo, or in a repo without an icon,
keep Herdr's colored letter avatar. Worktree spaces keep their branch glyph under the
main checkout, which shows the icon.

Use `.herdr/icon.svg` when the repo root already has an `icon.svg` that means
something else.

## Install

```sh
./install.sh --layout main-icons
```

This copies `mods/repo-icons/` into Herdr's app home (`~/.config/herdr-app`, or
`$HERDR_APP_HOME`), runs `herdr-app check` on it, duplicates the shipped `main` layout
as `main-icons`, points its Spaces block at `repo-icons` and switches to it. Without
`--layout` it only copies and checks; then point the Spaces block of a layout you own
at the mod yourself:

```json
{ "id": "spaces", "type": "block", "content": { "mod": "repo-icons" } }
```

`ctrl-shift-l` switches layouts; your own layout stays as it was.

## What it does on your machines

The mod runs one `sh` per place on each check (the same 60 s rhythm as the sidebar's
git check, only while the window is visible), on the space's machine through
herdr-core. That script tests the candidate paths and prints the first icon it finds:
an SVG as text, a PNG as base64. It reads nothing else and writes nothing remote.

An icon comes from another machine, so it is treated as untrusted:

- at most 256 KiB
- an SVG with `<script>`, `<foreignObject>`, entities, event handlers or any
  reference outside itself (`href`, `url()`) is ignored
- it is shown only through Herdr's `image()`, as a picture

Accepted icons are cached in `mods/repo-icons/cache/`, named by a hash of their
content, so a changed icon shows up on the next check. When a machine can't be
reached, its spaces keep the icon they had.

## How it is built

- `mods/repo-icons/spaces-base.js` is a vendored copy of Herdr's shipped `spaces` mod
  (herdr-app 0.1.18, Apache-2.0) with two seams: the avatar in `row()` calls
  `this.avatar(w, t, fill, g)`, and each place's git info keeps its worktree root as
  `top`. Everything else (machine groups, worktrees, drag, menus, branches, the
  compact rail) is unchanged.
- `mods/repo-icons/main.js` subclasses it: `avatar()` shows the repo's icon and falls
  back to the letter, and `check()` looks for the icon after the base's git check.
- `mods/repo-icons/remote-icon.js` finds, checks and caches an icon.

The seam approach comes from
[herdr-icon-mod](https://github.com/Tim-van-Oudheusden/herdr-icon-mod), which maps
spaces to local image files instead. Use that one when you'd rather pick icons per
computer than per repo.

After a Herdr update, compare the shipped `mods/spaces/main.js` with
`spaces-base.js`, carry the changes over and keep the two seams.

## License

Apache-2.0, as is the Herdr code it vendors.
