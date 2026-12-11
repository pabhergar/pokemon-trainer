#!/usr/bin/env node
/**
 * Generates the PWA icons and the favicon from a 16x16 pixel-art Pokéball
 * mark. No image dependencies: the PNGs are assembled with zlib and the PNG
 * chunk format (IHDR/IDAT/IEND + CRC32) and scaled with nearest-neighbour.
 *
 * Outputs:
 *   public/favicon.svg
 *   public/apple-touch-icon.png (180x180)
 *   public/pwa-192x192.png
 *   public/pwa-512x512.png
 *
 * Run with: npm run generate-icons
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(SCRIPT_DIR, '..', 'public');

const GRID_SIZE = 16;
const CENTER = (GRID_SIZE - 1) / 2;
const BALL_RADIUS = 6.3;
const RING_RADIUS = 5.5;
const BUTTON_RADIUS = 1.9;
const BUTTON_CORE_RADIUS = 1.2;

const COLORS = {
  background: '#080c11',
  outline: '#eef4fb',
  band: '#eef4fb',
  red: '#ff3d4d',
  white: '#f3f7fb',
  dark: '#0b1119',
};

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff, 0xff];
}

/**
 * Builds one 16x16 RGBA frame: a red/white Pokéball with a dark background.
 * Keep the artwork inside the central 80% so the same frame can be used as a
 * maskable icon.
 */
function buildGrid() {
  const grid = [];
  for (let y = 0; y < GRID_SIZE; y += 1) {
    const row = [];
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const dx = x - CENTER;
      const dy = y - CENTER;
      const distance = Math.hypot(dx, dy);
      let color = COLORS.background;

      if (distance <= BALL_RADIUS) {
        if (distance > RING_RADIUS) {
          color = COLORS.outline;
        } else if (distance <= BUTTON_RADIUS) {
          color = distance <= BUTTON_CORE_RADIUS ? COLORS.dark : COLORS.outline;
        } else if (Math.abs(dy) <= 0.55) {
          color = COLORS.band;
        } else {
          color = dy < 0 ? COLORS.red : COLORS.white;
        }
      }

      row.push(hexToRgb(color));
    }
    grid.push(row);
  }
  return grid;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const payload = Buffer.concat([typeBuffer, data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(payload), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(grid, size) {
  const bytesPerRow = size * 4;
  const raw = Buffer.alloc((bytesPerRow + 1) * size);

  for (let y = 0; y < size; y += 1) {
    const sourceRow = grid[Math.floor((y * GRID_SIZE) / size)];
    const rowOffset = y * (bytesPerRow + 1);
    raw[rowOffset] = 0; // Filter type: none.

    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = sourceRow[Math.floor((x * GRID_SIZE) / size)];
      const offset = rowOffset + 1 + x * 4;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // Bit depth.
  header[9] = 6; // Colour type: RGBA.
  header[10] = 0; // Compression.
  header[11] = 0; // Filter.
  header[12] = 0; // Interlace.

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function renderSvg(grid) {
  const rects = [];
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      rects.push(
        `<rect x="${x}" y="${y}" width="1" height="1" fill="${rgbToHex(grid[y][x])}"/>`,
      );
    }
  }

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"',
    ' shape-rendering="crispEdges" role="img"',
    ' aria-label="Pokédex Speed Trainer">',
    rects.join(''),
    '</svg>',
    '',
  ].join('');
}

function main() {
  mkdirSync(PUBLIC_DIR, { recursive: true });
  const grid = buildGrid();

  const icons = [
    ['pwa-192x192.png', 192],
    ['pwa-512x512.png', 512],
    ['apple-touch-icon.png', 180],
  ];

  for (const [filename, size] of icons) {
    writeFileSync(path.join(PUBLIC_DIR, filename), encodePng(grid, size));
  }
  writeFileSync(path.join(PUBLIC_DIR, 'favicon.svg'), renderSvg(grid));

  console.log(
    `Generated ${icons.length} PNG icons and favicon.svg in public/ (${GRID_SIZE}x${GRID_SIZE} source).`,
  );
}

main();
