#!/usr/bin/env node
/**
 * Génère les icônes PNG d'Actualité au moment du build.
 *
 * Pourquoi au build : le push snapshot du connecteur GitHub ne transporte
 * que du texte UTF-8, les PNG binaires ne peuvent donc pas vivre dans le
 * dépôt. La source de vérité est ce script (et public/icon.svg) ; Vercel
 * exécute `npm run build`, qui régénère les icônes avant le build Vite.
 * Aucune dépendance : encodeur PNG minimal sur zlib de Node.
 *
 * Design : fond vert profond #0a3d34, monogramme « A » crème géométrique,
 * barre sable #c98a2d sous le A. Aucun emoji, aucun slogan.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const GREEN = [10, 61, 52];      // #0a3d34
const GREEN_2 = [14, 85, 70];    // #0e5546, haut du dégradé
const CREAM = [247, 245, 239];   // #f7f5ef
const SAND = [201, 138, 45];     // #c98a2d

/* ---------- encodeur PNG minimal ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // profondeur
  ihdr[9] = 6;  // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filtre : aucun
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- dessin (coordonnées normalisées 0..1) ---------- */
function inPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inRoundedRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

// Monogramme A : forme extérieure moins le triangle intérieur, zone sûre maskable.
const A_OUTER = [[0.5, 0.23], [0.293, 0.766], [0.414, 0.766], [0.457, 0.645], [0.543, 0.645], [0.586, 0.766], [0.707, 0.766]];
const A_HOLE = [[0.5, 0.492], [0.527, 0.57], [0.473, 0.57]];

function sample(x, y, maskable) {
  // Fond : plein cadre en maskable/apple, coins arrondis transparents sinon.
  if (!maskable && !inRoundedRect(x, y, 0, 0, 1, 1, 0.22)) return [0, 0, 0, 0];
  const t = Math.min(1, Math.max(0, (x + y) / 2));
  let rgb = GREEN.map((g, i) => Math.round(GREEN_2[i] + (g - GREEN_2[i]) * t));
  if (inPolygon(x, y, A_OUTER) && !inPolygon(x, y, A_HOLE)) {
    rgb = CREAM;
  } else if (inRoundedRect(x, y, 0.314, 0.808, 0.686, 0.853, 0.0225)) {
    rgb = SAND;
  }
  return [...rgb, 255];
}

function render(size, maskable) {
  const SS = 4; // suréchantillonnage pour des bords propres
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const [sr, sg, sb, sa] = sample(
            (px + (sx + 0.5) / SS) / size,
            (py + (sy + 0.5) / SS) / size,
            maskable,
          );
          r += sr * sa; g += sg * sa; b += sb * sa; a += sa;
        }
      }
      const i = (py * size + px) * 4;
      if (a > 0) {
        rgba[i] = Math.round(r / a);
        rgba[i + 1] = Math.round(g / a);
        rgba[i + 2] = Math.round(b / a);
      }
      rgba[i + 3] = Math.round(a / (SS * SS));
    }
  }
  return encodePng(size, rgba);
}

const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['icon-maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
  ['favicon-32.png', 32, false],
];
for (const [name, size, maskable] of targets) {
  const png = render(size, maskable);
  writeFileSync(join(outDir, name), png);
  console.log(`icons/${name} (${size}x${size}, ${png.length} octets)`);
}
