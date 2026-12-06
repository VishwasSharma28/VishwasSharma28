#!/usr/bin/env node
// Render a small animated pixel-art trail from the normalized GitHub API data.
// No third-party encoder or image library is required.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = join(root, "data", "contributions.json");
const outputPath = join(root, "assets", "contribution-arcade.gif");
const sourceBytes = readFileSync(sourcePath);
const source = JSON.parse(sourceBytes.toString("utf8"));
const profile = JSON.parse(readFileSync(join(root, "data", "profile.json"), "utf8"));
if (source.login !== "VishwasSharma28" || profile.login !== source.login || profile.fixture) {
  throw new Error("Arcade GIF requires normalized, non-fixture GitHub contribution data for VishwasSharma28.");
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(source.to)) throw new Error("Contribution data has no valid through date.");

const addDays = (iso, amount) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
};
const dayMap = new Map(Object.values(source.years).flatMap((year) => year.days));
const days = Array.from({ length: 365 }, (_, i) => {
  const date = addDays(source.to, i - 364);
  if (!dayMap.has(date)) throw new Error(`Missing normalized GitHub contribution day: ${date}`);
  const count = dayMap.get(date);
  if (!Number.isInteger(count) || count < 0) throw new Error(`Invalid GitHub contribution count for ${date}`);
  return { date, count };
});
const total = days.reduce((sum, day) => sum + day.count, 0);
const activeDays = days.filter((day) => day.count > 0).length;

// Scene colors plus 240 contribution colors. Each source count maps to its
// own palette position when the year's maximum is below 240.
const scenePalette = [
  [9, 13, 11], [16, 26, 22], [20, 35, 29], [27, 49, 38],
  [41, 70, 56], [49, 88, 65], [66, 132, 82], [110, 181, 112],
  [182, 240, 156], [66, 232, 212], [213, 168, 92], [230, 238, 232],
  [130, 148, 138], [35, 58, 46], [28, 40, 34], [36, 68, 53],
];
const maxCount = Math.max(0, ...days.map(({ count }) => count));
const blend = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const gradient = [[35,58,46],[66,132,82],[182,240,156],[66,232,212]];
const contributionPalette = Array.from({ length: 240 }, (_, i) => {
  const t = i / 239 * (gradient.length - 1), segment = Math.min(2, Math.floor(t));
  return blend(gradient[segment], gradient[segment + 1], t - segment);
});
const palette = [...scenePalette, ...contributionPalette];
const countColor = (count) => 16 + (maxCount ? Math.round(count / maxCount * 239) : 0);
const W = 1536, H = 286, FRAMES = 24, DELAY = 18;
const CELL = 4, LEFT = 38, GROUND = 218;
const FONT = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[14,17,16,16,16,17,14], D:[30,17,17,17,17,17,30],
  E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16], G:[14,17,16,23,17,17,15], H:[17,17,17,31,17,17,17],
  I:[14,4,4,4,4,4,14], J:[7,2,2,2,18,18,12], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
  M:[17,27,21,21,17,17,17], N:[17,25,21,19,17,17,17], O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16],
  Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4],
  U:[17,17,17,17,17,17,14], V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10], X:[17,17,10,4,10,17,17],
  Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31],
  0:[14,17,19,21,25,17,14], 1:[4,12,4,4,4,4,14], 2:[14,17,1,2,4,8,31], 3:[30,1,1,14,1,1,30],
  4:[2,6,10,18,31,2,2], 5:[31,16,16,30,1,1,30], 6:[14,16,16,30,17,17,14], 7:[31,1,2,4,8,8,8],
  8:[14,17,17,14,17,17,14], 9:[14,17,17,15,1,1,14], '-':[0,0,0,31,0,0,0], '.':[0,0,0,0,0,12,12],
  '/':[1,2,2,4,8,8,16], ':':[0,12,12,0,12,12,0], ' ':[0,0,0,0,0,0,0],
};

