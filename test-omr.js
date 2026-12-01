// Headless-Test der OMR-Pipeline mit Canvas-Stub (kein Browser noetig)
const OMR = require('./omr.js');

function makeCanvas() {
  const cv = {
    _w: 0, _h: 0, _px: null,
    get width() { return this._w; },
    set width(v) { this._w = v; this._alloc(); },
    get height() { return this._h; },
    set height(v) { this._h = v; this._alloc(); },
    _alloc() {
      if (this._w > 0 && this._h > 0) this._px = new Uint8ClampedArray(this._w * this._h * 4).fill(255);
    },
    getContext() {
      const self = this;
      return {
        drawImage(img, dx, dy, dw, dh) {
          for (let i = 0; i < self._px.length; i++) self._px[i] = img._px[i];
        },
        getImageData(x, y, ww, hh) { return { data: self._px, width: ww, height: hh }; },
        setPixel(x, y, v) {
          const o = (y * self._w + x) * 4;
          self._px[o] = self._px[o + 1] = self._px[o + 2] = v; self._px[o + 3] = 255;
        }
      };
    }
  };
  return cv;
}

global.document = { createElement: () => makeCanvas() };

// Synthetisches Notenbild: 5 Linien + 8 volle Notekoepfe (C-Dur-Treppe)
const W = 900, H = 260, S = 16, TOP = 60;
const img = makeCanvas();
img.width = W; img.height = H;
img.naturalWidth = W; img.naturalHeight = H;
const ctx = img.getContext();
const steps = [10, 9, 8, 7, 6, 5, 4, 3];
for (let l = 0; l < 5; l++) {
  for (let x = 40; x <= W - 40; x++) ctx.setPixel(x, TOP + l * S, 0);
}
steps.forEach((st, i) => {
  const cx = 90 + i * 100;
  const cy = Math.round(TOP + st * (S / 2));
  const a = S * 0.5, b = S * 0.37;
  for (let y = Math.floor(cy - b); y <= cy + b; y++) {
    for (let x = Math.floor(cx - a); x <= cx + a; x++) {
      const dx = (x - cx) / a, dy = (y - cy) / b;
      if (dx * dx + dy * dy <= 1) ctx.setPixel(x, y, 0);
    }
  }
  for (let y = cy - S * 3; y <= cy; y++) ctx.setPixel(Math.round(cx + S * 0.45), y, 0);
});

const res = OMR.analyze(img);
let fails = 0;
function check(cond, label, extra) {
  if (cond) console.log('ok  ', label);
  else { fails++; console.log('FAIL', label, extra !== undefined ? JSON.stringify(extra) : ''); }
}

check(res.ok === true, 'Analyse erfolgreich', res.error);
check(res.notes.length === 8, '8 Noten erkannt', res.notes.length);
check(res.spacing >= 14 && res.spacing <= 18, 'Linienabstand ~16', res.spacing);
if (res.notes.length === 8) {
  const got = res.notes.map(n => n.step).join(',');
  check(got === '10,9,8,7,6,5,4,3', 'Schritte korrekt (C4..C5)', got);
}
console.log(fails === 0 ? '\nOMR-Test bestanden.' : `\n${fails} OMR-Test(s) fehlgeschlagen.`);
process.exit(fails === 0 ? 0 : 1);
