// An original, caption-free cartoon: a tiny alarm clock throws its whole body
// into waking a colossal, blissfully sleeping orange cat. Everything is drawn
// here from shapes; no network, no fonts, no images, no dependencies.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const SS = 2;                 // supersampling for smooth edges
const S = 1024;               // final size
const W = S * SS;
const H = S * SS;
const px = new Uint8ClampedArray(W * H * 4);

const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
];

function put(x: number, y: number, c: [number, number, number], a: number) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 4;
  if (a >= 1) { px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; return; }
  const k = 1 - a;
  px[i] = px[i] * k + c[0] * a;
  px[i + 1] = px[i + 1] * k + c[1] * a;
  px[i + 2] = px[i + 2] * k + c[2] * a;
  px[i + 3] = Math.max(px[i + 3], Math.min(255, a * 255));
}

// Background: a warm spotlight on a cool teal stage, plus a floor band.
{
  const outer = rgb('#153C48'), inner = rgb('#FFE9BC'), floor = rgb('#E6C68E');
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x / W - 0.52) * 1.35, dy = (y / H - 0.48) * 1.5;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const t = Math.pow(1 - d, 1.25);
      let r = outer[0] * (1 - t) + inner[0] * t;
      let g = outer[1] * (1 - t) + inner[1] * t;
      let b = outer[2] * (1 - t) + inner[2] * t;
      const fy = y / H;
      if (fy > 0.79) {
        const f = Math.min(1, (fy - 0.79) / 0.09);
        r = r * (1 - f) + floor[0] * f;
        g = g * (1 - f) + floor[1] * f;
        b = b * (1 - f) + floor[2] * f;
      }
      const i = (y * W + x) * 4;
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
    }
  }
}

type Pt = [number, number];
const co = (c: string) => rgb(c);
const INK = co('#412A25');

function ellipse(cx: number, cy: number, rx: number, ry: number, rot: number, fill: string, alpha = 1) {
  const c = co(fill);
  const cs = Math.cos(-rot), sn = Math.sin(-rot);
  const reach = Math.hypot(rx, ry);
  const x0 = Math.max(0, Math.floor((cx - reach) * SS)), x1 = Math.min(W - 1, Math.ceil((cx + reach) * SS));
  const y0 = Math.max(0, Math.floor((cy - reach) * SS)), y1 = Math.min(H - 1, Math.ceil((cy + reach) * SS));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x / SS - cx, dy = y / SS - cy;
      const u = dx * cs - dy * sn, v = dx * sn + dy * cs;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1) put(x, y, c, alpha);
    }
  }
}

function outlinedEllipse(cx: number, cy: number, rx: number, ry: number, rot: number, fill: string, stroke = 8) {
  ellipse(cx, cy, rx + stroke, ry + stroke, rot, '#412A25');
  ellipse(cx, cy, rx, ry, rot, fill);
}

function capsule(x1: number, y1: number, x2: number, y2: number, w: number, fill: string, alpha = 1) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const rot = Math.atan2(y2 - y1, x2 - x1);
  ellipse((x1 + x2) / 2, (y1 + y2) / 2, len / 2 + w / 2, w / 2, rot, fill, alpha);
  ellipse(x1, y1, w / 2, w / 2, 0, fill, alpha);
  ellipse(x2, y2, w / 2, w / 2, 0, fill, alpha);
}

function outlinedCapsule(x1: number, y1: number, x2: number, y2: number, w: number, fill: string, stroke = 7) {
  capsule(x1, y1, x2, y2, w + stroke * 2, '#412A25');
  capsule(x1, y1, x2, y2, w, fill);
}

function polygon(pts: Pt[], fill: string, alpha = 1) {
  const c = co(fill);
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const p of pts) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  const x0 = Math.max(0, Math.floor((minx - 2) * SS)), x1 = Math.min(W - 1, Math.ceil((maxx + 2) * SS));
  const y0 = Math.max(0, Math.floor((miny - 2) * SS)), y1 = Math.min(H - 1, Math.ceil((maxy + 2) * SS));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const xp = x / SS, yp = y / SS;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > yp) !== (yj > yp) && xp < ((xj - xi) * (yp - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) put(x, y, c, alpha);
    }
  }
}

function outlinedPolygon(pts: Pt[], fill: string, stroke = 8) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    capsule(a[0], a[1], b[0], b[1], stroke * 2, '#412A25');
  }
  polygon(pts, fill);
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, fill: string, alpha = 1) {
  const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) * r / 14));
  let prev: Pt = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
  for (let i = 1; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const next: Pt = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    capsule(prev[0], prev[1], next[0], next[1], w, fill, alpha);
    prev = next;
  }
}

