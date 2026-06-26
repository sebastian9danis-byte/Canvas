// Generates build/icon.ico for the Canvas app — a rounded gradient tile with a
// white "board" card and faint dots, matching the app's look. Pure JS, no native deps.
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const _p2i = require('png-to-ico');
const pngToIco = _p2i.default || _p2i;

const C0 = [0, 113, 227];   // accent blue (top-left)
const C1 = [175, 82, 222];  // purple (bottom-right)
const SIZES = [16, 24, 32, 48, 64, 128, 256];

const lerp = (a, b, t) => a + (b - a) * t;

// Is point inside a rounded rectangle [L,R]x[T,B] with corner radius rad?
function insideRR(px, py, L, T, R, B, rad) {
  if (px < L || px > R || py < T || py > B) return false;
  const rx = Math.min(px - L, R - px), ry = Math.min(py - T, B - py);
  if (rx < rad && ry < rad) {
    const dx = rad - rx, dy = rad - ry;
    return dx * dx + dy * dy <= rad * rad;
  }
  return true;
}

function makePNG(S) {
  const png = new PNG({ width: S, height: S });
  const outR = S * 0.225;          // outer tile corner radius
  const m = S * 0.20;              // card margin
  const cardR = S * 0.12;          // card corner radius
  const cl = m, ct = m, cr = S - m, cb = S - m;
  const SS = 3;                    // supersample for anti-aliasing

  // faint dots on the card (the "canvas" motif), 3x3 grid
  const dots = [];
  const dn = 3, dpad = (cr - cl) * 0.22, dr = Math.max(0.6, S * 0.018);
  for (let i = 0; i < dn; i++) for (let j = 0; j < dn; j++) {
    dots.push([cl + dpad + (cr - cl - 2 * dpad) * (i / (dn - 1)),
               ct + dpad + (cb - ct - 2 * dpad) * (j / (dn - 1))]);
  }

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let oin = 0, cin = 0, total = SS * SS;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const px = x + (sx + 0.5) / SS, py = y + (sy + 0.5) / SS;
        if (insideRR(px, py, 0, 0, S, S, outR)) {
          oin++;
          if (insideRR(px, py, cl, ct, cr, cb, cardR)) cin++;
        }
      }
      const idx = (S * y + x) << 2;
      const alpha = Math.round((oin / total) * 255);
      if (alpha === 0) { png.data[idx + 3] = 0; continue; }

      const t = (x + y) / (2 * (S - 1));
      let r = lerp(C0[0], C1[0], t), g = lerp(C0[1], C1[1], t), b = lerp(C0[2], C1[2], t);
      const cardRatio = oin ? cin / oin : 0;
      r = lerp(r, 255, cardRatio); g = lerp(g, 255, cardRatio); b = lerp(b, 255, cardRatio);

      // overlay dots only where the card is solid
      if (cardRatio > 0.9 && S >= 32) {
        for (const [dx0, dy0] of dots) {
          const dist = Math.hypot(x + 0.5 - dx0, y + 0.5 - dy0);
          if (dist < dr) {
            const k = 0.30 * Math.min(1, (dr - dist) / 1.2);
            const dotc = [lerp(C0[0], C1[0], t), lerp(C0[1], C1[1], t), lerp(C0[2], C1[2], t)];
            r = lerp(r, dotc[0], k); g = lerp(g, dotc[1], k); b = lerp(b, dotc[2], k);
          }
        }
      }
      png.data[idx] = Math.round(r); png.data[idx + 1] = Math.round(g);
      png.data[idx + 2] = Math.round(b); png.data[idx + 3] = alpha;
    }
  }
  return PNG.sync.write(png);
}

(async () => {
  const buffers = SIZES.map(makePNG);
  const ico = await pngToIco(buffers);
  const dir = path.join(__dirname, 'build');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'icon.ico'), ico);
  // also a 256 PNG for reference
  fs.writeFileSync(path.join(dir, 'icon.png'), makePNG(256));
  console.log('Wrote build/icon.ico (' + (ico.length / 1024).toFixed(1) + ' KB) sizes:', SIZES.join(','));
})().catch(e => { console.error(e); process.exit(1); });
