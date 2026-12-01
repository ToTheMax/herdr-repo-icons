// A repo's own icon, read on the space's machine through herdr-core:
// .herdr/icon.{svg,png} in the space's folder or repo root, else icon.{svg,png} in the repo root.
// The file comes from another machine, so it is treated as untrusted: size-capped,
// SVGs without scripts, event handlers or outside references, and shown only through image().

import { exec, writeTextFile, appHome } from "herdr";

const MAX_BYTES = 256 * 1024;
const CACHE = "mods/repo-icons/cache";

// Prints the first candidate that exists: its path, then the SVG as text or the PNG as base64.
const FIND = [
  'for p in "$@"; do',
  '  [ -f "$p" ] || continue',
  '  size=$(wc -c < "$p")',
  `  [ $size -le ${MAX_BYTES} ] || exit 3`,
  '  printf "%s\\n" "$p"',
  '  case "$p" in',
  '    *.svg) cat "$p" ;;',
  "    *) base64 < \"$p\" | tr -d '\\n' ;;",
  "  esac",
  "  exit 0",
  "done",
  "exit 1",
].join("\n");

const written = new Set();
let cacheDir = null;

// Resolves with an image path under the app home, or null when the repo has no icon.
// Rejects when the machine could not be asked, so the caller can keep what it showed.
export async function findIcon(on, cwd, top) {
  const herdrDirs = [...new Set([cwd, top])].map((dir) => `${dir}/.herdr`);
  const candidates = [
    ...herdrDirs.flatMap((dir) => [`${dir}/icon.svg`, `${dir}/icon.png`]),
    `${top}/icon.svg`,
    `${top}/icon.png`,
  ];
  const found = await exec("sh", ["-c", FIND, "sh", ...candidates], { on, timeout: 10000 });
  if (found.code === 1 || found.code === 3) return null;
  if (found.code !== 0) throw new Error(found.stderr || `icon lookup exited ${found.code}`);
  const newline = found.stdout.indexOf("\n");
  const path = found.stdout.slice(0, newline);
  const body = found.stdout.slice(newline + 1);
  const svg = path.endsWith(".svg") ? body : wrapPng(body.trim());
  return svg && isSafeSvg(svg) ? cache(svg) : null;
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
