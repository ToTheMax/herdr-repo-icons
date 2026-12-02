// The icons a repo carries, read on the space's machine through herdr-core:
//   .herdr/icon.local.{svg,png}           this checkout's own, never committed (space's folder, then repo root)
//   .herdr/icons/<space name>.{svg,png}   one per space name (in the space's folder or repo root)
//   .herdr/icon.{svg,png}                 the repo's own (space's folder, then repo root)
//   icon.{svg,png}                        the repo's own (repo root)
//   the GitHub owner's picture            when none of those exist and origin is a github.com repo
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
  `url=$(git -C "$2" remote get-url origin 2>/dev/null || true)`,
  `url=$(printf '%s' "$url" | tr -d '\\n\\r')`,
  `[ -n "$url" ] && printf '\\n%s origin\\n%s\\n' "${MARK}" "$url"`,
  `exit 0`,
].join("\n");

const written = new Set();
let cacheDir = null;

// Resolves with { local, icon, named, owner }: this checkout's own icon, the repo's own icon, the
// per-space-name icons (lowercased names), and the GitHub owner of origin (or null). Each icon is
// an image path under the app home, or null / {}. Rejects when the machine could not be asked, so
// the caller can keep what it showed. The owner's picture is fetched separately, and only when a
// space has no icon file.
export async function findIcons(on, cwd, top) {
  const found = await exec("sh", ["-c", FIND, "sh", cwd, top], { on, timeout: 10000 });
  if (found.code !== 0) throw new Error(found.stderr || `icon lookup exited ${found.code}`);
  let local = null;
  let icon = null;
  let origin = null;
  const named = {};
  for (const record of found.stdout.split(`\n${MARK} `).slice(1)) {
    const newline = record.indexOf("\n");
    if (newline < 0) continue;
    const path = record.slice(0, newline);
    if (path === "origin") { origin ??= record.slice(newline + 1).trim(); continue; }
    const svg = toSvg(path, record.slice(newline + 1));
    if (!svg || !isSafeSvg(svg)) continue;
    const file = await cache(svg);
    const name = /\/\.herdr\/icons\/([^/]+)\.(svg|png)$/.exec(path)?.[1].toLowerCase();
    if (name) named[name] ??= file;
    else if (/\/\.herdr\/icon\.local\.(svg|png)$/.test(path)) local ??= file;
    else icon ??= file;
  }
  return { local, icon, named, owner: githubOwner(origin) };
}

// The account in a github.com origin (an organization or a user). Anything else is null,
// so a remote URL cannot choose the host the picture is fetched from.
export function githubOwner(url) {
  const s = String(url ?? "").trim();
  const m = /^(?:https?:\/\/(?:[^@/\s]+@)?|ssh:\/\/(?:[^@/\s]+@)?|git:\/\/)github\.com\/([^/?#\s]+)/i.exec(s)
    || /^git@github\.com:([^/?#\s]+)/i.exec(s);
  const owner = m?.[1]?.split("/")[0];
  if (!owner || owner.length > 39 || !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9]))*$/.test(owner)) return null;
  return owner;
}

// One picture per owner. A success is kept for this run; a failure is asked again after ten minutes.
const ORG_FAIL_MS = 10 * 60 * 1000;
const orgMemo = new Map();

export async function orgAvatar(owner) {
  const hit = orgMemo.get(owner);
  if (hit && (hit.file || Date.now() - hit.at < ORG_FAIL_MS)) return hit.file;
  let file = null;
  try { file = await fetchOrg(owner); } catch { file = null; }
  orgMemo.set(owner, { at: Date.now(), file });
  return file;
}

// fetch() follows the redirect, then replaces any byte that is not UTF-8, so the picture
// cannot come back through it. curl writes the file; base64 turns that file into text.
// Both are argv, not a shell, and the URL is only https://github.com/<owner>.png.
async function fetchOrg(owner) {
  const dir = `${appHome()}/${CACHE}`;
  const part = `${dir}/.${owner}.part`;
  await exec("mkdir", ["-p", dir]);
  const got = await exec("curl", [
    "-fsSL", "--max-time", "15", "--max-filesize", String(MAX_BYTES),
    "--proto", "=https", "--tlsv1.2",
    "-o", part, "--", `https://github.com/${owner}.png`,
  ], { timeout: 20000 });
  if (got.code !== 0) {
    await exec("rm", ["-f", part]);
    return null;
  }
  const encoded = await exec("base64", ["-w", "0", part]);
  await exec("rm", ["-f", part]);
  if (encoded.code !== 0) return null;
  const b64 = encoded.stdout.replace(/\s/g, "");
  const mime = b64.startsWith("iVBORw0KGgo") ? "image/png" : b64.startsWith("/9j/") ? "image/jpeg" : null;
  if (!mime || b64.length < 16 || b64.length > Math.ceil(MAX_BYTES * 4 / 3) + 4) return null;
  const svg = wrapRaster(b64, mime);
  if (!svg || !isSafeSvg(svg)) return null;
  return cache(svg);
}

function toSvg(path, body) {
  return path.endsWith(".svg") ? body : wrapRaster(body.trim(), "image/png");
}

// The renderer resamples an embedded raster smoothly, unlike a PNG drawn directly at 18 px.
function wrapRaster(base64, mime) {
  if (!/^[A-Za-z0-9+/]+=*$/.test(base64)) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image width="64" height="64" href="data:${mime};base64,${base64}"/></svg>`;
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