function softEllipse(cx: number, cy: number, rx: number, ry: number, fill: string, maxA: number) {
  const c = co(fill);
  const x0 = Math.max(0, Math.floor((cx - rx) * SS)), x1 = Math.min(W - 1, Math.ceil((cx + rx) * SS));
  const y0 = Math.max(0, Math.floor((cy - ry) * SS)), y1 = Math.min(H - 1, Math.ceil((cy + ry) * SS));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const u = (x / SS - cx) / rx, v = (y / SS - cy) / ry;
    const d = u * u + v * v;
    if (d < 1) { const t = 1 - d; put(x, y, c, maxA * t * t); }
  }
}

function star(cx: number, cy: number, r: number, fill: string) {
  const p: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.28;
    p.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  polygon(p, fill);
}

// ---- floor shadows ----
softEllipse(700, 800, 290, 62, '#153C48', 0.34);
softEllipse(320, 790, 165, 44, '#153C48', 0.28);

// ---- a few quiet background sparkles ----
star(155, 210, 15, '#FFF6D3');
star(880, 165, 19, '#FFF6D3');
star(945, 380, 11, '#FFF6D3');
star(110, 430, 10, '#FFF6D3');

// ---- THE CAT: an enormous, comfortable orange loaf ----
const O = '#F3A43D', OD = '#D97C29', CREAM = '#FFE7C0', PINK = '#F49096';

// tail curls behind the body
outlinedCapsule(880, 690, 965, 620, 42, O, 9);
arc(902, 626, 66, -0.25, 1.55, 40, O);
outlinedCapsule(958, 632, 968, 700, 38, OD, 7);

// body
outlinedEllipse(690, 630, 252, 190, -0.06, O, 11);
outlinedEllipse(664, 690, 176, 116, -0.12, CREAM, 7);
// stripes on the body
capsule(520, 566, 570, 604, 17, OD);
capsule(555, 546, 600, 588, 15, OD);
capsule(594, 534, 636, 576, 13, OD);

// head
outlinedEllipse(694, 424, 178, 148, 0, O, 11);
// ears
outlinedPolygon([[576, 350], [556, 232], [668, 300]], O, 9);
outlinedPolygon([[812, 350], [834, 232], [728, 298]], O, 9);
polygon([[580, 337], [571, 264], [645, 303]], PINK);
polygon([[808, 337], [818, 264], [745, 302]], PINK);
// forehead stripes
capsule(660, 318, 674, 356, 13, OD);
capsule(694, 312, 700, 354, 13, OD);
capsule(728, 318, 722, 356, 13, OD);
// cheeks and muzzle, set low so the eyes stay clear
softEllipse(614, 452, 46, 28, PINK, 0.5);
softEllipse(774, 452, 46, 28, PINK, 0.5);
outlinedEllipse(694, 500, 74, 42, 0, CREAM, 6);
// closed, blissful eyes
capsule(620, 410, 660, 428, 15, INK);
capsule(660, 428, 692, 408, 15, INK);
capsule(724, 408, 756, 428, 15, INK);
capsule(756, 428, 786, 410, 15, INK);
// sleepy lashes
capsule(620, 410, 612, 398, 7, INK);
capsule(786, 410, 794, 398, 7, INK);
// nose and tiny smile
polygon([[679, 486], [709, 486], [694, 502]], PINK);
capsule(694, 502, 682, 514, 8, INK);
capsule(694, 502, 706, 514, 8, INK);
arc(694, 508, 20, 0.15, 0.9, 7, INK);
arc(694, 508, 20, 2.25, 2.99, 7, INK);
// whiskers
for (const [x1, y1, x2, y2] of [[620, 498, 548, 482], [618, 508, 544, 512], [624, 518, 552, 542], [768, 498, 840, 482], [770, 508, 844, 512], [764, 518, 836, 542]] as [number, number, number, number][]) {
  capsule(x1, y1, x2, y2, 6, INK);
}
// a small sleep bubble that swells from the nose
ellipse(772, 524, 22, 22, 0, '#CDEAF2', 0.85);
ellipse(765, 517, 7, 7, 0, '#FFFFFF', 0.8);

// one heavy paw draped over a giant snooze button
outlinedEllipse(595, 742, 116, 116, 0, '#D8504D', 10);
ellipse(595, 742, 88, 88, 0, '#F4716A');
ellipse(595, 742, 58, 58, 0, '#FFB0A3', 0.75);
outlinedEllipse(600, 690, 76, 58, -0.25, O, 9);
capsule(556, 678, 552, 662, 7, OD);
capsule(580, 670, 578, 652, 7, OD);
capsule(606, 668, 608, 650, 7, OD);
capsule(632, 674, 638, 658, 7, OD);
// the other paw, limp over the belly
outlinedEllipse(790, 742, 70, 48, 0.25, O, 8);
capsule(770, 726, 766, 712, 6, OD);
capsule(792, 730, 792, 714, 6, OD);

