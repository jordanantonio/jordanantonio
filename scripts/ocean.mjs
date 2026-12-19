// Generates assets/ocean-light.svg and assets/ocean-dark.svg
// Tiled ASCII mosaic ocean scene (inspired by unvalley/ascii-sky) with luminous white
// ASCII dolphins circling underwater in a seamless CSS-animated SVG card (846x420).

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = join(ROOT, "assets");
mkdirSync(ASSETS, { recursive: true });

// Card dimensions matching hridaya423/hridaya423 koi.svg (846x420)
const W = 846;
const H = 420;
const BOX_X = 17.4;
const BOX_Y = 14;
const BOX_W = 811.2;
const BOX_H = 296;

// Mosaic tile grid: every cell has its own colored tile background + 1.1px separation
const COLS = 110;
const ROWS = 28;
const CW = 7.2; // cell pitch X (5.4px glyph + 1.8px letter-spacing = exact 7.2px!)
const CH = 10.2; // cell pitch Y
const GAP = 1.1; // visible separation between every tile
const TW = +(CW - GAP).toFixed(2); // 6.1
const TH = +(CH - GAP).toFixed(2); // 9.1
const FONT = 9;

const GRID_W = COLS * CW; // 792
const GRID_H = ROWS * CH; // 285.6
const PX = +((W - GRID_W) / 2).toFixed(1); // 27.0
const PY = +(BOX_Y + (BOX_H - GRID_H) / 2).toFixed(1); // 19.2

const FRAMES = 48;
const DT = 0.16; // 7.68s seamless loop
const STRIDE = 320;
const DURATION = +(FRAMES * DT).toFixed(2);

