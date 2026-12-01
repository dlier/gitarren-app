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

  // Adaptiv: Pixel ist "dunkel", wenn es deutlich dunkler als die lokale Umgebung ist
  // (robust bei ungleichmaessiger Beleuchtung von Fotos)
  function adaptiveBinarize(gray, w, h) {
    var integral = new Float64Array((w + 1) * (h + 1));
    for (var y = 0; y < h; y++) {
      var rowSum = 0;
      for (var x = 0; x < w; x++) {
        rowSum += gray[y * w + x];
        integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + rowSum;
      }
    }
    var r = Math.max(8, Math.round(w / 90));
    var bin = new Uint8Array(gray.length);
    for (var y2 = 0; y2 < h; y2++) {
      var y0 = Math.max(0, y2 - r), y1 = Math.min(h, y2 + r + 1);
      for (var x2 = 0; x2 < w; x2++) {
        var x0 = Math.max(0, x2 - r), x1 = Math.min(w, x2 + r + 1);
        var sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
        var mean = sum / ((y1 - y0) * (x1 - x0));
        bin[y2 * w + x2] = gray[y2 * w + x2] < mean - 8 ? 1 : 0;
      }
    }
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
    for (var lag = 8; lag <= 60; lag++) {
      var score = 0;
      for (var y2 = 0; y2 + lag < h; y2++) score += proj[y2] * proj[y2 + lag];
      score /= (h - lag);
      if (score > bestScore) { bestScore = score; bestLag = lag; }
    }
    return { spacing: bestLag, threshold: thr };
  }

  // Alle Notensysteme finden: oberste Linie = lokales Maximum, bei dem 5 Linien im Abstand s folgen
  function findAllStaves(proj, spacing, h, thr) {
    var candidates = [];
    var bestSum = 0;
    for (var y0 = 2; y0 + 4 * spacing < h - 2; y0++) {
      if (proj[y0] < thr || proj[y0] < proj[y0 - 1] || proj[y0] < proj[y0 + 1]) continue;
      var sum = 0;
      for (var k = 0; k < 5; k++) sum += proj[y0 + k * spacing];
      if (sum > bestSum) bestSum = sum;
      candidates.push({ top: y0, sum: sum });
    }
    if (!bestSum) return [];
    // nur Kandidaten mit halbwegs starkem System behalten und ueberlappende zusammenfassen
    var kept = candidates.filter(function (c) { return c.sum > bestSum * 0.45; });
    kept.sort(function (a, b) { return a.top - b.top; });
    var staves = [];
    for (var i = 0; i < kept.length; i++) {
      if (staves.length && kept[i].top - staves[staves.length - 1] < spacing * 4.5) continue;
      staves.push(kept[i].top);
    }
    // Linien feinjustieren
    return staves.map(function (top) {
      var lines = [];
      for (var k2 = 0; k2 < 5; k2++) {
        var center = Math.round(top + k2 * spacing);
        var bestY = center, bestV = -1;
        for (var dy = -3; dy <= 3; dy++) {
          var y2 = center + dy;
          if (y2 >= 0 && y2 < h && proj[y2] > bestV) { bestV = proj[y2]; bestY = y2; }
        }
        lines.push(bestY);
      }
      return lines;
    });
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
    var bin = adaptiveBinarize(gray, w, h);
    // Fallback auf globales Otsu, falls die adaptive Binarisierung zu viel/wenig liefert
    var dark = 0;
    for (var di = 0; di < bin.length; di++) dark += bin[di];
    var frac = dark / bin.length;
    if (frac < 0.002 || frac > 0.6) bin = binarize(gray, otsu(gray));
    var proj = rowProjection(bin, w, h);
    var est = estimateSpacing(proj, w);
    var s = est.spacing;
    var staves = findAllStaves(proj, s, h, est.threshold);
    if (!staves.length) return { ok: false, error: 'Kein Notensystem gefunden. Bitte ein Foto mit deutlich sichtbaren 5 Notenlinien laden.', notes: [] };

    var allLines = [];
    staves.forEach(function (ls) { ls.forEach(function (l) { allLines.push(l); }); });
    var cleaned = removeStaffLines(bin, w, h, allLines, s);
    var blobs = connectedComponents(cleaned, w, h);

    var notes = [];
    for (var i = 0; i < blobs.length; i++) {
      var b = blobs[i];
      // Notenkopf-Filter ueber die breiteste Zeile (Hals stoert nicht):
      // ein Notenkopf ist etwa so breit wie ein Linienzwischenraum
      if (b.headW < s * 0.65 || b.headW > s * 1.5) continue;
      if (b.area < s * s * 0.35) continue;
      if (b.h > s * 6) continue;
      // dem naechsten Notensystem zuordnen
      var bestStaff = -1, bestStep = 0, bestDist = Infinity;
      for (var st = 0; st < staves.length; st++) {
        var step = Math.round((b.headY - staves[st][0]) / (s / 2)); // positiv = unterhalb der obersten Linie
        var dist = Math.abs(step);
        if (dist < bestDist) { bestDist = dist; bestStaff = st; bestStep = step; }
      }
      if (bestStaff < 0 || Math.abs(bestStep) > 10) continue; // nur Noten nahe einem System (filtert Text)
      var dur = b.headW < s * 1.15 ? 4 : (b.headW < s * 1.75 ? 2 : 1);
      notes.push({ x: b.cx, staff: bestStaff, step: bestStep, dur: dur, w: b.w, h: b.h, area: b.area });
    }
    // Duplikate zusammenfassen (z. B. Kopf + Faehnchen): pro System und Position groessten Blob behalten
    var byKey = {};
    notes.forEach(function (n) {
      var key = n.staff + ':' + Math.round(n.x / (s * 0.8));
      if (!byKey[key] || byKey[key].area < n.area) byKey[key] = n;
    });
    notes = Object.keys(byKey).map(function (k) { return byKey[k]; });
    notes.sort(function (a, b) { return a.staff - b.staff || a.x - b.x; });
    if (!notes.length) return { ok: false, error: 'Notensystem gefunden, aber keine Notenkoepfe erkannt.', notes: [], spacing: s, staves: staves };
    return { ok: true, notes: notes, spacing: s, staves: staves, width: w, height: h };
  }

  var api = { analyze: analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OMR = api;
})(typeof window !== 'undefined' ? window : globalThis);
