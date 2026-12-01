# herdr-repo-icons

Herdr's Spaces sidebar, where each repo brings its own icon. Put an `icon.svg` in a
repo and every Herdr window that opens a space there shows it in place of the letter
avatar, on whichever machine the space runs. Nothing to configure per computer.

![repo-icons](preview.png)

## The convention

For a space, the mod looks on the space's own machine, in this order:

1. `.herdr/icon.local.svg` or `.png` in the space's folder or its repo root: this
   checkout's own icon, never committed (add `.herdr/icon.local.*` to `.gitignore`).
   An agent gives its worktree's space an icon this way.
2. `.herdr/icons/<space name>.svg` or `.png` in the space's folder or its repo root,
   matching the space's name without regard to case: one repo, an icon per part
   (a monorepo's services, a trading repo's strategies)
3. `.herdr/icon.svg` or `.herdr/icon.png` in the space's folder or its repo root
4. `icon.svg` or `icon.png` in the repo root
5. The GitHub owner's picture, when none of those exist and `origin` is a
   `github.com` repository. `fetch` follows `https://github.com/<owner>.png` and
   accepts the picture only from `https://avatars.githubusercontent.com/u/<id>`,
   and only when the body is still a whole PNG or JPEG. Herdr's `fetch` returns
   text, so a normal avatar is left out and the letter stays. An organization
   and a user account use the same picture. It is asked once per owner and kept
   for the session; a failed request is tried again after ten minutes.

The first one found wins. Generate `.herdr/icons/` from wherever the project already
defines its parts' icons, with a test that fails when the files are stale, so the two
never drift. Spaces outside a git repo, or whose `origin` is not on GitHub and that
carry no icon, keep Herdr's colored letter avatar. Worktree spaces keep their branch
glyph under the main checkout, which shows the icon.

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
an SVG as text, a PNG as base64, and the `origin` URL. It reads nothing else and
writes nothing remote. When the repo has no icon file and that URL is a github.com
repository, the mod calls `fetch` on `https://github.com/<owner>.png`, follows the
redirect, and keeps the picture only when the final URL is on
`avatars.githubusercontent.com` and the body is still a whole PNG or JPEG.

An icon comes from another machine, so it is treated as untrusted:

- at most 256 KiB
- an SVG with `<script>`, `<foreignObject>`, entities, event handlers or any
  reference outside itself (`href`, `url()`) is ignored
- it is shown only through Herdr's `image()`, as a picture

Accepted icons are cached in `.cache/repo-icons/` in the app home, named by a hash of
their content, so a changed icon shows up on the next check. (Not in the mod's own
folder: writing there reloads the mod.) When a machine can't be reached, its spaces
keep the icon they had.

## How it is built

The two halves meet in the shared `space.icons` map, the contract proposed in
[herdr-app#1183](https://github.com/herdrdev/herdr-app/issues/1183):
`{ [space id]: { kind: "image" | "emoji" | "letter", value } }`. The resolver writes
the repo icons there, marked `source: "repo"`; the sidebar draws whatever is there. An
entry another mod wrote (an icon picker) is drawn and never replaced. Should Herdr's own
sidebar adopt that contract with an `image` kind, the vendored sidebar can go and the
resolver keeps working.

- `mods/repo-icons/spaces-base.js` is a vendored copy of Herdr's shipped `spaces` mod
  (herdr-app 0.1.18, Apache-2.0) with three seams: the avatar in `row()` calls
  `this.avatar(w, t, fill, g)`, each place's git info keeps its worktree root as
  `top`, and `where` (a space's place key) is exported. Everything else (machine
  groups, worktrees, drag, menus, branches, the compact rail) is unchanged.
- `mods/repo-icons/main.js` subclasses it: `check()` looks for the icons after the
  base's git check and publishes them to `space.icons`; `avatar()` draws the entry
  and falls back to the letter.
- `mods/repo-icons/remote-icon.js` finds, checks and caches the icons.

The seam approach comes from
[herdr-icon-mod](https://github.com/Tim-van-Oudheusden/herdr-icon-mod), which maps
spaces to local image files instead. Use that one when you'd rather pick icons per
computer than per repo.

After a Herdr update, compare the shipped `mods/spaces/main.js` with
`spaces-base.js`, carry the changes over and keep the two seams.

## License

Apache-2.0, as is the Herdr code it vendors.
