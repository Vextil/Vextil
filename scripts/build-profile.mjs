import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = dirname(scriptDirectory);
const assetsDirectory = join(repositoryRoot, "assets");

const WIDTH = 1200;
const HEIGHT = 184;
const START_X = 20;
const END_X = WIDTH - START_X;
const STRAND_COUNT = 5;
const ACCENT_STRAND = 2;

const themes = {
  light: {
    foreground: "#1f2328",
    accent: "#c73e2f",
  },
  dark: {
    foreground: "#f0f6fc",
    accent: "#ff7b72",
  },
};

const strandOpacity = [0.32, 0.5, 1, 0.68, 0.42];

function strandY(strand, x) {
  const progress = (x - START_X) / (END_X - START_X);
  const phase = (strand / STRAND_COUNT) * Math.PI * 2;
  const broadWave = Math.sin(progress * Math.PI * 3.4 + phase) * 53;
  const smallWave = Math.sin(progress * Math.PI * 7.2 - phase * 0.55) * 7;
  return HEIGHT / 2 + broadWave + smallWave;
}

function pointsFor(strand, startX = START_X, endX = END_X, step = 3) {
  const points = [];

  for (let x = startX; x < endX; x += step) {
    points.push([Number(x.toFixed(1)), Number(strandY(strand, x).toFixed(1))]);
  }

  points.push([Number(endX.toFixed(1)), Number(strandY(strand, endX).toFixed(1))]);

  return points;
}

function pathFromPoints(points) {
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
}

function pathFor(strand, startX = START_X, endX = END_X, step = 3) {
  return pathFromPoints(pointsFor(strand, startX, endX, step));
}

function lengthOf(points) {
  return points.slice(1).reduce((length, [x, y], index) => {
    const [previousX, previousY] = points[index];
    return length + Math.hypot(x - previousX, y - previousY);
  }, 0);
}

function crossingsBetween(first, second) {
  const crossings = [];
  let previousX = START_X;
  let previousDifference = strandY(first, previousX) - strandY(second, previousX);

  for (let x = START_X + 1; x <= END_X; x += 1) {
    const difference = strandY(first, x) - strandY(second, x);

    if (Math.sign(difference) !== Math.sign(previousDifference)) {
      crossings.push((previousX + x) / 2);
    }

    previousX = x;
    previousDifference = difference;
  }

  return crossings;
}

function line(path, stroke, width, opacity = 1, extra = "", lineCap = "round") {
  return `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="${lineCap}" stroke-linejoin="round" opacity="${opacity}" ${extra}/>`;
}

function renderWeave(themeName, colors) {
  const fullPathPoints = Array.from({ length: STRAND_COUNT }, (_, strand) => pointsFor(strand));
  const fullPaths = fullPathPoints.map(pathFromPoints);
  const accentPathLength = lengthOf(fullPathPoints[ACCENT_STRAND]).toFixed(2);
  const baseThreads = fullPaths
    .filter((_, strand) => strand !== ACCENT_STRAND)
    .map((path, strand) => {
      const originalStrand = strand < ACCENT_STRAND ? strand : strand + 1;
      return line(path, colors.foreground, 3, strandOpacity[originalStrand]);
    })
    .join("\n    ");

  const underpassMaskCuts = [];

  for (let strand = 0; strand < STRAND_COUNT; strand += 1) {
    if (strand === ACCENT_STRAND) continue;

    crossingsBetween(ACCENT_STRAND, strand).forEach((crossingX, index) => {
      if (index % 2 !== strand % 2) return;

      const startX = Math.max(START_X, crossingX - 15);
      const endX = Math.min(END_X, crossingX + 15);
      const crossingPath = pathFor(strand, startX, endX, 1);
      underpassMaskCuts.push(line(crossingPath, "#000000", 11));
    });
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <mask id="accent-underpasses-${themeName}" x="0" y="0" width="${WIDTH}" height="${HEIGHT}" maskUnits="userSpaceOnUse">
      <rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>
      ${underpassMaskCuts.join("\n      ")}
    </mask>
    <mask id="base-thread-cutouts-${themeName}" x="0" y="0" width="${WIDTH}" height="${HEIGHT}" maskUnits="userSpaceOnUse">
      <rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>
      <g mask="url(#accent-underpasses-${themeName})">
        ${line(fullPaths[ACCENT_STRAND], "#000000", 10, 1, 'class="draw"', "butt")}
      </g>
    </mask>
  </defs>
  <style>
    .draw {
      stroke-dasharray: ${accentPathLength};
      stroke-dashoffset: ${accentPathLength};
      animation: draw-thread 8s cubic-bezier(.65, 0, .35, 1) infinite;
    }

    @keyframes draw-thread {
      0%, 2.5% {
        stroke-dashoffset: ${accentPathLength};
        opacity: 1;
      }

      37.5%, 87.5% {
        stroke-dashoffset: 0;
        opacity: 1;
      }

      95% {
        stroke-dashoffset: 0;
        opacity: 0;
      }

      100% {
        stroke-dashoffset: ${accentPathLength};
        opacity: 0;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .draw {
        animation: none;
        stroke-dashoffset: 0;
      }
    }
  </style>
  <g aria-hidden="true">
    <g mask="url(#base-thread-cutouts-${themeName})">
      ${baseThreads}
    </g>
    <g mask="url(#accent-underpasses-${themeName})">
      ${line(fullPaths[ACCENT_STRAND], colors.accent, 4, 1, 'class="draw"')}
    </g>
  </g>
</svg>
`;
}

await mkdir(assetsDirectory, { recursive: true });

for (const [themeName, colors] of Object.entries(themes)) {
  const outputPath = join(assetsDirectory, `weave-${themeName}.svg`);
  await writeFile(outputPath, renderWeave(themeName, colors), "utf8");
  console.log(`generated ${outputPath}`);
}
