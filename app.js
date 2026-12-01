/* UI: Bild laden, analysieren, als Tab oder Noten zeichnen */
(function () {
  'use strict';

  var fileInput = document.getElementById('fileInput');
  var sampleBtn = document.getElementById('sampleBtn');
  var clefSelect = document.getElementById('clefSelect');
  var keySelect = document.getElementById('keySelect');
  var tabViewBtn = document.getElementById('tabViewBtn');
  var noteViewBtn = document.getElementById('noteViewBtn');
  var dropZone = document.getElementById('dropZone');
  var preview = document.getElementById('preview');
  var result = document.getElementById('result');
  var output = document.getElementById('output');
  var noteList = document.getElementById('noteList');
  var noteCount = document.getElementById('noteCount');
  var status = document.getElementById('status');

  var state = {
    raw: null,          // OMR-Ergebnis {notes, spacing, topLine}
    view: 'tab',
    clef: 'treble',
    key: 'C'
  };

  function fillSelects() {
    Music.CLEFS.forEach(function (c) {
      var o = document.createElement('option');
      o.value = c; o.textContent = Music.CLEF_LABEL(c);
      clefSelect.appendChild(o);
    });
    Music.KEYS.forEach(function (k) {
      var o = document.createElement('option');
      o.value = k; o.textContent = k + ' Dur';
      keySelect.appendChild(o);
    });
    clefSelect.value = state.clef;
    keySelect.value = state.key;
  }

  function setStatus(msg) { status.textContent = msg || ''; }

  function loadFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      setStatus('Bitte eine Bilddatei wählen.');
      return;
    }
    setStatus('Bild wird analysiert …');
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () { processImage(img); };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  fileInput.addEventListener('change', function () { loadFile(fileInput.files[0]); });
  sampleBtn.addEventListener('click', function () {
    setStatus('Beispiel wird erzeugt …');
    var img = new Image();
    img.onload = function () { processImage(img); };
    img.src = makeSampleImage();
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.remove('over'); });
  });
  dropZone.addEventListener('drop', function (e) {
    loadFile(e.dataTransfer.files[0]);
  });

  clefSelect.addEventListener('change', function () { state.clef = clefSelect.value; renderAll(); });
  keySelect.addEventListener('change', function () { state.key = keySelect.value; renderAll(); });

  tabViewBtn.addEventListener('click', function () { state.view = 'tab'; syncViewButtons(); renderAll(); });
  noteViewBtn.addEventListener('click', function () { state.view = 'notes'; syncViewButtons(); renderAll(); });
  function syncViewButtons() {
    tabViewBtn.classList.toggle('active', state.view === 'tab');
    noteViewBtn.classList.toggle('active', state.view === 'notes');
  }

  function processImage(img) {
    preview.src = img.src;
    preview.classList.remove('hidden');
    var res = OMR.analyze(img);
    if (!res.ok) {
      setStatus(res.error || 'Keine Noten erkannt.');
      result.classList.add('hidden');
      return;
    }
    state.raw = res;
    setStatus('');
    renderAll();
  }

  function enrichedNotes() {
    return state.raw.notes.map(function (n, i) {
      var midi = Music.stepToMidi(n.step, state.clef, state.key);
      var tab = Music.noteToTab(midi);
      return {
        index: i + 1,
        step: n.step,
        dur: n.dur,
        midi: midi,
        name: Music.midiToName(midi),
        stringIndex: tab.stringIndex,
        stringName: tab.stringName,
        fret: tab.fret
      };
    });
  }

  function renderAll() {
    if (!state.raw) return;
    var notes = enrichedNotes();
    result.classList.remove('hidden');
    noteCount.textContent = '(' + notes.length + ' Noten)';
    if (state.view === 'tab') drawTab(notes); else drawStaff(notes);
    renderList(notes);
  }

  /* ---------- Tabulatur ---------- */
  function drawTab(notes) {
    var padL = 56, padR = 24, padT = 28, padB = 30;
    var colW = 46;
    var w = Math.max(320, padL + notes.length * colW + padR);
    var stringGap = 26;
    var h = padT + 5 * stringGap + padB;
    output.width = w; output.height = h;
    var ctx = output.getContext('2d');
    ctx.fillStyle = '#fdfdf8'; ctx.fillRect(0, 0, w, h);

    var names = ['e', 'H', 'G', 'D', 'A', 'E']; // oben nach unten im Tab
    for (var s = 0; s < 6; s++) {
      var y = padT + s * stringGap;
      ctx.strokeStyle = '#333'; ctx.lineWidth = s >= 4 ? 2.4 : 1.2;
      ctx.beginPath(); ctx.moveTo(padL - 10, y); ctx.lineTo(w - padR + 10, y); ctx.stroke();
      ctx.fillStyle = '#333';
      ctx.font = 'bold 13px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(names[s], padL - 16, y + 4);
    }
    ctx.textAlign = 'left';
    ctx.fillText('TAB', 8, padT - 10);

    ctx.textAlign = 'center';
    ctx.font = 'bold 15px ui-monospace, monospace';
    notes.forEach(function (n, i) {
      var x = padL + i * colW + colW / 2;
      var y = padT + (5 - n.stringIndex) * stringGap; // Saite 0 (E tief) unten
      ctx.fillStyle = '#1a1a1a';
      ctx.fillText(String(n.fret), x, y + 5);
    });
  }

  /* ---------- Notenzeichnung ---------- */
  function drawStaff(notes) {
    var padL = 50, padR = 30, padT = 40, padB = 40;
    var colW = 52;
    var w = Math.max(320, padL + notes.length * colW + padR);
    var s = 13; // Linienabstand
    var topY = padT;
    var h = topY + 4 * s + padB + 30;
    output.width = w; output.height = h;
    var ctx = output.getContext('2d');
    ctx.fillStyle = '#fdfdf8'; ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#333'; ctx.lineWidth = 1.2;
    for (var l = 0; l < 5; l++) {
      var y = topY + l * s;
      ctx.beginPath(); ctx.moveTo(padL - 14, y); ctx.lineTo(w - padR, y); ctx.stroke();
    }
    // Schluessel-Symbol als Text (vereinfacht)
    ctx.fillStyle = '#333';
    ctx.font = '28px serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.clef === 'treble' ? '𝄞' : '𝄢', padL - 28, topY + 4 * s);

    notes.forEach(function (n, i) {
      var x = padL + i * colW + colW / 2;
      var y = topY + n.step * (s / 2); // Schritt positiv = unterhalb der obersten Linie
      // Hilfslinien unterhalb (ab unterer Linie E4 = Schritt 8) und oberhalb (ab Schritt -2)
      ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
      if (n.step >= 10) {
        for (var hl = 10; hl <= n.step; hl += 2) {
          var ly = topY + hl * (s / 2);
          ctx.beginPath(); ctx.moveTo(x - 12, ly); ctx.lineTo(x + 12, ly); ctx.stroke();
        }
      }
      if (n.step <= -2) {
        for (var hl2 = -2; hl2 >= n.step; hl2 -= 2) {
          var ly2 = topY + hl2 * (s / 2);
          ctx.beginPath(); ctx.moveTo(x - 12, ly2); ctx.lineTo(x + 12, ly2); ctx.stroke();
        }
      }
      // Notenkopf
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.25);
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.48, s * 0.36, 0, 0, Math.PI * 2);
      if (n.dur === 4) { ctx.fillStyle = '#1a1a1a'; ctx.fill(); }
      else { ctx.lineWidth = 1.6; ctx.strokeStyle = '#1a1a1a'; ctx.stroke(); }
      ctx.restore();
      // Hals
      ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (n.step >= 1) { ctx.moveTo(x - s * 0.45, y); ctx.lineTo(x - s * 0.45, y - s * 3); }
      else { ctx.moveTo(x + s * 0.45, y); ctx.lineTo(x + s * 0.45, y + s * 3); }
      ctx.stroke();
    });
  }

  /* ---------- Liste ---------- */
  function renderList(notes) {
    noteList.innerHTML = '';
    var multiStaff = state.raw.staves && state.raw.staves.length > 1;
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = (multiStaff ? 'System ' + (n.staff + 1) + ': ' : '') + n.name + ' – ';
      var chip = document.createElement('span');
      chip.className = 'tab-chip';
      chip.textContent = n.stringName + '-Saite, Bund ' + n.fret;
      li.appendChild(chip);
      noteList.appendChild(li);
    });
  }

  /* ---------- Beispielbild: C-Dur-Treppe auf einem Notensystem ---------- */
  function makeSampleImage() {
    var w = 900, h = 260;
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    var s = 16, topY = 60;
    ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    for (var l = 0; l < 5; l++) {
      var y = topY + l * s;
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(w - 40, y); ctx.stroke();
    }
    // C-Dur-Treppe aufwaerts: C4 D4 E4 F4 G4 A4 H4 C5
    // Schritt relativ zur obersten Linie (F5 = 0, Violinschluessel): C4=10 ... C5=3
    var steps = [10, 9, 8, 7, 6, 5, 4, 3];
    for (var i = 0; i < steps.length; i++) {
      var x = 90 + i * 100;
      var ny = topY + steps[i] * (s / 2);
      ctx.save();
      ctx.translate(x, ny);
      ctx.rotate(-0.25);
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.5, s * 0.37, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.45, ny);
      ctx.lineTo(x + s * 0.45, ny - s * 3);
      ctx.stroke();
    }
    return cv.toDataURL('image/png');
  }

  fillSelects();
})();
