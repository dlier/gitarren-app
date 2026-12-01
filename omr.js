/* Einfache Notenerkennung (OMR): Notensystem finden, Notenkoepfe erkennen */
(function (root) {
  'use strict';

  function toGray(data) {
    var n = data.length / 4;
    var gray = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var o = i * 4;
      gray[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    }
    return gray;
  }

  function otsu(gray) {
    var hist = new Int32Array(256);
    for (var i = 0; i < gray.length; i++) hist[Math.min(255, gray[i] | 0)]++;
    var total = gray.length, sum = 0;
    for (var t = 0; t < 256; t++) sum += t * hist[t];
    var sumB = 0, wB = 0, best = 0, bestVar = -1;
    for (var t2 = 0; t2 < 256; t2++) {
      wB += hist[t2];
      if (wB === 0) continue;
      var wF = total - wB;
      if (wF === 0) break;
      sumB += t2 * hist[t2];
      var mB = sumB / wB, mF = (sum - sumB) / wF;
      var v = wB * wF * (mB - mF) * (mB - mF);
      if (v > bestVar) { bestVar = v; best = t2; }
    }
    return best;
  }

  function binarize(gray, thr) {
    var bin = new Uint8Array(gray.length);
    for (var i = 0; i < gray.length; i++) bin[i] = gray[i] < thr ? 1 : 0;
    return bin;
  }

  function rowProjection(bin, w, h) {
    var proj = new Float32Array(h);
    for (var y = 0; y < h; y++) {
      var c = 0, row = y * w;
      for (var x = 0; x < w; x++) c += bin[row + x];
      proj[y] = c;
    }
    // leicht glaetten
    var sm = new Float32Array(h);
    for (var y2 = 0; y2 < h; y2++) {
      var s = 0, n = 0;
      for (var k = -2; k <= 2; k++) {
        var yy = y2 + k;
        if (yy >= 0 && yy < h) { s += proj[yy]; n++; }
      }
      sm[y2] = s / n;
    }
    return sm;
  }

  // Linienabstand ueber Autokorrelation der Zeilenprojektion schaetzen
  function estimateSpacing(proj, w) {
    var h = proj.length;
    var maxProj = 0;
    for (var y = 0; y < h; y++) if (proj[y] > maxProj) maxProj = proj[y];
    var thr = maxProj * 0.3;
    var bestLag = 10, bestScore = -1;
    for (var lag = 6; lag <= 45; lag++) {
      var score = 0;
      for (var y2 = 0; y2 + lag < h; y2++) score += proj[y2] * proj[y2 + lag];
      score /= (h - lag);
      if (score > bestScore) { bestScore = score; bestLag = lag; }
    }
    return { spacing: bestLag, threshold: thr };
  }

  // Notensystem finden: oberste Linie = lokales Maximum, bei dem 5 Linien im Abstand s folgen
  function findStaff(proj, spacing, h, thr) {
    var bestTop = -1, bestSum = -1;
    for (var y0 = 2; y0 + 4 * spacing < h - 2; y0++) {
      if (proj[y0] < thr || proj[y0] < proj[y0 - 1] || proj[y0] < proj[y0 + 1]) continue;
      var sum = 0;
      for (var k = 0; k < 5; k++) sum += proj[y0 + k * spacing];
      if (sum > bestSum) { bestSum = sum; bestTop = y0; }
    }
    if (bestTop < 0) return null;
    var bestPhase = bestTop;
    var lines = [];
    for (var k2 = 0; k2 < 5; k2++) {
      var center = Math.round(bestPhase + k2 * spacing);
      // Zentrum in +-3 px feinjustieren
      var bestY = center, bestV = -1;
      for (var dy = -3; dy <= 3; dy++) {
        var y2 = center + dy;
        if (y2 >= 0 && y2 < h && proj[y2] > bestV) { bestV = proj[y2]; bestY = y2; }
      }
      lines.push(bestY);
    }
    return lines;
  }

  // Notenlinien entfernen (lange horizontale Laeufe), Notekoepfe/Stems bleiben:
  // pro Spalte nur loeschen, wenn die dunkle Struktur dort duenn ist (Linie, kein Notenkopf)
  function removeStaffLines(bin, w, h, lines, spacing) {
    var minRun = Math.max(8, Math.round(spacing * 2.5));
    var cleared = new Uint8Array(bin);
    for (var li = 0; li < lines.length; li++) {
      var yc = lines[li];
      // Fenster um die Schaetzung: jede dunkle Zeile einzeln auf lange Laeufe pruefen
      for (var dy = -3; dy <= 3; dy++) {
        var row = yc + dy;
        if (row < 0 || row >= h) continue;
        var base = row * w;
        var x = 0;
        while (x < w) {
          if (!bin[base + x]) { x++; continue; }
          var left = x;
          while (x < w && bin[base + x]) x++;
          var right = x - 1;
          if (right - left + 1 < minRun) continue;
          for (var x2 = left; x2 <= right; x2++) {
            var vert = 0;
            for (var y2 = Math.max(0, row - 2); y2 <= Math.min(h - 1, row + 2); y2++) {
              if (bin[y2 * w + x2]) vert++;
            }
            if (vert <= 2) cleared[base + x2] = 0;
          }
        }
      }
    }
    return cleared;
  }

  function connectedComponents(bin, w, h) {
    var visited = new Uint8Array(w * h);
    var blobs = [];
    var stack = new Int32Array(w * h);
    for (var start = 0; start < w * h; start++) {
      if (!bin[start] || visited[start]) continue;
      var sp = 0;
      stack[sp++] = start;
      visited[start] = 1;
      var minX = w, maxX = 0, minY = h, maxY = 0, sumX = 0, sumY = 0, area = 0;
      while (sp > 0) {
        var p = stack[--sp];
        var px = p % w, py = (p / w) | 0;
        area++;
        sumX += px; sumY += py;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        for (var dy = -1; dy <= 1; dy++) {
          for (var dx = -1; dx <= 1; dx++) {
            var nx = px + dx, ny = py + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            var np = ny * w + nx;
            if (bin[np] && !visited[np]) { visited[np] = 1; stack[sp++] = np; }
          }
        }
      }
      // breiteste Zeile finden (Notenkopf, Hals ist schmaler)
      var rowW = new Int32Array(maxY - minY + 1);
      for (var py2 = minY; py2 <= maxY; py2++) {
        var c2 = 0;
        for (var px2 = minX; px2 <= maxX; px2++) if (bin[py2 * w + px2] && visited[py2 * w + px2]) c2++;
        rowW[py2 - minY] = c2;
      }
      var bestRow = 0, bestW = -1;
      for (var r = 0; r < rowW.length; r++) if (rowW[r] > bestW) { bestW = rowW[r]; bestRow = r; }
      blobs.push({
        cx: sumX / area, cy: sumY / area,
        x0: minX, x1: maxX, y0: minY, y1: maxY,
        w: maxX - minX + 1, h: maxY - minY + 1, area: area,
        headY: minY + bestRow, headW: bestW
      });
    }
    return blobs;
  }

  function analyze(img) {
    var maxW = 1400;
    var scale = Math.min(1, maxW / img.naturalWidth || 1);
    var w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    var h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    var data = ctx.getImageData(0, 0, w, h).data;

    var gray = toGray(data);
    var thr = otsu(gray);
    // Fallback, falls Otsu bei heller/dunkler Aufnahme kippt (zu wenige/zu viele "dunkle" Pixel)
    var dark = 0;
    for (var di = 0; di < gray.length; di++) if (gray[di] < thr) dark++;
    var frac = dark / gray.length;
    if (frac < 0.002 || frac > 0.6) thr = 128;
    var bin = binarize(gray, thr);
    var proj = rowProjection(bin, w, h);
    var est = estimateSpacing(proj, w);
    var s = est.spacing;
    var lines = findStaff(proj, s, h, est.threshold);
    if (!lines) return { ok: false, error: 'Kein Notensystem gefunden. Bitte ein Foto mit deutlich sichtbaren 5 Notenlinien laden.', notes: [] };

    var cleaned = removeStaffLines(bin, w, h, lines, s);
    var blobs = connectedComponents(cleaned, w, h);

    var topLine = lines[0];
    var notes = [];
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      // Notenkopf-Filter ueber die breiteste Zeile (Hals stoert nicht)
      if (b.headW < s * 0.45 || b.headW > s * 2.6) continue;
      if (b.area < s * s * 0.35) continue;
      if (b.h > s * 6) continue;
      var step = Math.round((b.headY - topLine) / (s / 2)); // positiv = unterhalb der obersten Linie
      var dur = b.headW < s * 1.15 ? 4 : (b.headW < s * 1.75 ? 2 : 1);
      notes.push({ x: b.cx, step: step, dur: dur, w: b.w, h: b.h });
    }
    notes.sort(function (a, b) { return a.x - b.x; });
    if (!notes.length) return { ok: false, error: 'Notensystem gefunden, aber keine Notenkoepfe erkannt.', notes: [], spacing: s, topLine: topLine };
    return { ok: true, notes: notes, spacing: s, topLine: topLine, width: w, height: h };
  }

  var api = { analyze: analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OMR = api;
})(typeof window !== 'undefined' ? window : globalThis);