function hash(x, y, seed = 17) {
  let n =
    Math.imul(x | 0, 374761393) ^
    Math.imul(y | 0, 668265263) ^
    Math.imul(seed | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function escapeXml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ---------- Elliptical swimming track for two circling dolphins ----------
const CX = GRID_W / 2;
const CY = GRID_H / 2 + 1;
const TRACK_N = 1200;
const TRACK_X = new Float64Array(TRACK_N + 1);
const TRACK_Y = new Float64Array(TRACK_N + 1);
const TRACK_S = new Float64Array(TRACK_N + 1);

for (let i = 0; i <= TRACK_N; i++) {
  const a = (i / TRACK_N) * Math.PI * 2;
  // Wide graceful elliptical loop
  TRACK_X[i] = CX + 224 * Math.cos(a);
  TRACK_Y[i] = CY + 78 * Math.sin(a);
  if (i > 0) {
    const dx = TRACK_X[i] - TRACK_X[i - 1];
    const dy = TRACK_Y[i] - TRACK_Y[i - 1];
    TRACK_S[i] = TRACK_S[i - 1] + Math.hypot(dx, dy);
  }
}
const TRACK_LEN = TRACK_S[TRACK_N];

function onTrack(s) {
  let m = s % TRACK_LEN;
  if (m < 0) m += TRACK_LEN;
  let lo = 0;
  let hi = TRACK_N;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (TRACK_S[mid] <= m) lo = mid;
    else hi = mid;
  }
  const span = TRACK_S[hi] - TRACK_S[lo] || 1;
  const frac = (m - TRACK_S[lo]) / span;
  return [
    TRACK_X[lo] + (TRACK_X[hi] - TRACK_X[lo]) * frac,
    TRACK_Y[lo] + (TRACK_Y[hi] - TRACK_Y[lo]) * frac,
  ];
}

// Build a dolphin spine (36 segments from snout u=0 to tail fluke u=1.15)
const DOLPHIN_LEN = 196;
const DOLPHIN_R = 25;
const SPINE_PTS = 36;
const BEATS = 6; // integer beats per orbit -> 100% seamless loop

function buildSpine(phase, t) {
  const pts = [];
  const headS = (phase - t) * TRACK_LEN; // counter-clockwise: top swims left, bottom swims right
  for (let i = 0; i < SPINE_PTS; i++) {
    const u = (i / (SPINE_PTS - 1)) * 1.15;
    const s = headS + u * DOLPHIN_LEN;
    const [px, py] = onTrack(s);
    const [ax, ay] = onTrack(s - 1.5);
    let fx = ax - px;
    let fy = ay - py;
    const fl = Math.hypot(fx, fy) || 1;
    fx /= fl;
    fy /= fl;

    // Outward (dorsal/back) normal
    const nx = fy;
    const ny = -fx;

    // Gentle dorso-ventral dolphin tail undulation
    const wiggle = 6.2 * Math.pow(0.08 + u, 2.0) * Math.sin(2 * Math.PI * (BEATS * t - 0.85 * u));
    pts.push({
      u,
      x: px + nx * wiggle,
      y: py + ny * wiggle,
    });
  }
  return pts;
}

// Evaluate dolphin silhouette at point (x, y)
function evalDolphin(x, y, spine) {
  let minD2 = 1e9;
  let bestI = 0;
  let bestK = 0;
  let bestSegX = 1;
  let bestSegY = 0;

  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const k = clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
    const cx = a.x + k * dx;
    const cy = a.y + k * dy;
    const rx = x - cx;
    const ry = y - cy;
    const d2 = rx * rx + ry * ry;
    if (d2 < minD2) {
      minD2 = d2;
      bestI = i;
      bestK = k;
      bestSegX = dx;
      bestSegY = dy;
    }
  }

  if (minD2 > (DOLPHIN_R * 2.6) ** 2) return null;

  const a = spine[bestI];
  const b = spine[bestI + 1];
  const u = a.u + bestK * (b.u - a.u);

  // Reject points far beyond the snout or tail tips so there are never stray dots
  if (bestI === 0 && bestK === 0 && minD2 > (DOLPHIN_R * 0.45) ** 2) return null;
  if (bestI === spine.length - 2 && bestK === 1 && minD2 > (DOLPHIN_R * 1.15) ** 2) return null;

  const cx = a.x + bestK * (b.x - a.x);
  const cy = a.y + bestK * (b.y - a.y);

  const segLen = Math.hypot(bestSegX, bestSegY) || 1;
  const tx = bestSegX / segLen;
  const ty = bestSegY / segLen;
  // Outward (dorsal) normal
  const nx = -ty;
  const ny = tx;

  const ox = x - cx;
  const oy = y - cy;
  const v = ox * nx + oy * ny; // +v = dorsal (back), -v = ventral (belly)

  // 1. Classic bottlenose dolphin profile: short beak -> rounded melon -> full torso -> sleek tail stock
  let topR = 0;
  let botR = 0;
  if (u >= 0 && u <= 1.0) {
    if (u < 0.085) {
      // Short tapered rostrum / beak
      const p = u / 0.085;
      topR = DOLPHIN_R * (0.08 + 0.16 * Math.pow(p, 0.9));
      botR = DOLPHIN_R * (0.08 + 0.14 * Math.pow(p, 0.9));
    } else if (u < 0.23) {
      // Rounded melon forehead rising smoothly
      const p = (u - 0.085) / 0.145;
      const s = p * p * (3 - 2 * p);
      topR = DOLPHIN_R * (0.24 + 0.72 * s);
      botR = DOLPHIN_R * (0.22 + 0.50 * s);
    } else {
      // Streamlined torso tapering cleanly to tail peduncle
      const p = (u - 0.23) / 0.77;
      topR = DOLPHIN_R * (0.96 * Math.pow(1 - p * 0.80, 1.12) + 0.08 * Math.sin(p * Math.PI));
      botR = DOLPHIN_R * (0.72 * Math.pow(1 - p * 0.81, 1.08) + 0.08 * Math.sin(p * Math.PI));
    }
  }

  const inBody = u >= 0 && u <= 0.99 && v <= topR && v >= -botR;

  // 2. Tall, bold, swept-back (falcate) dorsal fin on +v side (iconic dolphin silhouette!)
  let inDorsal = false;
  if (v > topR * 0.6 && u > 0.30 && u < 0.74) {
    const h = (v - topR * 0.72) / (DOLPHIN_R * 1.65);
    if (h >= 0 && h <= 1) {
      const centerU = 0.44 + 0.19 * Math.pow(h, 1.2);
      const halfW = 0.135 * Math.pow(1 - h, 0.72);
      if (Math.abs(u - centerU) < halfW) inDorsal = true;
    }
  }

  // 3. Swept-back pectoral flipper on -v side
  let inPect = false;
  if (v < -botR * 0.55 && u > 0.22 && u < 0.56) {
    const h = (-v - botR * 0.65) / (DOLPHIN_R * 1.02);
    if (h >= 0 && h <= 1) {
      const centerU = 0.30 + 0.17 * Math.pow(h, 1.15);
      const halfW = 0.095 * Math.pow(1 - h, 0.72);
      if (Math.abs(u - centerU) < halfW) inPect = true;
    }
  }

  // 4. Clean forked crescent tail fluke at u in [0.92, 1.15]
  let inFluke = false;
  if (u > 0.91 && u <= 1.15) {
    const p = (u - 0.91) / 0.24;
    const span = DOLPHIN_R * (0.22 + 0.96 * Math.pow(p, 0.75));
    const notch = p > 0.52 ? DOLPHIN_R * 0.95 * ((p - 0.52) / 0.48) : 0;
    if (Math.abs(v) < span && Math.abs(v) >= notch) inFluke = true;
  }

  if (inBody || inDorsal || inPect || inFluke) {
    let brightness = 0.82;
    if (inBody) {
      const midV = (topR - botR) * 0.5;
      const halfH = (topR + botR) * 0.5 || 1;
      const vn = clamp((v - midV) / halfH, -1, 1);
      const core = Math.sqrt(Math.max(0, 1 - vn * vn * 0.78));
      brightness = 0.35 + 0.65 * core + 0.12 * Math.max(0, vn);
    } else if (inDorsal) {
      const h = clamp((v - topR * 0.72) / (DOLPHIN_R * 1.65), 0, 1);
      brightness = 0.88 - 0.35 * h;
    } else {
      brightness = 0.72;
    }
    return { kind: "dolphin", brightness: clamp(brightness, 0.15, 1) };
  }

  // Soft 1-cell luminous underwater halo around the body
  const haloMargin = 4.6;
  if (u >= 0.0 && u <= 1.0 && v <= topR + haloMargin && v >= -(botR + haloMargin)) {
    return { kind: "halo", brightness: 0.25 };
  }

  return null;
}