// ---- THE CLOCK: tiny, frantic, completely ignored ----
const RED = '#E9524B', REDD = '#B53836', GOLD = '#FFD35A', GOLDD = '#D9A330', FACE = '#FFF8E2';

// vibration arcs around the shaking clock
for (const r of [158, 182, 206]) {
  arc(322, 566, r, -2.45, -1.95, 7, '#FFF1C0', 0.55);
  arc(322, 566, r, -1.15, -0.65, 7, '#FFF1C0', 0.55);
  arc(322, 566, r, 0.65, 1.15, 7, '#FFF1C0', 0.4);
}
// legs braced, shoes skidding
outlinedCapsule(286, 648, 250, 736, 30, RED, 8);
outlinedCapsule(370, 646, 398, 730, 30, RED, 8);
outlinedEllipse(240, 744, 42, 22, -0.2, REDD, 7);
outlinedEllipse(404, 738, 42, 22, 0.2, REDD, 7);
// bells and hammer
capsule(258, 486, 252, 452, 16, GOLDD);
capsule(388, 486, 396, 450, 16, GOLDD);
outlinedEllipse(246, 434, 62, 52, -0.22, GOLD, 8);
outlinedEllipse(400, 424, 62, 52, 0.28, GOLD, 8);
outlinedEllipse(246, 430, 28, 22, -0.22, GOLDD, 4);
outlinedEllipse(400, 420, 28, 22, 0.28, GOLDD, 4);
capsule(322, 468, 322, 430, 13, REDD);
ellipse(322, 424, 20, 20, 0, GOLD);
// body, leaning forward
outlinedEllipse(324, 566, 118, 116, -0.18, RED, 10);
ellipse(324, 566, 96, 94, -0.18, REDD, 0.35);
outlinedEllipse(330, 570, 88, 86, -0.18, FACE, 7);
// panicking eyes
outlinedEllipse(306, 548, 26, 30, 0, '#FFFFFF', 4);
outlinedEllipse(364, 542, 26, 30, 0, '#FFFFFF', 4);
ellipse(314, 556, 10, 12, 0, INK);
ellipse(372, 550, 10, 12, 0, INK);
ellipse(310, 550, 4, 5, 0, '#FFFFFF');
ellipse(368, 544, 4, 5, 0, '#FFFFFF');
// worried brows
capsule(280, 512, 330, 522, 11, INK);
capsule(342, 518, 390, 504, 11, INK);
// a huge shouting mouth
outlinedEllipse(338, 618, 34, 42, 0.12, '#6A2B31', 6);
ellipse(340, 638, 17, 12, 0, '#F2737A');
// arms flung toward the cat
outlinedCapsule(418, 552, 486, 512, 22, RED, 7);
outlinedCapsule(214, 558, 156, 530, 22, RED, 7);
outlinedEllipse(492, 508, 22, 22, 0, REDD, 5);
outlinedEllipse(150, 526, 22, 22, 0, REDD, 5);
// sweat drops flying off
for (const [x, y, r] of [[430, 468, 17], [462, 494, 12], [196, 470, 15], [164, 496, 11], [404, 432, 11]] as [number, number, number][]) {
  ellipse(x, y, r, r * 1.3, -0.3, '#7FD6EC');
  ellipse(x - r * 0.25, y - r * 0.35, r * 0.28, r * 0.28, 0, '#FFFFFF', 0.85);
}
// little puffs of dust under the skidding shoes
softEllipse(206, 764, 54, 22, '#FFF3D2', 0.5);
softEllipse(438, 760, 48, 20, '#FFF3D2', 0.45);

// ---- sound arcs landing uselessly on the sleeping cat ----
for (const [cx, cy, r, a0, a1] of [
  [520, 512, 58, -0.8, 0.8], [548, 508, 82, -0.7, 0.7], [580, 504, 108, -0.6, 0.6],
] as [number, number, number, number, number][]) {
  arc(cx, cy, r, a0, a1, 8, '#FFF0B8', 0.85);
}

// ---- downsample and encode PNG ----
const out = Buffer.alloc(S * S * 4);
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  let r = 0, g = 0, b = 0;
  for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
    const i = ((y * SS + dy) * W + x * SS + dx) * 4;
    r += px[i]; g += px[i + 1]; b += px[i + 2];
  }
  const n = SS * SS, o = (y * S + x) * 4;
  out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
}

const crcTable: number[] = [];
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; }
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const v of b) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type: string, data: Buffer) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const raw = Buffer.alloc((S * 4 + 1) * S);
for (let y = 0; y < S; y++) {
  raw[y * (S * 4 + 1)] = 0;
  out.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4);
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
]);
const dir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
mkdirSync(dir, { recursive: true });
const path = join(dir, 'entry.png');
writeFileSync(path, png);
console.log('wrote', path, png.length, 'bytes', S + 'x' + S);
