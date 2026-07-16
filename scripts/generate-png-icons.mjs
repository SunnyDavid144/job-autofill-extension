/**
 * Generate minimal valid PNG icons for the Chrome extension.
 * Creates solid blue rounded-corner icons as placeholders.
 * For production, replace with properly rendered SVG exports.
 * 
 * Usage: node scripts/generate-png-icons.mjs
 */

import { writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
import { deflateSync } from 'zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = resolve(__dirname, '../public/icons');

mkdirSync(ICONS_DIR, { recursive: true });

/**
 * Create a minimal valid PNG with a solid color
 */
function createPNG(size, r, g, b) {
  // Create raw pixel data (RGBA)
  const pixels = [];
  const radius = Math.floor(size * 0.22); // Corner radius

  for (let y = 0; y < size; y++) {
    pixels.push(0); // Filter byte (none)
    for (let x = 0; x < size; x++) {
      // Check if pixel is within rounded rect
      const inRoundedRect = isInRoundedRect(x, y, size, size, radius);
      if (inRoundedRect) {
        pixels.push(r, g, b, 255); // Brand blue, full opacity
      } else {
        pixels.push(0, 0, 0, 0); // Transparent
      }
    }
  }

  // Add a simple checkmark pattern for larger sizes
  if (size >= 32) {
    addCheckmark(pixels, size);
  }

  const rawData = Buffer.from(pixels);
  const compressed = deflateSync(rawData);

  // Build PNG file
  const chunks = [];

  // PNG signature
  chunks.push(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);  // width
  ihdr.writeUInt32BE(size, 4);  // height
  ihdr.writeUInt8(8, 8);        // bit depth
  ihdr.writeUInt8(6, 9);        // color type (RGBA)
  ihdr.writeUInt8(0, 10);       // compression
  ihdr.writeUInt8(0, 11);       // filter
  ihdr.writeUInt8(0, 12);       // interlace
  chunks.push(createChunk('IHDR', ihdr));

  // IDAT chunk
  chunks.push(createChunk('IDAT', compressed));

  // IEND chunk
  chunks.push(createChunk('IEND', Buffer.alloc(0)));

  return Buffer.concat(chunks);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuffer = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuffer, data]);

  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcData), 0);

  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function isInRoundedRect(x, y, w, h, r) {
  // Check corners
  if (x < r && y < r) {
    return ((x - r) ** 2 + (y - r) ** 2) <= r ** 2;
  }
  if (x >= w - r && y < r) {
    return ((x - (w - r - 1)) ** 2 + (y - r) ** 2) <= r ** 2;
  }
  if (x < r && y >= h - r) {
    return ((x - r) ** 2 + (y - (h - r - 1)) ** 2) <= r ** 2;
  }
  if (x >= w - r && y >= h - r) {
    return ((x - (w - r - 1)) ** 2 + (y - (h - r - 1)) ** 2) <= r ** 2;
  }
  return true;
}

function addCheckmark(pixels, size) {
  // Draw a white checkmark in the center
  const scale = size / 128;
  const lineWidth = Math.max(2, Math.round(7 * scale));

  // Checkmark path: (44,64) -> (58,78) -> (84,52)
  const points = [
    [44, 64],
    [58, 78],
    [84, 52],
  ];

  // Scale points
  const scaledPoints = points.map(([x, y]) => [
    Math.round(x * scale),
    Math.round(y * scale),
  ]);

  // Draw line segments
  drawLine(pixels, size, scaledPoints[0], scaledPoints[1], lineWidth, 255, 255, 255);
  drawLine(pixels, size, scaledPoints[1], scaledPoints[2], lineWidth, 255, 255, 255);
}

function drawLine(pixels, size, from, to, width, r, g, b) {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));

  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const cx = Math.round(x0 + dx * t);
    const cy = Math.round(y0 + dy * t);

    // Draw a circle at each point for line width
    const halfW = Math.floor(width / 2);
    for (let oy = -halfW; oy <= halfW; oy++) {
      for (let ox = -halfW; ox <= halfW; ox++) {
        if (ox * ox + oy * oy <= halfW * halfW) {
          const px = cx + ox;
          const py = cy + oy;
          if (px >= 0 && px < size && py >= 0 && py < size) {
            const idx = (py * (size * 4 + 1)) + 1 + (px * 4); // +1 for filter byte per row
            pixels[idx] = r;
            pixels[idx + 1] = g;
            pixels[idx + 2] = b;
            pixels[idx + 3] = 255;
          }
        }
      }
    }
  }
}

// Generate icons
const sizes = [16, 32, 48, 128];
// Brand blue: #007ac7 = rgb(0, 122, 199)
sizes.forEach((size) => {
  const png = createPNG(size, 0, 122, 199);
  const path = resolve(ICONS_DIR, `icon-${size}.png`);
  writeFileSync(path, png);
  console.log(`Created icon-${size}.png (${png.length} bytes)`);
});

console.log('\nIcons generated successfully!');
console.log('For the Chrome Web Store, consider replacing with professionally designed icons.');