function frameBuffer() {
  const pixels = new Uint8Array(W * H);
  pixels.fill(0);
  const rect = (x, y, w, h, color) => {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(W, Math.ceil(x + w)), y1 = Math.min(H, Math.ceil(y + h));
    for (let yy = y0; yy < y1; yy++) pixels.fill(color, yy * W + x0, yy * W + x1);
  };
  const text = (value, x, y, color, scale = 1) => {
    let px = x;
    for (const char of value.toUpperCase()) {
      const glyph = FONT[char] ?? FONT[' '];
      for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 5; gx++) {
        if ((glyph[gy] >> (4 - gx)) & 1) rect(px + gx * scale, y + gy * scale, scale, scale, color);
      }
      px += 6 * scale;
    }
  };
  // Night sky, a quiet moon, and two broad distant ridges.
  rect(0, 0, W, H, 0);
  rect(1370, 34, 22, 22, 10); rect(1374, 30, 14, 30, 10); rect(1378, 36, 14, 18, 2);
  for (const [x,y] of [[70,62],[188,97],[354,53],[510,82],[712,46],[891,73],[1082,48],[1231,91],[1470,102]]) rect(x,y,3,3,12);
  const ridge = (center, top, half, color) => {
    for (let x = Math.max(0, center-half); x <= Math.min(W-1, center+half); x += 4) {
      const t = Math.abs(x-center)/half;
      const y = Math.round(top + (GROUND - top) * t * t);
      rect(x, y, 4, GROUND-y, color);
    }
  };
  ridge(330, 116, 430, 2); ridge(1050, 130, 560, 3);
  // A small status header, with counts computed only from the source series.
  text("PIXEL TRAIL  /  365 DAYS", LEFT, 18, 8, 2);
  text(`${total} CONTRIBUTIONS  /  ${activeDays} ACTIVE DAYS`, LEFT, 38, 12, 1);
  rect(LEFT, 57, W - LEFT * 2, 1, 4);
  // Each 4px tile keeps its day's count as color. A centered 7-day rolling sum
  // shapes one continuous landscape, avoiding isolated chart spikes.
  const flow = days.map((_, i) => days.slice(Math.max(0, i - 3), Math.min(days.length, i + 4)).reduce((s, d) => s + d.count, 0));
  const peakFlow = Math.max(1, ...flow);
  const heights = flow.map((value) => Math.round(value / peakFlow * 82));
  const monthNames = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const startDate = new Date(`${days[0].date}T00:00:00Z`);
  const animationFrame = globalThis.__frame ?? 0;
  const charDay = Math.floor((animationFrame / (FRAMES - 1)) * (days.length - 1));
  const footY = GROUND - heights[charDay];
  // Soil and an unbroken baseline keep zero-activity days readable as quiet ground.
  rect(LEFT, GROUND, days.length * CELL, 35, 1);
  rect(LEFT, GROUND, days.length * CELL, 2, 5);
  for (let i = 0; i < days.length; i++) {
    const x = LEFT + i * CELL, h = heights[i];
    if (h > 0) {
      rect(x, GROUND - h, CELL, h, 15);
      rect(x, GROUND - h, CELL, Math.min(4, h), countColor(days[i].count));
    } else {
      rect(x, GROUND - 1, CELL, 1, countColor(days[i].count));
    }
    const dayDate = new Date(`${days[i].date}T00:00:00Z`);
    if (dayDate.getUTCDate() === 1) {
      rect(x, GROUND + 2, 1, 5, 4);
      text(monthNames[dayDate.getUTCMonth()], x, 236, 12, 1);
    }
  }
  if (startDate.getUTCDate() !== 1) text(monthNames[startDate.getUTCMonth()], LEFT, 236, 12, 1);
  // A tiny two-frame explorer follows the real terrain from day one to day 365.
  const cx = LEFT + charDay * CELL + 2;
  const bob = animationFrame % 4 < 2 ? 0 : 2;
  const py = footY - 19 - bob;
  rect(cx - 4, py + 6, 12, 8, 14); // backpack
  rect(cx - 2, py + 1, 10, 8, 8); // head
  rect(cx, py + 5, 8, 3, 11); // face
  rect(cx - 4, py + 9, 12, 7, 3); // jacket
  rect(cx - 2, py + 16, 4, 3, 10); rect(cx + 4, py + 16, 4, 3, 10);
  rect(cx - 3, py + 19, 5, 2, 11); rect(cx + 4, py + 19, 5, 2, 11);
  // Month labels and year endpoints keep the complete 365-day view legible.
  text(String(startDate.getUTCFullYear()), LEFT, 257, 12, 1);
  const endYear = new Date(`${source.to}T00:00:00Z`).getUTCFullYear();
  text(String(endYear), LEFT + days.length * CELL - 24, 257, 12, 1);
  text("QUIET", W - 185, 257, 4, 1);
  rect(W - 135, 256, 12, 8, countColor(0)); rect(W - 117, 256, 12, 8, countColor(Math.round(maxCount * .25)));
  rect(W - 99, 256, 12, 8, countColor(Math.round(maxCount * .5))); rect(W - 81, 256, 12, 8, countColor(Math.round(maxCount * .75)));
  rect(W - 63, 256, 12, 8, countColor(maxCount));
  text("BUSY", W - 43, 257, 12, 1);
  return pixels;
}

