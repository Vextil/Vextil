import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const assetsDirectory = join(dirname(scriptDirectory), "assets");

for (const theme of ["light", "dark"]) {
  const svg = await readFile(join(assetsDirectory, `weave-${theme}.svg`), "utf8");

  if (/^  <rect width="1200" height="184" fill=/m.test(svg)) {
    throw new Error(`weave-${theme}.svg paints an opaque canvas background`);
  }

  if (!svg.includes("animation: draw-thread 8s cubic-bezier(.65, 0, .35, 1) infinite")) {
    throw new Error(`weave-${theme}.svg does not use the eased repeating draw cycle`);
  }

  if (!svg.includes(`mask="url(#base-thread-cutouts-${theme})"`)) {
    throw new Error(`weave-${theme}.svg does not mask base threads beneath the accent`);
  }

  if (svg.includes("pathLength=")) {
    throw new Error(`weave-${theme}.svg relies on pathLength normalization`);
  }

  const dashLength = svg.match(/stroke-dasharray: ([0-9.]+);/)?.[1];
  if (!dashLength || Number(dashLength) <= 1200) {
    throw new Error(`weave-${theme}.svg does not use its measured path length`);
  }

  if (!svg.includes(`stroke-dashoffset: ${dashLength};`)) {
    throw new Error(`weave-${theme}.svg dash offset does not match its dash length`);
  }
}

console.log("profile assets are transparent and cache-safe");