// ---------- Themes ----------
// Key aesthetic trick (like unvalley/ascii-sky):
// Tile backgrounds carry the luminous gradient wash, while the ASCII glyphs sit crisply on top
// with high contrast so every character reads clearly inside its separated tile!
const THEMES = {
  light: {
    cardBg: "#ffffff",
    cardStroke: "#d0d7de",
    divider: "#d8dee4",
    title: "#1f2328",
    dim: "#656d76",
    gutterBg: "#1b466e",
    oceanTile: [
      "#183e63", "#1f4c78", "#275b8c", "#326da3",
      "#4080b8", "#5395cc", "#6aaade", "#86c1ed",
    ],
    oceanGlyph: [
      "#2e5e8a", "#3a6e9e", "#4881b5", "#5a96cc",
      "#70ade0", "#8bc3f0", "#aad6f7", "#cce9ff",
    ],
    // Translucent ice-blue -> glowing white tiles, with crisp white & bright ivory ASCII glyphs!
    dolphinTile: ["#6fa6d4", "#9cc5e8", "#c8e2f7", "#e8f3fc"],
    dolphinGlyph: ["#d8eeff", "#ffffff", "#ffffff", "#4a78a8"],
  },
  dark: {
    cardBg: "#0d1117",
    cardStroke: "#21262d",
    divider: "#21262d",
    title: "#e6edf3",
    dim: "#7d8590",
    gutterBg: "#060c17",
    oceanTile: [
      "#0a1526", "#0e1d33", "#132642", "#193254",
      "#214069", "#2b507f", "#386396", "#4979b0",
    ],
    oceanGlyph: [
      "#182c4a", "#20395e", "#2b4b78", "#385f94",
      "#4874b0", "#5d8bc7", "#77a5de", "#99c1f0",
    ],
    // Glowing silver-blue -> warm luminous white tiles, with crisp glowing ASCII characters inside!
    dolphinTile: ["#3c618c", "#6c92bd", "#b3cde8", "#eef5fc"],
    dolphinGlyph: ["#cde3fa", "#ffffff", "#ffffff", "#325885"],
  },
};

function oceanField(c, r) {
  const nx = c / COLS;
  const ny = r / ROWS;
  let light = 0.78 * (1 - Math.pow(ny, 0.9)) + 0.14;
  // Diagonal sunbeams from upper-right (matching reference image!)
  const rayCoord = nx * 5.2 - ny * 2.4;
  const ray1 = 0.5 + 0.5 * Math.sin(rayCoord * 2.1 + 0.6);
  const ray2 = 0.5 + 0.5 * Math.sin(rayCoord * 4.3 - 1.1);
  const sunBoost = (0.14 * ray1 + 0.08 * ray2) * (1 - ny * 0.55) * (0.45 + 0.55 * nx);
  const swell = 0.06 * Math.sin(nx * 9.0 + ny * 3.5) + 0.04 * Math.cos(nx * 15.0 - ny * 5.0);
  return clamp(light + sunBoost + swell, 0.02, 0.99);
}

