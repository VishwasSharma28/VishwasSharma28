/**
 * ASCII → 3D relief.
 *
 * The source artwork is a 2D grid of characters drawn from a luminance ramp
 * (" .:-=+*#%@"). Each character's position in that ramp is its "density".
 * We treat density as height: denser glyphs rise toward the viewer and are
 * extruded backwards in stacked layers, so the piece reads as a solid relief
 * while every original character stays exactly where the author put it.
 *
 * This file is deliberately free of DOM / three.js imports and uses only
 * erasable TypeScript syntax, so the same code runs in the browser and in the
 * Node script that renders the README preview.
 */

export const RAMP = " .:-=+*#%@";

/** World-space size of one character cell. Monospace cells are ~1:2. */
export const CELL_W = 1;
export const CELL_H = 2;
/** Total relief depth between the lowest and highest glyph. */
export const DEPTH = 14;
/** Distance between stacked extrusion layers. */
export const LAYER_STEP = 2.2;

export interface ReliefPoint {
  x: number;
  y: number;
  z: number;
  /** Index into RAMP — selects the glyph and the colour. */
  glyph: number;
  /** 0..1 brightness from extrusion depth (back layers are dimmer). */
  shade: number;
  /** Surface normal from the density heightfield, for lighting. */
  nx: number;
  ny: number;
  nz: number;
}

export interface Relief {
  points: ReliefPoint[];
  cols: number;
  rows: number;
  /** Half extents of the bounding box, used to frame the camera. */
  halfW: number;
  halfH: number;
  halfD: number;
}

/** Parse raw art text into a grid of ramp indices. Unknown chars count as 0. */
export function parseArt(text: string): number[][] {
  const lines = text.replace(/\r/g, "").split("\n");
  while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
  const cols = Math.max(0, ...lines.map((l) => l.length));
  return lines.map((line) =>
    Array.from({ length: cols }, (_, i) => {
      const idx = RAMP.indexOf(line[i] ?? " ");
      return idx < 0 ? 0 : idx;
    }),
  );
}

export function buildRelief(text: string): Relief {
  const grid = parseArt(text);
  const rows = grid.length;
  const cols = rows ? grid[0].length : 0;
  const top = RAMP.length - 1;

  const height = (r: number, c: number): number => {
    const rr = Math.min(rows - 1, Math.max(0, r));
    const cc = Math.min(cols - 1, Math.max(0, c));
    return (grid[rr][cc] / top) * DEPTH;
  };

  const points: ReliefPoint[] = [];
  const floorZ = -DEPTH / 2 - 1.5;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const d = grid[r][c];
      const x = (c - (cols - 1) / 2) * CELL_W;
      const y = -(r - (rows - 1) / 2) * CELL_H;

      // Central-difference gradient of the height field → surface normal.
      const dhdx = (height(r, c + 1) - height(r, c - 1)) / (2 * CELL_W);
      const dhdy = -(height(r + 1, c) - height(r - 1, c)) / (2 * CELL_H);
      const len = Math.hypot(dhdx, dhdy, 1);
      const nx = -dhdx / len;
      const ny = -dhdy / len;
      const nz = 1 / len;

      if (d === 0) {
        // Empty cells become a faint floor so recessed regions read as
        // depth instead of holes in the artwork.
        points.push({ x, y, z: floorZ, glyph: 1, shade: 0.32, nx, ny, nz });
        continue;
      }

      const frontZ = -DEPTH / 2 + (d / top) * DEPTH;
      const layers = 1 + Math.floor(d / 3);
      for (let k = 0; k < layers; k++) {
        points.push({
          x,
          y,
          z: frontZ - k * LAYER_STEP,
          glyph: d,
          shade: 1 - k * 0.2,
          nx,
          ny,
          nz,
        });
      }
    }
  }

  return {
    points,
    cols,
    rows,
    halfW: (cols * CELL_W) / 2,
    halfH: (rows * CELL_H) / 2,
    halfD: DEPTH / 2 + 3 * LAYER_STEP,
  };
}

/** Colour stops from the site palette, by glyph density (0..1). */
export const PALETTE = {
  muted: [0x82, 0x94, 0x8a],
  primary: [0xb6, 0xf0, 0x9c],
  secondary: [0x42, 0xe8, 0xd4],
  highlight: [0xd5, 0xa8, 0x5c],
} as const;

const mix = (a: readonly number[], b: readonly number[], t: number) =>
  a.map((v, i) => v + (b[i] - v) * t);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** CPU twin of the fragment shader's colour ramp (used by the preview). */
export function glyphColor(glyph: number): [number, number, number] {
  const t = glyph / (RAMP.length - 1);
  const dim = PALETTE.muted.map((v) => v * 0.55);
  let c = mix(dim, PALETTE.primary, smooth(0, 0.5, t));
  c = mix(c, PALETTE.secondary, smooth(0.55, 0.85, t) * 0.85);
  c = mix(c, PALETTE.highlight, smooth(0.86, 1, t));
  return [c[0], c[1], c[2]];
}