function subBlocks(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.subarray(i, i + 255);
    out.push(Buffer.from([chunk.length]), chunk);
  }
  out.push(Buffer.from([0]));
  return Buffer.concat(out);
}
function lzw(indices) {
  const minSize = 8, clear = 1 << minSize, end = clear + 1;
  let next = end + 1, codeSize = minSize + 1, bitBuffer = 0, bitCount = 0;
  const bytes = [];
  const emit = (code) => {
    bitBuffer |= code << bitCount; bitCount += codeSize;
    while (bitCount >= 8) { bytes.push(bitBuffer & 255); bitBuffer >>>= 8; bitCount -= 8; }
  };
  let dict = new Map();
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const value = indices[i], key = prefix * 256 + value;
    const known = dict.get(key);
    if (known !== undefined) { prefix = known; continue; }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      // The encoder dictionary is one entry ahead of the GIF decoder. Keep
      // this width through the threshold code; grow on the next insertion.
      if (next > (1 << codeSize) && codeSize < 12) codeSize++;
    } else {
      emit(clear); dict = new Map(); next = end + 1; codeSize = minSize + 1;
    }
    prefix = value;
  }
  emit(prefix); emit(end);
  if (bitCount) bytes.push(bitBuffer & 255);
  return subBlocks(Buffer.from(bytes));
}
let encodedFrameCount = 0;
const frameHashes = new Set();
function gifBytes() {
  const parts = [];
  const u16 = (n) => Buffer.from([n & 255, n >> 8 & 255]);
  parts.push(Buffer.from("GIF89a"), u16(W), u16(H), Buffer.from([0xf7, 0, 0]));
  const table = Buffer.alloc(256 * 3);
  palette.forEach((rgb, i) => table.set(rgb, i * 3));
  parts.push(table);
  const loop = Buffer.from([0x21,0xff,0x0b,...Buffer.from("NETSCAPE2.0"),3,1,0,0,0]);
  parts.push(loop);
  const digest = createHash("sha256").update(sourceBytes).digest("hex");
  const comment = Buffer.from(`GitHub GraphQL normalized data SHA256 ${digest}; through ${source.to}; ${days.length} exact daily counts.`);
  parts.push(Buffer.from([0x21,0xfe]), subBlocks(comment));
  for (let frame = 0; frame < FRAMES; frame++) {
    globalThis.__frame = frame;
    const pixels = frameBuffer();
    frameHashes.add(createHash("sha256").update(pixels).digest("hex"));
    parts.push(Buffer.from([0x21,0xf9,4,4]), u16(DELAY), Buffer.from([0,0]));
    parts.push(Buffer.from([0x2c]), u16(0), u16(0), u16(W), u16(H), Buffer.from([0]));
    parts.push(Buffer.from([8]), lzw(pixels));
    encodedFrameCount++;
  }
  parts.push(Buffer.from([0x3b]));
  return Buffer.concat(parts);
}

const output = gifBytes();
function countGifFrames(bytes) {
  let offset = 13, frames = 0;
  const screenPacked = bytes[10];
  if (screenPacked & 0x80) offset += 3 * (1 << ((screenPacked & 7) + 1));
  const skipSubBlocks = () => {
    while (offset < bytes.length) {
      const size = bytes[offset++];
      if (!size) return;
      offset += size;
    }
  };
  while (offset < bytes.length) {
    const marker = bytes[offset++];
    if (marker === 0x3b) return frames;
    if (marker === 0x21) { offset++; skipSubBlocks(); continue; }
    if (marker !== 0x2c) throw new Error(`Unexpected GIF block marker 0x${marker.toString(16)}.`);
    offset += 8;
    const imagePacked = bytes[offset++];
    if (imagePacked & 0x80) offset += 3 * (1 << ((imagePacked & 7) + 1));
    offset++; // LZW minimum code size
    skipSubBlocks();
    frames++;
  }
  throw new Error("GIF trailer is missing.");
}
// Structural checks guard the real-data contract and GIF assembly.
if (output.subarray(0, 6).toString("ascii") !== "GIF89a" || output.at(-1) !== 0x3b) throw new Error("Generated arcade asset is not a complete GIF89a file.");
if (encodedFrameCount !== FRAMES || countGifFrames(output) !== FRAMES) throw new Error(`Expected ${FRAMES} animation frames, found ${countGifFrames(output)}.`);
if (frameHashes.size !== FRAMES) throw new Error(`Expected ${FRAMES} distinct animation frames, found ${frameHashes.size}.`);
if (!output.includes(Buffer.from(`SHA256 ${createHash("sha256").update(sourceBytes).digest("hex")}`))) throw new Error("GIF source-data digest was not embedded.");
writeFileSync(outputPath, output);
console.log(`Wrote assets/contribution-arcade.gif (${output.length} bytes): ${days.length} exact daily counts, ${total} contributions, ${activeDays} active days through ${source.to}; source SHA256 ${createHash("sha256").update(sourceBytes).digest("hex")}.`);
