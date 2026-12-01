// The icons a repo carries, read on the space's machine through herdr-core:
//   .herdr/icon.local.{svg,png}           this checkout's own, never committed (space's folder, then repo root)
//   .herdr/icons/<space name>.{svg,png}   one per space name (in the space's folder or repo root)
//   .herdr/icon.{svg,png}                 the repo's own (space's folder, then repo root)
//   icon.{svg,png}                        the repo's own (repo root)
// The files come from another machine, so they are treated as untrusted: size-capped,
// SVGs without scripts, event handlers or outside references, and shown only through image().

import { exec, writeTextFile, appHome } from "herdr";

const MAX_BYTES = 256 * 1024;
const MAX_NAMED = 64;
// Outside the mod's folder: writing there would reload the mod.
const CACHE = ".cache/repo-icons";
const MARK = "--herdr-repo-icons--";

// Prints each found file as a MARK line with its path, then the SVG as text or the PNG as base64.
// $1: the space's folder, $2: the repo root.
const FIND = [
  `emit() {`,
  `  [ $(wc -c < "$1") -le ${MAX_BYTES} ] || return 1`,
  `  printf '\\n%s %s\\n' "${MARK}" "$1"`,
  `  case "$1" in *.svg) cat "$1" ;; *) base64 < "$1" | tr -d '\\n' ;; esac`,
  `}`,
  `count=0`,
  `scan() {`,
  `  for f in "$1"/.herdr/icons/*.svg "$1"/.herdr/icons/*.png; do`,
  `    [ -f "$f" ] || continue`,
  `    count=$((count + 1))`,
  `    [ $count -le ${MAX_NAMED} ] || return 0`,
  `    emit "$f"`,
  `  done`,
  `}`,
  `scan "$1"`,
  `[ "$1" = "$2" ] || scan "$2"`,
  `for f in "$1/.herdr/icon.local.svg" "$1/.herdr/icon.local.png" "$2/.herdr/icon.local.svg" "$2/.herdr/icon.local.png"; do`,
  `  [ -f "$f" ] && emit "$f" && break`,
  `done`,
  `for f in "$1/.herdr/icon.svg" "$1/.herdr/icon.png" "$2/.herdr/icon.svg" "$2/.herdr/icon.png" "$2/icon.svg" "$2/icon.png"; do`,
  `  [ -f "$f" ] && emit "$f" && break`,
  `done`,
  `exit 0`,
].join("\n");

const written = new Set();
let cacheDir = null;

// Resolves with { local, icon, named }: this checkout's own icon, the repo's own icon and the
// per-space-name icons (lowercased names), each an image path under the app home, or null / {}.
// Rejects when the machine could not be asked, so the caller can keep what it showed.
export async function findIcons(on, cwd, top) {
  const found = await exec("sh", ["-c", FIND, "sh", cwd, top], { on, timeout: 10000 });
  if (found.code !== 0) throw new Error(found.stderr || `icon lookup exited ${found.code}`);
  let local = null;
  let icon = null;
  const named = {};
  for (const record of found.stdout.split(`\n${MARK} `).slice(1)) {
    const newline = record.indexOf("\n");
    const path = record.slice(0, newline);
    const svg = toSvg(path, record.slice(newline + 1));
    if (!svg || !isSafeSvg(svg)) continue;
    const file = await cache(svg);
    const name = /\/\.herdr\/icons\/([^/]+)\.(svg|png)$/.exec(path)?.[1].toLowerCase();
    if (name) named[name] ??= file;
    else if (/\/\.herdr\/icon\.local\.(svg|png)$/.test(path)) local ??= file;
    else icon ??= file;
  }
  return { local, icon, named };
}

function toSvg(path, body) {
  return path.endsWith(".svg") ? body : wrapPng(body.trim());
}

// The renderer resamples an embedded raster smoothly, unlike a PNG drawn directly at 18 px.
function wrapPng(base64) {
  if (!/^[A-Za-z0-9+/]+=*$/.test(base64)) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/png;base64,${base64}"/></svg>`;
}

function isSafeSvg(svg) {
  return (
    /<svg[\s>]/i.test(svg) &&
    !/<script|<!ENTITY|<foreignObject/i.test(svg) &&
    !/\son[a-z]+\s*=/i.test(svg) &&
    !/href\s*=\s*["'](?!#|data:image\/)/i.test(svg) &&
    !/url\(\s*["']?(?!#)/i.test(svg)
  );
}

// Content-addressed, so a changed icon gets a new file and the image cache never shows a stale one.
async function cache(svg) {
  const file = `${CACHE}/${fnv1a(svg)}.svg`;
  if (!written.has(file)) {
    cacheDir ??= exec("mkdir", ["-p", `${appHome()}/${CACHE}`]);
    await cacheDir;
    await writeTextFile(`${appHome()}/${file}`, svg, null).catch(() => {});
    written.add(file);
  }
  return file;
}

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