function tilePathCmd(x, y) {
  return `M${x} ${y}h${TW}v${TH}h-${TW}z`;
}

// Group contiguous glyphs of the same class on a row using letter-spacing (1.8px + 5.4px = 7.2px pitch!)
function emitTiledRowRuns(cells, yText) {
  let out = "";
  let c = 0;
  while (c < COLS) {
    const cell = cells[c];
    if (!cell) {
      c++;
      continue;
    }
    const cls = cell.cls;
    let run = cell.ch;
    const startCol = c;
    c++;
    while (c < COLS) {
      const next = cells[c];
      if (next && next.cls === cls) {
        run += next.ch;
        c++;
      } else if (!next) {
        let look = c;
        while (look < COLS && !cells[look] && look - c < 3) look++;
        if (look < COLS && cells[look] && cells[look].cls === cls) {
          run += " ".repeat(look - c);
          c = look;
        } else {
          break;
        }
      } else {
        break;
      }
    }
    // Left edge of first glyph inside its 6.1px tile: (6.1 - 5.4) / 2 = 0.35px
    const x = +(PX + startCol * CW + 0.35).toFixed(1);
    out += `<text x="${x}" y="${yText}" class="${cls}">${escapeXml(run)}</text>`;
  }
  return out;
}

function renderTheme(themeName) {
  const theme = THEMES[themeName];
  const OCEAN_GLYPHS = " .:-~=+*";
  const DOLPHIN_GLYPHS = ".:-=+*#%@";

  // 1. Static ocean mosaic tiles + static ocean glyphs
  const oceanTilePaths = Array.from({ length: 8 }, () => []);
  let staticOceanText = "";

  for (let r = 0; r < ROWS; r++) {
    const yTile = +(PY + r * CH).toFixed(1);
    const yText = +(yTile + TH - 1.5).toFixed(1);
    const rowGlyphs = new Array(COLS).fill(null);

    for (let col = 0; col < COLS; col++) {
      const val = oceanField(col, r);
      const jitter = (hash(col, r, 13) - 0.5) * 0.09;
      const lvl = clamp(Math.floor((val + jitter) * 8), 0, 7);
      const xTile = +(PX + col * CW).toFixed(1);
      oceanTilePaths[lvl].push(tilePathCmd(xTile, yTile));

      const gHash = hash(col, r, 37);
      const gIdx = clamp(
        Math.floor((val * 0.65 + gHash * 0.35) * OCEAN_GLYPHS.length),
        0,
        OCEAN_GLYPHS.length - 1,
      );
      const ch = OCEAN_GLYPHS[gIdx];
      if (ch !== " ") {
        rowGlyphs[col] = { ch, cls: `og${lvl}` };
      }
    }
    staticOceanText += emitTiledRowRuns(rowGlyphs, yText);
  }

  const staticTilesSvg = oceanTilePaths
    .map((cmds, lvl) => (cmds.length ? `<path class="ob${lvl}" d="${cmds.join("")}"/>` : ""))
    .join("");

  // 2. Animated frames: two circling luminous white ASCII dolphins + caustic shimmer
  let framesSvg = "";
  const DOLPHINS = [{ phase: 0.0 }, { phase: 0.5 }];

  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    const yOff = f * STRIDE;
    const spines = DOLPHINS.map((d) => buildSpine(d.phase, t));

    const dolphinPaths = Array.from({ length: 4 }, () => []);
    const shimmerPaths = [];
    let frameText = "";

    for (let r = 0; r < ROWS; r++) {
      const yTile = +(PY + r * CH).toFixed(1);
      const yText = +(yTile + TH - 1.5).toFixed(1);
      const cy = (r + 0.5) * CH;
      const rowGlyphs = new Array(COLS).fill(null);

      for (let col = 0; col < COLS; col++) {
        const cx = (col + 0.5) * CW;
        const xTile = +(PX + col * CW).toFixed(1);

        let best = null;
        for (let d = 0; d < spines.length; d++) {
          const hit = evalDolphin(cx, cy, spines[d]);
          if (hit && (!best || hit.brightness > best.brightness)) {
            best = hit;
          }
        }

        if (best) {
          const j = (hash(col, r, 73 + f * 3) - 0.5) * 0.14;
          const b = clamp(best.brightness + j, 0.05, 0.99);
          const lvl = best.kind === "halo" ? 0 : clamp(1 + Math.floor(b * 3), 1, 3);
          dolphinPaths[lvl].push(tilePathCmd(xTile, yTile));

          const gIdx =
            best.kind === "halo"
              ? clamp(Math.floor(hash(col, r, 19) * 3), 0, 2)
              : clamp(
                  2 + Math.floor(b * (DOLPHIN_GLYPHS.length - 2)),
                  2,
                  DOLPHIN_GLYPHS.length - 1,
                );
          rowGlyphs[col] = { ch: DOLPHIN_GLYPHS[gIdx], cls: `dg${lvl}` };
        } else {
          const ny = r / ROWS;
          if (ny < 0.55) {
            const wave =
              Math.sin(col * 0.22 - r * 0.35 + 2 * Math.PI * t) *
              Math.cos(col * 0.14 + r * 0.42 - 2 * Math.PI * t);
            if (wave > 0.78 && hash(col, r, 89) > 0.45) {
              shimmerPaths.push(tilePathCmd(xTile, yTile));
              rowGlyphs[col] = { ch: "~", cls: "og7" };
            }
          }
        }
      }
      frameText += emitTiledRowRuns(rowGlyphs, yText);
    }

    const dTilesSvg = dolphinPaths
      .map((cmds, lvl) => (cmds.length ? `<path class="db${lvl}" d="${cmds.join("")}"/>` : ""))
      .join("");
    const shimSvg = shimmerPaths.length
      ? `<path class="ob7" opacity="0.32" d="${shimmerPaths.join("")}"/>`
      : "";

    framesSvg += `<g transform="translate(0,${yOff})">${shimSvg}${dTilesSvg}${frameText}</g>`;
  }

  const cssOceanBg = theme.oceanTile.map((c, i) => `.ob${i}{fill:${c}}`).join("");
  const cssOceanFg = theme.oceanGlyph.map((c, i) => `.og${i}{fill:${c}}`).join("");
  const cssDolphinBg = theme.dolphinTile.map((c, i) => `.db${i}{fill:${c}}`).join("");
  const cssDolphinFg = theme.dolphinGlyph.map((c, i) => `.dg${i}{fill:${c}}`).join("");

  const totalShift = FRAMES * STRIDE;
  const clipId = `ocean-${themeName}`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Two glowing white ASCII dolphins circling through a tiled blue ocean. Jordan Antonio, Edmonton. I build software and design products. Studying Computing Science at the University of Alberta."><title>Jordan Antonio</title><defs><clipPath id="${clipId}"><rect x="${BOX_X}" y="${BOX_Y}" width="${BOX_W}" height="${BOX_H}" rx="8"/></clipPath></defs><style>
.g text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:${FONT}px;letter-spacing:1.8px;white-space:pre}
.hd{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:15px;font-weight:600;fill:${theme.title}}
.sub{font-weight:400;fill:${theme.dim}}
.bio{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:12.5px;fill:${theme.title}}
${cssOceanBg}${cssOceanFg}${cssDolphinBg}${cssDolphinFg}
.s{animation:k ${DURATION}s steps(${FRAMES},end) infinite}
@keyframes k{to{transform:translateY(-${totalShift}px)}}
@media (prefers-reduced-motion:reduce){.s{animation:none}}
</style><rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${theme.cardBg}" stroke="${theme.cardStroke}"/>
<rect x="${BOX_X}" y="${BOX_Y}" width="${BOX_W}" height="${BOX_H}" rx="8" fill="${theme.gutterBg}"/>
<g class="g" clip-path="url(#${clipId})"><g>${staticTilesSvg}${staticOceanText}</g><g class="s">${framesSvg}</g></g>
<line x1="27.4" x2="818.6" y1="324" y2="324" stroke="${theme.divider}"/>
<text x="27.4" y="354" class="hd">jordan antonio<tspan class="sub">  ·  edmonton</tspan></text>
<text x="27.4" y="384" class="bio">i build software and design products. studying computing science at the</text>
<text x="27.4" y="403" class="bio">university of alberta.</text></svg>`;

  const outPath = join(ASSETS, `ocean-${themeName}.svg`);
  writeFileSync(outPath, svg, "utf8");
  const kb = (Buffer.byteLength(svg, "utf8") / 1024).toFixed(1);
  console.log(`Wrote ${outPath} (${kb} KB)`);
}

renderTheme("light");
renderTheme("dark");
